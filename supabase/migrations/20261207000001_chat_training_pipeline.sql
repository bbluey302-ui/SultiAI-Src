-- ============================================================================
-- Chat-to-training data pipeline
-- ----------------------------------------------------------------------------
-- chat_training_logs  : every completed chat turn, PII-redacted, with an
--                       eligibility flag and per-user opt-out support.
-- training_datasets   : versioned build metadata for exported JSONL datasets.
-- user_training_preferences : per-learner opt-out toggle (own-row RLS).
--
-- Log + dataset tables are service-role only: learners must not be able to
-- read other people's messages or tamper with build records.
-- ============================================================================

create table if not exists public.chat_training_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  session_id text,
  channel text not null default 'chat' check (channel in ('chat', 'voice', 'scenario', 'translation', 'community', 'feedback')),
  record_type text not null default 'chat_turn'
    check (record_type in ('chat_turn', 'community_phrase', 'feedback_correction')),
  user_message text not null,
  assistant_response text,
  target_language text,
  target_dialect text,
  agent_id text,
  user_feedback text,
  is_training_eligible boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.chat_training_logs is
  'PII-redacted chat turns eligible for training-dataset export.';

create index if not exists chat_training_logs_eligible_idx
  on public.chat_training_logs (is_training_eligible, created_at);

create index if not exists chat_training_logs_user_idx
  on public.chat_training_logs (user_id, created_at desc);

create index if not exists chat_training_logs_record_type_idx
  on public.chat_training_logs (record_type, is_training_eligible);

alter table public.chat_training_logs enable row level security;
-- No policies: service role only.

create table if not exists public.training_datasets (
  id uuid primary key default gen_random_uuid(),
  dataset_id text not null unique,
  name text,
  status text not null default 'building' check (status in ('building', 'built', 'failed')),
  record_count integer not null default 0 check (record_count >= 0),
  source_range jsonb,
  file_path text,
  error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  built_at timestamptz
);

comment on table public.training_datasets is
  'Versioned training-dataset build records (JSONL fine-tuning exports).';

alter table public.training_datasets enable row level security;
-- No policies: service role only.

create table if not exists public.user_training_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  opted_out boolean not null default false,
  updated_at timestamptz not null default now()
);

comment on table public.user_training_preferences is
  'Per-learner opt-out for chat-to-training logging.';

alter table public.user_training_preferences enable row level security;

drop policy if exists "training_prefs_select_own" on public.user_training_preferences;
create policy "training_prefs_select_own"
  on public.user_training_preferences for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "training_prefs_insert_own" on public.user_training_preferences;
create policy "training_prefs_insert_own"
  on public.user_training_preferences for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "training_prefs_update_own" on public.user_training_preferences;
create policy "training_prefs_update_own"
  on public.user_training_preferences for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
