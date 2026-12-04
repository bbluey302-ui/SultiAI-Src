-- SultiAI: apply these migrations in the Supabase SQL Editor.
-- Run this entire file once. It is safe to re-run because all statements are idempotent.
-- After it succeeds, refresh the app; the Community Hub will load from the new tables.
-- Persistent learner content for the authenticated SultiAI app.
--
-- The original `saved_phrases` and `community_posts` tables from
-- 20260827073100_new-migration.sql use INTEGER user ids tied to the legacy
-- `public.users` table. Supabase Auth issues UUIDs, so this migration adds
-- UUID-keyed tables used by the learner backend. It is additive and does not
-- touch the legacy tables.

create extension if not exists pgcrypto;

-- ============================================================
-- 1. Saved phrases
-- ============================================================
create table if not exists public.learner_saved_phrases (
  phrase_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  phrase text not null,
  translation text,
  language text not null default 'cebuano',
  source text default 'manual',
  category text,
  created_at timestamptz not null default now()
);

create index if not exists idx_learner_saved_phrases_user
  on public.learner_saved_phrases (user_id, created_at desc);

alter table public.learner_saved_phrases enable row level security;

drop policy if exists "Learners manage own saved phrases" on public.learner_saved_phrases;
create policy "Learners manage own saved phrases"
  on public.learner_saved_phrases
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- 2. Community posts / comments / likes / reports
-- ============================================================
create table if not exists public.learner_community_posts (
  post_id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  author_name text not null default 'Learner',
  author_avatar text,
  category text not null default 'Expression',
  title text not null,
  content_bisaya text not null,
  content_english text not null default 'Translation not provided yet.',
  dialect_note text,
  is_seed boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_learner_community_posts_created
  on public.learner_community_posts (created_at desc)
  where hidden = false;

create table if not exists public.learner_community_comments (
  comment_id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.learner_community_posts(post_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Learner',
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_learner_community_comments_post
  on public.learner_community_comments (post_id, created_at asc);

create table if not exists public.learner_community_likes (
  post_id uuid not null references public.learner_community_posts(post_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.learner_community_reports (
  report_id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.learner_community_posts(post_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default 'Reported from the community feed',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

alter table public.learner_community_posts enable row level security;
alter table public.learner_community_comments enable row level security;
alter table public.learner_community_likes enable row level security;
alter table public.learner_community_reports enable row level security;

drop policy if exists "Anyone signed in can read visible posts" on public.learner_community_posts;
create policy "Anyone signed in can read visible posts"
  on public.learner_community_posts
  for select
  to authenticated
  using (hidden = false);

drop policy if exists "Learners create own posts" on public.learner_community_posts;
create policy "Learners create own posts"
  on public.learner_community_posts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Learners update own posts" on public.learner_community_posts;
create policy "Learners update own posts"
  on public.learner_community_posts
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Learners delete own posts" on public.learner_community_posts;
create policy "Learners delete own posts"
  on public.learner_community_posts
  for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Anyone signed in can read comments" on public.learner_community_comments;
create policy "Anyone signed in can read comments"
  on public.learner_community_comments
  for select
  to authenticated
  using (true);

drop policy if exists "Learners create own comments" on public.learner_community_comments;
create policy "Learners create own comments"
  on public.learner_community_comments
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Learners delete own comments" on public.learner_community_comments;
create policy "Learners delete own comments"
  on public.learner_community_comments
  for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Anyone signed in can read likes" on public.learner_community_likes;
create policy "Anyone signed in can read likes"
  on public.learner_community_likes
  for select
  to authenticated
  using (true);

drop policy if exists "Learners manage own likes" on public.learner_community_likes;
create policy "Learners manage own likes"
  on public.learner_community_likes
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Learners create reports" on public.learner_community_reports;
create policy "Learners create reports"
  on public.learner_community_reports
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Learners read own reports" on public.learner_community_reports;
create policy "Learners read own reports"
  on public.learner_community_reports
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Curated starter posts. They are real rows (is_seed = true) so a fresh
-- deployment has an inviting community feed without pretending to be learner
-- activity. The server never counts them as the signed-in learner's work.
insert into public.learner_community_posts
  (post_id, user_id, author_name, category, title, content_bisaya, content_english, dialect_note, is_seed)
values
  (
    '11111111-1111-4111-8111-111111111111',
    null,
    'SultiAI Team',
    'Expression',
    'When do locals say "Lugar lang"?',
    'Lugar lang, palihog!',
    'Please stop here, driver!',
    'Common in Davao jeepneys; say it clearly before your stop.',
    true
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    null,
    'SultiAI Team',
    'Cultural Tip',
    'A warm way to greet a market vendor',
    'Maayong buntag, Ate. Tagpila ang mangga?',
    'Good morning, older sister. How much are the mangoes?',
    'Using "Ate" or "Kuya" is friendly and respectful with vendors.',
    true
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    null,
    'SultiAI Team',
    'Pronunciation',
    'Practise the open vowels in "Maayong buntag"',
    'Maayong buntag sa inyong tanan!',
    'Good morning to all of you!',
    'Keep the vowels open and avoid swallowing the final -ng.',
    true
  )
on conflict (post_id) do nothing;

-- Hardening for the UUID-keyed learner content tables added in
-- 20261129000001_learner_content_and_speech.sql.
--
-- This follow-up migration keeps the original migration immutable for deployed
-- environments and fixes role scoping, moderation-flag protection, hidden-post
-- interaction rules, duplicate reports, and basic data constraints.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. Saved phrases: explicit authenticated role + validation
-- ------------------------------------------------------------
drop policy if exists "Learners manage own saved phrases" on public.learner_saved_phrases;
create policy "Learners manage own saved phrases"
  on public.learner_saved_phrases
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.learner_saved_phrases
  drop constraint if exists learner_saved_phrases_language_check;
alter table public.learner_saved_phrases
  add constraint learner_saved_phrases_language_check
  check (language in ('cebuano', 'filipino', 'english'));

alter table public.learner_saved_phrases
  drop constraint if exists learner_saved_phrases_text_length_check;
alter table public.learner_saved_phrases
  add constraint learner_saved_phrases_text_length_check
  check (
    char_length(phrase) between 1 and 500
    and coalesce(char_length(translation), 0) <= 500
    and coalesce(char_length(source), 0) <= 40
    and coalesce(char_length(category), 0) <= 60
  );

-- ------------------------------------------------------------
-- 2. Community post constraints and protected moderation flags
-- ------------------------------------------------------------
alter table public.learner_community_posts
  drop constraint if exists learner_community_posts_text_length_check;
alter table public.learner_community_posts
  add constraint learner_community_posts_text_length_check
  check (
    char_length(author_name) between 1 and 60
    and char_length(title) between 1 and 160
    and char_length(content_bisaya) between 1 and 800
    and char_length(content_english) between 1 and 800
    and coalesce(char_length(dialect_note), 0) <= 300
    and coalesce(char_length(author_avatar), 0) <= 500
  );

create or replace function public.learner_protect_post_moderation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Authors may edit their wording, but must not flip staff-controlled flags.
  -- Only authenticated end-user sessions are restricted; the admin console
  -- (service_role key / sb_secret_ key) is allowed to moderate.
  if coalesce(auth.role(), '') = 'authenticated' then
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    new.is_seed := old.is_seed;
    new.hidden := old.hidden;
  end if;
  return new;
end;
$$;

drop trigger if exists learner_protect_post_moderation on public.learner_community_posts;
create trigger learner_protect_post_moderation
  before update on public.learner_community_posts
  for each row execute function public.learner_protect_post_moderation();

-- ------------------------------------------------------------
-- 3. Comments/likes/reports only apply to visible posts
-- ------------------------------------------------------------
drop policy if exists "Anyone signed in can read comments" on public.learner_community_comments;
create policy "Anyone signed in can read comments"
  on public.learner_community_comments
  for select
  to authenticated
  using (
    exists (
      select 1 from public.learner_community_posts p
      where p.post_id = learner_community_comments.post_id and p.hidden = false
    )
  );

drop policy if exists "Learners create own comments" on public.learner_community_comments;
create policy "Learners create own comments"
  on public.learner_community_comments
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.learner_community_posts p
      where p.post_id = learner_community_comments.post_id and p.hidden = false
    )
  );

alter table public.learner_community_comments
  drop constraint if exists learner_community_comments_text_length_check;
alter table public.learner_community_comments
  add constraint learner_community_comments_text_length_check
  check (char_length(author_name) between 1 and 60 and char_length(body) between 1 and 600);

drop policy if exists "Anyone signed in can read likes" on public.learner_community_likes;
create policy "Anyone signed in can read likes"
  on public.learner_community_likes
  for select
  to authenticated
  using (
    exists (
      select 1 from public.learner_community_posts p
      where p.post_id = learner_community_likes.post_id and p.hidden = false
    )
  );

drop policy if exists "Learners manage own likes" on public.learner_community_likes;
create policy "Learners manage own likes"
  on public.learner_community_likes
  for all
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.learner_community_posts p
      where p.post_id = learner_community_likes.post_id and p.hidden = false
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.learner_community_posts p
      where p.post_id = learner_community_likes.post_id and p.hidden = false
    )
  );

alter table public.learner_community_reports
  drop constraint if exists learner_community_reports_unique;
alter table public.learner_community_reports
  add constraint learner_community_reports_unique unique (post_id, user_id);

drop policy if exists "Learners create reports" on public.learner_community_reports;
create policy "Learners create reports"
  on public.learner_community_reports
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.learner_community_posts p
      where p.post_id = learner_community_reports.post_id and p.hidden = false
    )
  );

create index if not exists idx_learner_community_reports_user
  on public.learner_community_reports (user_id, created_at desc);
create index if not exists idx_learner_community_reports_post
  on public.learner_community_reports (post_id);
