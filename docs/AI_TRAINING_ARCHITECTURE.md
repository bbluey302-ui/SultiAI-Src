# SultiAI Hybrid AI Architecture — Training & Model Adaptation

How SultiAI combines **pre-trained foundation models** with a **system-level
domain-adaptation layer** to serve Bisaya/Filipino learners. The ~70/30
capability split referenced in the docs is an *architectural framing* — it
describes which layer owns which responsibility, not a hardcoded metric.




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
│  • Community-validated phrase corpus (learner_community_posts +    │
│    logged community contributions)                                 │
│  • Continuous user-data pipeline: chat turns, community phrases,   │
│    and explicit corrections -> PII-redacted chat_training_logs ->  │
│    versioned JSONL datasets (training_datasets) -> fine-tune/      │
│    evaluation loop                                                 │
│                                                                    │
│  Implemented in server/training/ (chatTraining.ts,                 │
│  domainAdaptation.ts). See TRAINING_DATA_PIPELINE.md.              │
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

## Module map

- `server/training/chatTraining.ts` — logging, PII redaction, opt-out,
  dataset builder, corpus stats.
- `server/training/domainAdaptation.ts` — Layer-2 constants, data-source
  registry, and `summarizeDomainAdaptationCorpus()` for dashboards.
- `server/training/index.ts` — public module surface.
- `server/ai/` — Layer-1 provider routing, identity guard (incl. the
  30-day deleted-account cooldown), token wallet.
- `supabase/migrations/20261207000001_chat_training_pipeline.sql` —
  `chat_training_logs`, `training_datasets`, `user_training_preferences`.

## Non-disruption guarantees

- All logging is fire-and-forget (`void …`) and never throws — chat latency
  and UX are unaffected.
- Log/dataset tables are service-role only (no public RLS policies).
- Opted-out users are excluded at write time; account deletion anonymizes
  (`user_id … on delete set null`) rather than deleting corpus rows.
