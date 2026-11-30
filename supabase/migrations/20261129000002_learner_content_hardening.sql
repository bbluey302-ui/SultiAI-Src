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
  -- The admin console uses the service_role key, which is allowed to moderate.
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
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
