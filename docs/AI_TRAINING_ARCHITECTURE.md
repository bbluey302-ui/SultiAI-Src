# SultiAI Hybrid AI Architecture — Training & Model Adaptation

How SultiAI combines **pre-trained foundation models**, a **system-level
domain-adaptation layer**, and an optional **LoRA fine-tuning track** to
serve Bisaya/Filipino learners. The ~70/30 capability split referenced in
the docs is an *architectural framing* — it describes which layer owns
which responsibility, not a hardcoded metric. Layer 3 (fine-tuned weights)
is optional and not yet wired into serving; live responses run on
Layer 1 + Layer 2.




```
┌────────────────────────────────────────────────────────────────────┐
│ LAYER 1 — PRE-TRAINED FOUNDATION  (~70% baseline capability)       │
│                                                                    │
│  • Gemini            — chat reasoning, JSON coach replies, vision  │
│  • Whisper / Scribe  — speech-to-text                              │
│  • ElevenLabs / TTS  — coach voice synthesis                       │
│  • Local BERT        — intent classification / NLU routing         │
│                                                                    │
│  General multilingual + speech capability, zero per-learner       │
│  training required. Provider failover + token metering in          │
│  server/ai/ (router.ts, guard.ts, tokens.ts).                      │
└────────────────────────────────────────────────────────────────────┘
                              │
                              │ every learner interaction
                              ▼
┌────────────────────────────────────────────────────────────────────┐
│ LAYER 2 — DOMAIN ADAPTATION  (~30% local specialization)           │
│                                                                    │
│  • Davao Bisaya / Filipino / Cebuano dialect rules, phonetic       │
│    guides, and local scenario intents (jeepney fares, market       │
│    bargaining, BPO interviews, directions)                         │
│  • RAG grounding layer — every language feature retrieves top-k       │
│    corpus chunks (Trained_dataset/, PALITO output, Supabase          │
│    dialect_corpus_samples) and injects them into the LLM prompt,     │
│    so responses are anchored to curated Philippine data rather       │
│    than pure model priors                                            │
│  • Community-validated phrase corpus (learner_community_posts +      │
│    logged community contributions)                                   │
│  • PALITO regional corpora (~82k literary/religious sentences per    │
│    dialect via data_pipeline/, 12k sampled into RAG chunks and       │
│    320 curated rows in dialect_corpus_samples)                       │
│  • Continuous user-data pipeline: chat turns, community phrases,     │
│    and explicit corrections -> PII-redacted chat_training_logs ->    │
│    versioned JSONL datasets (training_datasets) -> fine-tune/        │
│    evaluation loop                                                   │
│                                                                    │
│  Implemented in server/training/ (chatTraining.ts,                 │
│  domainAdaptation.ts, localCorpus.ts), server/rag/ (datasetChunks, │
│  index.ts). See TRAINING_DATA_PIPELINE.md.                         │
└────────────────────────────────────────────────────────────────────┘
┌────────────────────────────────────────────────────────────────────┐
│ LAYER 3 — FINE-TUNED WEIGHTS  (optional, adapter-based)            │
│                                                                    │
│  • training/train.py — LoRA SFT on the merged JSONL dataset        │
│    (local transformers+peft+trl path on Windows; unsloth path      │
│    intended for Colab/GPU)                                          │
│  • Smoke-tested: Qwen2.5-0.5B + LoRA r=16, 200 records, CPU —       │
│    adapter checkpoints under training_output/<run>/adapter/        │
│  • Not yet wired into serving; chat/voice still run on Layer-1     │
│    providers with Layer-2 RAG grounding                             │
└────────────────────────────────────────────────────────────────────┘
```

## Why hybrid?

- **Base models** give broad multilingual ability out of the box but know
  little about Davao Bisaya register, local scenarios, or our coach personas.
- **The adaptation layer** injects that local knowledge deterministically
  (prompts, rules, curated corpus) *and* accumulates a growing, consent-aware
  dataset of real learner interactions that can fine-tune or evaluate the
  base models over time.

## Data sources → dataset

| Record type (`chat_training_logs.record_type`) | Source hook | JSONL shape |
|---|---|---|
| `chat_turn` | `POST /api/sulti/chat` (AI + fallback paths) | instruction → coach reply |
| `community_phrase` | `POST /api/sulti/community/posts` (+comments) | English gloss → native phrase |
| `feedback_correction` | `POST /api/training/feedback` | original → learner correction |

All rows pass through `redactPii()` (emails/phones stripped) and the
`user_training_preferences.opted_out` consent check before insertion.

## Build & inspect

```bash
# Build a versioned JSONL batch (writes training_data/<dataset_id>.jsonl)
npx tsx server/scripts/build-training-dataset.ts --limit 5000 --name "midterm"

# Inspect recorded builds + corpus stats
curl /api/training/datasets
curl /api/training/corpus-stats
```

Dataset builds persist `building → built|failed` status in
`public.training_datasets` (`dataset_id`, `record_count`, `source_range`,
`file_path`, `built_at`) and emit a `TRAINING_DATASET_BUILT` audit event.

The merged local corpus (`server/training/localCorpus.ts`) additionally
folds in `Trained_dataset/` files and `data_pipeline/output/palito_*.jsonl`
(~185k records per build), and `server/rag/datasetChunks.ts` exposes the
same corpora as retrievable chunks for chat, translation, live-translation,
speaking-mission, and scenario-adventure evaluation prompts.

## Fine-tuning (Layer 3)

```bash
# Smoke test / small runs (standard transformers+peft+trl path)
py training/train.py --data training_data/<dataset>.jsonl --max-records 200 --epochs 1

# Full runs are GPU-bound — use Colab + unsloth (see train.py header)
```

Adapters land in `training_output/<run_id>/adapter/`; serving integration
is pending — production responses remain Layer-1 LLM + Layer-2 RAG.

## Module map

- `server/training/chatTraining.ts` — logging, PII redaction, opt-out,
  dataset builder, corpus stats.
- `server/training/localCorpus.ts` — merges `Trained_dataset/` + PALITO
  `palito_*.jsonl` into SFT instruction records.
- `server/training/domainAdaptation.ts` — Layer-2 constants, data-source
  registry, and `summarizeDomainAdaptationCorpus()` for dashboards.
- `server/training/index.ts` — public module surface.
- `server/rag/datasetChunks.ts` — corpus → retrievable chunks (incl.
  PALITO loader).
- `server/rag/index.ts` — dynamic Supabase chunks incl.
  `dialect_corpus_samples`.
- `training/train.py` — LoRA SFT entrypoint (unsloth on GPU, transformers
  fallback locally).
- `data_pipeline/` — PALITO fetch/curation/import scripts.
- `server/ai/` — Layer-1 provider routing, identity guard (incl. the
  30-day deleted-account cooldown), token wallet.
- `supabase/migrations/20261207000001_chat_training_pipeline.sql` —
  `chat_training_logs`, `training_datasets`, `user_training_preferences`.
- `supabase/migrations/20261219000003_dialect_corpus_samples.sql` —
  curated per-dialect reference sentences for RAG.

## Non-disruption guarantees

- All logging is fire-and-forget (`void …`) and never throws — chat latency
  and UX are unaffected.
- Log/dataset tables are service-role only (no public RLS policies).
- Opted-out users are excluded at write time; account deletion anonymizes
  (`user_id … on delete set null`) rather than deleting corpus rows.
