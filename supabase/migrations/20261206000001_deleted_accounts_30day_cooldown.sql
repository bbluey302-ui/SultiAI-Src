-- ============================================================================
-- Deleted-account 30-day cooldown
-- ----------------------------------------------------------------------------
-- When a learner deletes their account we record the email here before the
-- Supabase auth user is removed. For the next 30 days the learner backend
-- refuses sign-in / re-registration for that email, and the client shows a
-- clear "try again after" message.
--
-- The table is service-role only: learners must never read or write it
-- directly (that would let them clear their own cooldown).
-- ============================================================================

create table if not exists public.deleted_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  supabase_id text,
  deleted_at timestamptz not null default now(),
  cooldown_until timestamptz not null,
  reason text,
  created_at timestamptz not null default now()
);

comment on table public.deleted_accounts is
  'Emails blocked from re-registering for 30 days after account deletion.';

create index if not exists deleted_accounts_email_idx
  on public.deleted_accounts (lower(email));

create index if not exists deleted_accounts_cooldown_idx
  on public.deleted_accounts (cooldown_until);

alter table public.deleted_accounts enable row level security;
-- Intentionally no policies: only the service role (learner backend) can
-- read or write cooldown records.
