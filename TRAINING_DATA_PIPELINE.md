# Chat-to-Training Data Pipeline

End-to-end flow that turns live learner conversations into versioned,
curated fine-tuning datasets — running automatically as users chat.

```
Learner chat turn
   │  POST /api/sulti/chat            (server.ts)
   ▼
logChatTrainingTurn()                 (server/training/chatTraining.ts)
   │  • PII redaction (emails, PH/international phone numbers)
   │  • per-user opt-out check (user_training_preferences)
   │  • skips degenerate/empty turns
   ▼
public.chat_training_logs             (Supabase, service-role only)
   │  is_training_eligible = true
   ▼
buildTrainingDataset()                (server/training/chatTraining.ts)
   │  npx tsx server/scripts/build-training-dataset.ts [--limit N] [--since ISO] [--name X]
   │  • status: building → built | failed  (public.training_datasets)
   │  • writes training_data/<dataset_id>.jsonl  (instruction/input/output + metadata)
   │  • merges the local Trained_dataset/ corpus via loadLocalCorpusRecords()
   │    (server/training/localCorpus.ts): scenario.json phrases, bible EN-CEB
   │    pairs, ceb↔fil jsonl pairs, Cebuano/Filipino CSV sentences — all rows
   ▼
public.training_datasets              (build metadata: dataset_id, record_count,
                                       source_range, file_path, built_at)
```

## Database tables (migration `20261207000001_chat_training_pipeline.sql`)

| Table | Purpose | Access |
|---|---|---|
| `chat_training_logs` | One row per completed chat turn: `user_message`, `assistant_response`, `target_language`/`target_dialect`, `agent_id`, `user_feedback`, `is_training_eligible`, `created_at` | service role only (no RLS policies) |
| `training_datasets` | Versioned build records: `dataset_id`, `record_count`, `source_range`, `file_path`, `status`, `built_at` | service role only |
| `user_training_preferences` | Per-learner `opted_out` flag (own-row RLS so users can toggle consent) | authenticated own row |

## Key code

- `server/training/chatTraining.ts`
  - `redactPii()` — strips emails + phone numbers before storage.
  - `isTrainingOptedOut()` — 5-minute cached consent check.
  - `logChatTrainingTurn()` — fire-and-forget insert; **never throws**, so chat
    latency and reliability are unaffected.
  - `buildTrainingDataset()` — queries eligible logs oldest→newest, writes JSONL,
    persists `building → built/failed` status, emits a `TRAINING_DATASET_BUILT`
    audit-log event.
  - `listTrainingDatasets()` — recent builds for verification.
- `server.ts`
  - `/api/sulti/chat` calls `logChatTrainingTurn()` on **both** the AI-provider
    path and the offline linguistic fallback, so every real turn is captured.
  - `GET /api/training/datasets` — read-only list of dataset builds.
- `server/scripts/build-training-dataset.ts` — CLI entry point.

## Dataset JSONL format

```json
{
  "instruction": "You are a SultiAI language coach. Respond in the learner's target language/dialect with a natural, helpful reply plus English support.",
  "input": "<redacted learner message>",
  "output": "<redacted coach reply>",
  "metadata": { "log_id": "...", "channel": "chat", "target_dialect": "davao_bisaya", "created_at": "..." }
}
```

## Operational notes

- Requires `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` on the learner backend.
- `training_data/` is gitignored — datasets are build artifacts, not source.
- Consent: set `user_training_preferences.opted_out = true` for a user to exclude
  their future turns (existing rows remain until manually deleted).
- Cascade: `chat_training_logs.user_id` is `on delete set null`, so account
  deletion anonymizes rather than deletes training rows (deliberate — the
  training corpus survives user churn without PII).
