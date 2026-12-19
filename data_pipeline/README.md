# PALITO Data Pipeline

Fetches and exports the **PALITO corpus** (Dita, Roxas & Inventado 2009 —
Philippine Languages Online Corpora, via `SEACrowd/palito`) for use in
SultiAI's RAG, SFT, and dialect reference data.

## Files

| File | Purpose |
|---|---|
| `fetch_palito.py` | Downloads the 16 raw corpora (8 languages × literary + religious) straight from the PALITO GitHub repo — the HF `SEACrowd/palito` repo is script-only and `trust_remote_code` is no longer supported, so this bypasses it entirely. |
| `raw/` | Raw `.txt` downloads (gitignored). |
| `output/` | Clean exported JSONL (gitignored; large). |
| `reference/dialect_corpus_samples.jsonl` | 320 short, deduplicated, curated samples (40/dialect) — small and committed so Render/CI can read it without the generated corpus. |
| `import_to_supabase.py` | Stdlib-only curator + idempotent Supabase REST importer for `dialect_corpus_samples`. |
| `../supabase/migrations/20261219000003_dialect_corpus_samples.sql` | New-table-only migration for the RAG reference table. |
| `.venv/` | Python virtualenv (gitignored). |

## Exported JSONL schema (verified)

Per-dialect files (`palito_<code>.jsonl`) have exactly these five fields on
every row:

```json
{"text": "...", "dialect": "Cebuano/Bisaya", "lang_code": "ceb", "domain": "literary|religious", "source": "SEACrowd/palito (PALITO Corpus, Dita et al. 2009)"}
```

Aggregate SFT file `palito_sft.jsonl` has exactly these seven fields:

```json
{"instruction": "Respond naturally in Cebuano/Bisaya (Philippine dialect).", "input": "", "output": "...", "dialect": "Cebuano/Bisaya", "lang_code": "ceb", "domain": "literary|religious", "source": "SEACrowd/palito (PALITO Corpus, Dita et al. 2009)"}
```

### Row counts from the current `output/` (match `manifest.json`)

| File | Code | Dialect label | Rows |
|---|---|---|---:|
| `palito_ceb.jsonl` | `ceb` | Cebuano/Bisaya | 8,024 |
| `palito_tgl.jsonl` | `tgl` | Tagalog | 6,128 |
| `palito_hil.jsonl` | `hil` | Hiligaynon | 6,462 |
| `palito_ilo.jsonl` | `ilo` | Ilocano | 8,150 |
| `palito_bik.jsonl` | `bik` | Bicolano | 5,149 |
| `palito_war.jsonl` | `war` | Waray | 13,962 |
| `palito_pam.jsonl` | `pam` | Kapampangan | 18,771 |
| `palito_pag.jsonl` | `pag` | Pangasinan | 15,655 |
| `palito_sft.jsonl` | all | SFT aggregate | 82,301 |

Total per-dialect rows: **82,301**. `manifest.json` records 51,211 dropped
(empty / duplicate / malformed) lines. Labels match SultiAI's catalog exactly
(`dialectMapData.ts`, `normalizeDialect` in `server/dialectMap.ts`).

## Curated RAG sample

`import_to_supabase.py --prepare` reads the ignored `output/*.jsonl` and keeps
only short, self-contained sentences (25–200 chars, 4–28 words, sentence
punctuation), removes HTML/BOM/verse markers and Unicode replacement
characters, deduplicates globally (case-insensitive), and samples 20 literary
+ 20 religious sentences per dialect with a fixed seed. Re-running produces a
byte-identical file. Result: **320 rows, 40 per dialect**, with fields
`id, dialect, lang_code, source, text` (`created_at` is set by Postgres).

## Supabase reference import

The importer writes **only** the new `public.dialect_corpus_samples` table. It
never reads, alters, or drops `dialect_region_reports`,
`dialect_region_stats`, or `ph_province_dialects`.

1. Apply `supabase/migrations/20261219000003_dialect_corpus_samples.sql` once
   in the Supabase SQL Editor (no Supabase CLI required).
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or
   `SUPABASE_SECRET_KEY`) in the repo `.env` — see `.env.example`.
3. From the repo root, PowerShell:

```powershell
# Regenerate the curated lookup JSONL from output/ (optional; no network)
.\data_pipeline\.venv\Scripts\python.exe data_pipeline\import_to_supabase.py --prepare

# Preview without writing
.\data_pipeline\.venv\Scripts\python.exe data_pipeline\import_to_supabase.py --dry-run

# Import (default action): idempotent upsert into Supabase
.\data_pipeline\.venv\Scripts\python.exe data_pipeline\import_to_supabase.py
```

Ids are deterministic UUIDv5 values derived from `lang_code` + normalized
text, and the request uses `?on_conflict=id` with
`Prefer: resolution=merge-duplicates`, so re-running updates the same 320 rows
instead of duplicating or deleting data. The default import reads the committed
`reference/` file, so it works without the large generated corpus.

## Using the samples as RAG context in Sulti AI Chat / Voice Agent

Quick SQL check in the Supabase SQL Editor:

```sql
select id, dialect, lang_code, text
from public.dialect_corpus_samples
where dialect = 'Cebuano/Bisaya'
order by created_at desc
limit 20;
```

Server-side grounding example (service role / `supabaseServer`; add a small
loader in `server/rag/index.ts` `loadDynamicChunks()` if you want these rows in
automatic retrieval — no UI or existing-table changes needed):

```ts
import { supabaseServer } from '../supabaseServer';
import { formatRagContext, type RagHit } from './rag';

const { data } = await supabaseServer!
  .from('dialect_corpus_samples')
  .select('id, dialect, lang_code, text')
  .eq('dialect', 'Cebuano/Bisaya') // SultiAI label
  .limit(20);

const hits: RagHit[] = (data ?? []).map((r) => ({
  id: r.id,
  source: 'dataset',
  title: `${r.dialect} reference sample`,
  language: r.lang_code,
  text: r.text,
  score: 1,
}));
const context = formatRagContext(hits); // append to the Chat/Voice prompt
```

## Exporting SFT pairs later

The curated table (or its reference JSONL) yields instruction/output pairs:

```python
{"instruction": f"Respond naturally in {row['dialect']} (Philippine dialect).",
 "input": "", "output": row["text"]}
```

For full fine-tuning use the untouched `output/palito_sft.jsonl` (82,301
already-formatted pairs). Keep that file local — `output/` is gitignored.

## Re-running the corpus export

```powershell
data_pipeline\.venv\Scripts\python data_pipeline\fetch_palito.py --export
```

## Caveats

- PALITO is written text (literary + religious), not conversational speech —
  good for SFT style/language modeling, less ideal for chat-turn data. The
  curated table is reference/grounding data only, never learner-authored data.
- License: LGPL (see PALITO repo). Attribute "PALITO Corpus, Dita et al. 2009"
  in any released artifact.
- `seacrowd`/`datasets` were installed in the venv but the loader bypasses
  them (the HF repo is script-based; modern `datasets` removed
  `trust_remote_code`, and seacrowd's config helper uses removed Python
  APIs). The raw GitHub files are the canonical source.
