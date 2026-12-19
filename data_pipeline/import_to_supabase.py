"""Curate PALITO samples and load them into Supabase (dialect_corpus_samples).

Stdlib-only so it runs on Windows with data_pipeline/.venv/Scripts/python.exe
without installing supabase-py.

Usage (PowerShell, from the repo root):
    .\\data_pipeline\\.venv\\Scripts\\python.exe data_pipeline\\import_to_supabase.py --prepare
    .\\data_pipeline\\.venv\\Scripts\\python.exe data_pipeline\\import_to_supabase.py
    .\\data_pipeline\\.venv\\Scripts\\python.exe data_pipeline\\import_to_supabase.py --dry-run

The first command writes a small, committed lookup file:
    data_pipeline/reference/dialect_corpus_samples.jsonl
The second command upserts those rows into Supabase (idempotent: deterministic
UUIDs + ON CONFLICT DO UPDATE). Apply the migration in
    supabase/migrations/20261219000003_dialect_corpus_samples.sql
once in the Supabase SQL Editor before importing.

Only the new table is written; dialect_region_reports, dialect_region_stats and
ph_province_dialects are never read, altered or dropped by this script.
"""
import argparse
import json
import os
import random
import re
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PIPELINE = ROOT / "data_pipeline"
OUTPUT_DIR = PIPELINE / "output"
REFERENCE_DIR = PIPELINE / "reference"
REFERENCE_FILE = REFERENCE_DIR / "dialect_corpus_samples.jsonl"

TABLE = "dialect_corpus_samples"
SOURCE = "SEACrowd/palito (PALITO Corpus, Dita et al. 2009)"

# ISO-639-3 -> SultiAI's standard dialect label. Order matches the app catalog.
LANGUAGES = {
    "ceb": ("Cebuano/Bisaya", "palito_ceb.jsonl"),
    "tgl": ("Tagalog", "palito_tgl.jsonl"),
    "hil": ("Hiligaynon", "palito_hil.jsonl"),
    "ilo": ("Ilocano", "palito_ilo.jsonl"),
    "bik": ("Bicolano", "palito_bik.jsonl"),
    "war": ("Waray", "palito_war.jsonl"),
    "pam": ("Kapampangan", "palito_pam.jsonl"),
    "pag": ("Pangasinan", "palito_pag.jsonl"),
}

REQUIRED_FIELDS = {"id", "dialect", "lang_code", "source", "text"}
BAD_CONTENT = re.compile(
    r"(?i)(https?://|www\.|\b[\w.+-]+@[\w.-]+\.\w+|\btitle\s*:"
    r"|\bchapter\s+\d|\bverse\s+\d|\bISBN\b)"
)
END_PUNCT = re.compile(r'[.!?]["\u201d\u2019\')\]]?$')


def load_env() -> None:
    """Load local Supabase env vars without overriding an existing shell env."""
    for path in (ROOT / ".env", ROOT / ".env.local"):
        if not path.is_file():
            continue
        for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[7:].strip()
            if "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            if key and key not in os.environ:
                os.environ[key] = value.strip().strip('"').strip("'")


def clean_text(raw: str) -> str:
    """Strip markup/BOM/verse numbering and normalize whitespace."""
    text = str(raw or "").replace("\ufeff", "").replace("\xad", "").replace("\u00ac", "")
    text = re.sub(r"<[^>]*>", " ", text)
    text = re.sub(r"^\s*[-–—]+", "", text)
    text = re.sub(r"^\d{1,3}[.)]?\s+", "", text)
    text = re.sub(r"^\w{2,20}\s+\d{1,3}[.)]\s+", "", text)
    return re.sub(r"\s+", " ", text).strip()


def is_short_clean_sentence(text: str) -> bool:
    """Keep short, self-contained sentences; drop headers and walls of text."""
    if not (25 <= len(text) <= 200):
        return False
    if "\ufffd" in text or any(ord(ch) < 32 for ch in text):
        return False
    if "..." in text or "…" in text or "~" in text:
        return False
    if BAD_CONTENT.search(text) or text[0].isdigit():
        return False
    words = text.split()
    if not (4 <= len(words) <= 28):
        return False
    letters = sum(ch.isalpha() for ch in text)
    if letters < 18 or letters / len(text) < 0.72:
        return False
    if sum(ch.isdigit() for ch in text) > 1:
        return False
    return bool(END_PUNCT.search(text))


def sample_bucket(bucket: list, total: int, rng: random.Random) -> list:
    """Prefer a deterministic sample; top up from other domains if short."""
    shuffled = bucket[:]
    rng.shuffle(shuffled)
    return shuffled[:total]


def curate(per_dialect: int, seed: int) -> list:
    """Read generated JSONL and return balanced, deduplicated reference rows."""
    rows = []
    seen_global = set()
    half = max(1, per_dialect // 2)

    for code, (label, filename) in LANGUAGES.items():
        path = OUTPUT_DIR / filename
        if not path.is_file():
            print(f"  [warn] missing {path} (run fetch_palito.py --export first)")
            continue

        buckets = {"literary": [], "religious": []}
        seen_local = set()
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    continue
                text = clean_text(record.get("text", ""))
                key = text.casefold()
                if not is_short_clean_sentence(text) or key in seen_local:
                    continue
                seen_local.add(key)
                domain = record.get("domain", "literary")
                buckets.setdefault(domain, []).append(text)

        rng = random.Random(f"{seed}:{code}")
        picks = sample_bucket(buckets.get("literary", []), half, rng)
        picks += sample_bucket(buckets.get("religious", []), per_dialect - half, rng)
        if len(picks) < per_dialect:
            used = set(picks)
            extras = [t for bucket in buckets.values() for t in bucket if t not in used]
            picks += extras[: per_dialect - len(picks)]
        rng.shuffle(picks)

        for text in picks[:per_dialect]:
            key = text.casefold()
            if key in seen_global:
                continue
            seen_global.add(key)
            rows.append(
                {
                    "id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"palito:{code}:{key}")),
                    "dialect": label,
                    "lang_code": code,
                    "source": SOURCE,
                    "text": text,
                }
            )
    return rows


def validate(rows: list) -> None:
    """Fail early on malformed, duplicate or mislabeled curated rows."""
    ids = set()
    texts = set()
    for row in rows:
        if set(row) != REQUIRED_FIELDS:
            raise ValueError(f"unexpected fields: {sorted(row)}")
        if row["lang_code"] not in LANGUAGES:
            raise ValueError(f"unknown lang_code: {row['lang_code']}")
        if row["dialect"] != LANGUAGES[row["lang_code"]][0]:
            raise ValueError(f"dialect/label mismatch: {row}")
        if not (20 <= len(row["text"]) <= 260):
            raise ValueError(f"text length out of range: {row['id']}")
        if row["id"] in ids or (row["lang_code"], row["text"].casefold()) in texts:
            raise ValueError(f"duplicate row: {row['id']}")
        ids.add(row["id"])
        texts.add((row["lang_code"], row["text"].casefold()))


def write_curated(rows: list) -> None:
    REFERENCE_DIR.mkdir(parents=True, exist_ok=True)
    with REFERENCE_FILE.open("w", encoding="utf-8", newline="\n") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"Wrote {len(rows)} curated rows -> {REFERENCE_FILE.relative_to(ROOT)}")


def read_curated() -> list:
    rows = []
    with REFERENCE_FILE.open(encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                rows.append(json.loads(line))
    return rows


def print_counts(rows: list) -> None:
    counts = {row["lang_code"]: 0 for row in rows}
    for row in rows:
        counts[row["lang_code"]] = counts.get(row["lang_code"], 0) + 1
    for code, (label, _) in LANGUAGES.items():
        print(f"  {code:>3} {label:<16} {counts.get(code, 0):>4}")
    print(f"  total: {len(rows)}")


def request(url: str, key: str, method: str, path: str, payload=None, headers=None):
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    all_headers = {
        "apikey": key,
        "Authorization": "Bearer " + key,
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    if headers:
        all_headers.update(headers)
    req = urllib.request.Request(url.rstrip("/") + path, data=data, method=method, headers=all_headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, response.read().decode("utf-8", "replace"), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), dict(error.headers)


def error_message(body: str) -> str:
    try:
        parsed = json.loads(body)
        return str(parsed.get("message") or parsed.get("hint") or body)[:240]
    except (ValueError, AttributeError):
        return body[:240]


def import_rows(rows: list) -> bool:
    load_env()
    url = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL") or ""
    key = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_SECRET_KEY")
        or ""
    )
    if not url or not key:
        print("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (see .env.example).")
        return False

    status, body, _ = request(url, key, "GET", f"/rest/v1/{TABLE}?select=id&limit=1")
    if status == 404:
        print(
            f"Table public.{TABLE} does not exist yet. Apply this migration once "
            "in the Supabase SQL Editor:\n"
            "  supabase/migrations/20261219000003_dialect_corpus_samples.sql"
        )
        return False
    if status >= 400:
        print(f"Supabase preflight failed ({status}): {error_message(body)}")
        return False

    batch_size = 100
    for start in range(0, len(rows), batch_size):
        batch = rows[start : start + batch_size]
        status, body, _ = request(
            url,
            key,
            "POST",
            f"/rest/v1/{TABLE}?on_conflict=id",
            payload=batch,
            headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )
        if status >= 400:
            print(f"Upsert failed at row {start} ({status}): {error_message(body)}")
            return False
        print(f"  upserted rows {start + 1}-{start + len(batch)}")

    _, _, headers = request(
        url,
        key,
        "GET",
        f"/rest/v1/{TABLE}?select=id",
        headers={"Prefer": "count=exact", "Range": "0-0"},
    )
    content_range = next(
        (value for name, value in headers.items() if name.lower() == "content-range"), ""
    )
    total = content_range.rsplit("/", 1)[-1] if "/" in content_range else "unknown"
    print(f"Supabase {TABLE}: {total} row(s) total after import.")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--prepare", action="store_true", help="regenerate the curated JSONL (no network)"
    )
    parser.add_argument(
        "--import", dest="do_import", action="store_true", help="upsert curated rows into Supabase"
    )
    parser.add_argument(
        "--dry-run", action="store_true", help="show curated counts; do not write to Supabase"
    )
    parser.add_argument("--per-dialect", type=int, default=40, help="samples per dialect (default 40)")
    parser.add_argument("--seed", type=int, default=7, help="deterministic sampling seed")
    args = parser.parse_args()

    if not (args.prepare or args.do_import or args.dry_run):
        args.do_import = True

    if args.prepare or not REFERENCE_FILE.is_file():
        rows = curate(args.per_dialect, args.seed)
        if not rows:
            print("No curated rows. Run fetch_palito.py --export first.")
            return 1
        validate(rows)
        write_curated(rows)
    else:
        rows = read_curated()
        validate(rows)
        print(f"Loaded {len(rows)} curated rows from {REFERENCE_FILE.relative_to(ROOT)}")

    print("Curated samples by dialect:")
    print_counts(rows)

    if args.prepare and not args.do_import and not args.dry_run:
        return 0
    if args.dry_run:
        print("Dry run: no Supabase writes.")
        print(f"Example: {rows[0]['dialect']} / {rows[0]['text']}")
        return 0
    return 0 if import_rows(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
