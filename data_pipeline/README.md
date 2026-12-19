# PALITO Data Pipeline

Fetches and exports the **PALITO corpus** (Dita, Roxas & Inventado 2009 —
Philippine Languages Online Corpora, via `SEACrowd/palito`) for use in
SultiAI's RAG, SFT, and dialect reference data.

## Files

| File | Purpose |
|---|---|
| `fetch_palito.py` | Downloads the 16 raw corpora (8 languages × literary + religious) straight from the PALITO GitHub repo — the HF `SEACrowd/palito` repo is script-only and `trust_remote_code` is no longer supported, so this bypasses it entirely. |
| `raw/` | Raw `.txt` downloads (gitignored). |
| `output/` | Clean exported JSONL (gitignored). |
| `.venv/` | Python virtualenv (gitignored). |

## Exported JSONL schema

Per-dialect files (`palito_<code>.jsonl`):

```json
{"text": "...", "dialect": "Cebuano/Bisaya", "lang_code": "ceb", "domain": "literary|religious", "source": "SEACrowd/palito (PALITO Corpus, Dita et al. 2009)"}
```

Aggregate SFT file `palito_sft.jsonl`:

```json
{"instruction": "Respond naturally in Cebuano/Bisaya (Philippine dialect).", "input": "", "output": "...", "dialect": "...", "lang_code": "...", "domain": "...", "source": "..."}
```

Dialect labels match SultiAI's catalog exactly (`dialectMapData.ts`,
`normalizeDialect` in `server/dialectMap.ts`): `Cebuano/Bisaya`, `Tagalog`,
`Hiligaynon`, `Ilocano`, `Bicolano`, `Waray`, `Kapampangan`, `Pangasinan`.

## Results (latest run)

| File | Rows |
|---|---|
| palito_pam.jsonl (Kapampangan) | 18,771 |
| palito_pag.jsonl (Pangasinan) | 15,655 |
| palito_war.jsonl (Waray) | 13,962 |
| palito_ilo.jsonl (Ilocano) | 8,150 |
| palito_ceb.jsonl (Cebuano/Bisaya) | 8,024 |
| palito_hil.jsonl (Hiligaynon) | 6,462 |
| palito_tgl.jsonl (Tagalog) | 6,128 |
| palito_bik.jsonl (Bicolano) | 5,149 |
| **palito_sft.jsonl** | **82,301** |

`manifest.json` in `output/` records per-file counts and the number of
dropped (empty/duplicate/malformed) lines — 51,211 dropped, mostly blank
lines and within-file duplicates.

## Re-running

```powershell
data_pipeline\.venv\Scripts\python data_pipeline\fetch_palito.py --export
```

## Integration notes (no schema/UI/build changes required)

The SultiAI loaders (`server/training/localCorpus.ts`,
`server/rag/datasetChunks.ts`) read **explicit filenames** from
`Trained_dataset/` — they do not auto-glob. To plug PALITO in, pick one:

### Option A — drop-in files + small loader block (recommended)

1. Copy the per-dialect files into `Trained_dataset/`:
   `palito_ceb.jsonl`, `palito_tgl.jsonl`, `palito_ilo.jsonl`,
   `palito_hil.jsonl`, `palito_bik.jsonl`, `palito_war.jsonl`,
   `palito_pam.jsonl`, `palito_pag.jsonl`.
2. Add one loader block to `localCorpus.ts` and `datasetChunks.ts`
   (same pattern as the existing `psa-languages-2020.jsonl` block):
   iterate the `palito_*.jsonl` files, read `text` + `dialect`, and emit
   records/chunks tagged with the dialect label. ~20 lines each.
3. Rebuild: `npm run dataset:build` picks up the new records; RAG index
   rebuild picks up the new chunks.

### Option B — SFT file for training only

Append `output/palito_sft.jsonl` lines into the training JSONL produced by
`npm run dataset:build` (it already has `instruction`/`input`/`output`),
or convert to the record format `build-training-dataset.ts` emits.

### Supabase dialect reference

PALITO sentences are ideal for a future `dialect_examples` table (new
migration only — do NOT alter `ph_province_dialects` or
`dialect_region_reports`). A per-dialect lexicon can also be generated
from these files for dialect-detection validation.

## Caveats

- PALITO is written text (literary + religious), not conversational speech —
  good for SFT style/language modeling, less ideal for chat-turn data.
- License: LGPL (see PALITO repo). Attribute "PALITO Corpus, Dita et al. 2009"
  in any released artifact.
- `seacrowd`/`datasets` were installed in the venv but the loader bypasses
  them (the HF repo is script-based; modern `datasets` removed
  `trust_remote_code`, and seacrowd's config helper uses removed Python
  APIs). The raw GitHub files are the canonical source.
