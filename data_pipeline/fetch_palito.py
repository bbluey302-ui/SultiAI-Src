"""Fetch and inspect the SEACrowd/palito dataset (Philippine languages corpus).

PALITO is hosted on HF as a script-based dataset (SEACrowd/palito); the script
itself just downloads 16 raw text files (literary + religious) per language
from the PALITO GitHub repo. This script fetches those files directly so it
works on modern `datasets`/Python without trust_remote_code.

Usage:
    python data_pipeline/fetch_palito.py            # inspect + download raw files
    python data_pipeline/fetch_palito.py --export   # download + export clean JSONL
"""
import argparse
import json
import re
import sys
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).parent
RAW_DIR = ROOT / "raw"
OUT_DIR = ROOT / "output"

# ISO-639-3 code -> (language name, SultiAI dialect label, export filename)
LANGUAGES = {
    "bik": ("Bikol", "Bicolano", "palito_bik.jsonl"),
    "ceb": ("Cebuano", "Cebuano/Bisaya", "palito_ceb.jsonl"),
    "hil": ("Hiligaynon", "Hiligaynon", "palito_hil.jsonl"),
    "ilo": ("Ilocano", "Ilocano", "palito_ilo.jsonl"),
    "tgl": ("Tagalog", "Tagalog", "palito_tgl.jsonl"),
    "pam": ("Kapampangan", "Kapampangan", "palito_pam.jsonl"),
    "pag": ("Pangasinense", "Pangasinan", "palito_pag.jsonl"),
    "war": ("Waray", "Waray", "palito_war.jsonl"),
}

BASE_URL = (
    "https://raw.githubusercontent.com/imperialite/"
    "Philippine-Languages-Online-Corpora/master/"
    "PALITO%20Corpus/Data/{lang}_{kind}_Text.txt"
)
KINDS = ["Literary", "Religious"]


def download(url: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 0:
        return True
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "sultiai-data-pipeline"})
        with urllib.request.urlopen(req, timeout=60) as r, dest.open("wb") as f:
            f.write(r.read())
        return True
    except Exception as e:
        print(f"  [warn] download failed {url}: {e}")
        return False


def clean_line(line: str) -> str:
    """Return normalized text, or '' if empty/malformed."""
    if not isinstance(line, str):
        return ""
    s = re.sub(r"\s+", " ", line).strip()
    return s if len(s) >= 3 else ""


def fetch_raw() -> dict:
    """Download all raw files; return {code: {kind: [lines]}}."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    data = {}
    for code, (name, _, _) in LANGUAGES.items():
        data[code] = {}
        for kind in KINDS:
            url = BASE_URL.format(lang=name, kind=kind)
            dest = RAW_DIR / f"{code}_{kind.lower()}.txt"
            if download(url, dest):
                lines = dest.read_text(encoding="utf-8", errors="replace").splitlines()
                data[code][kind] = lines
                print(f"  {code} {kind}: {len(lines)} raw lines")
    return data


def inspect(data: dict):
    total = 0
    for code, kinds in data.items():
        n = sum(len(v) for v in kinds.values())
        total += n
        print(f"\n=== {code} ({LANGUAGES[code][0]}) — {n} lines ===")
        sample = next((clean_line(l) for v in kinds.values() for l in v if clean_line(l)), "")
        print(f"  sample: {sample[:200]}")
    print(f"\nTotal raw lines: {total}")


def export(data: dict):
    """Clean, dedupe, and write per-dialect JSONL + SFT aggregate + manifest."""
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    by_file: dict[str, list] = {}
    seen = set()
    dropped = 0

    for code, kinds in data.items():
        lang_name, label, fname = LANGUAGES[code]
        for kind, lines in kinds.items():
            for line in lines:
                text = clean_line(line)
                if not text:
                    dropped += 1
                    continue
                key = (fname, text.lower())
                if key in seen:
                    dropped += 1
                    continue
                seen.add(key)
                by_file.setdefault(fname, []).append({
                    "text": text,
                    "dialect": label,
                    "lang_code": code,
                    "domain": kind.lower(),  # literary | religious
                    "source": "SEACrowd/palito (PALITO Corpus, Dita et al. 2009)",
                })

    manifest = {"source": "SEACrowd/palito", "files": {}, "dropped": dropped}
    for fname, recs in sorted(by_file.items()):
        path = OUT_DIR / fname
        with path.open("w", encoding="utf-8") as f:
            for rec in recs:
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        manifest["files"][fname] = len(recs)
        print(f"  wrote {fname}: {len(recs)} rows")

    # SFT/RAG-friendly aggregate: instruction -> output pairs per dialect
    sft_path = OUT_DIR / "palito_sft.jsonl"
    n_sft = 0
    with sft_path.open("w", encoding="utf-8") as f:
        for fname, recs in by_file.items():
            label = LANGUAGES[[c for c, (_, _, fn) in LANGUAGES.items() if fn == fname][0]][1]
            for rec in recs:
                f.write(json.dumps({
                    "instruction": f"Respond naturally in {label} (Philippine dialect).",
                    "input": "",
                    "output": rec["text"],
                    "dialect": rec["dialect"],
                    "lang_code": rec["lang_code"],
                    "domain": rec["domain"],
                    "source": rec["source"],
                }, ensure_ascii=False) + "\n")
                n_sft += 1
    manifest["files"]["palito_sft.jsonl"] = n_sft
    print(f"  wrote palito_sft.jsonl: {n_sft} SFT records")

    (OUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nDropped (empty/dup/malformed): {dropped}")
    print(f"Outputs in {OUT_DIR}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--export", action="store_true", help="export clean JSONL files")
    args = ap.parse_args()

    print("Downloading PALITO raw corpora (8 languages x literary+religious) ...")
    data = fetch_raw()
    inspect(data)
    if args.export:
        print("\nExporting clean JSONL ...")
        export(data)
    else:
        print("\nRe-run with --export to write clean JSONL files to data_pipeline/output/")


if __name__ == "__main__":
    sys.exit(main())
