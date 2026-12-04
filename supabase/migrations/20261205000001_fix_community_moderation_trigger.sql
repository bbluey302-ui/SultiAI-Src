-- Fix: admin community moderation (Hide/Show, Curate) silently failed.
--
-- `learner_protect_post_moderation` only allowed flag changes when
-- `request.jwt.claim.role = 'service_role'`. The admin console authenticates
-- with the newer `sb_secret_` API key, which is not a JWT and therefore sets
-- no `request.jwt.claim.role` — the trigger treated every admin update as a
-- learner edit and forced `hidden`/`is_seed` back to their old values.
--
-- The protection only needs to apply to end-user sessions. Restrict it to
-- `auth.role() = 'authenticated'` (learner JWTs); service_role keys, sb_secret
-- keys, and anon requests are all allowed through — RLS still governs what
-- each role may touch.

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
