-- Additive expansion for Profile → Wearable Control Center.
-- Safe to apply after 20261204000001_wearable_preferences_and_devices.sql.

alter table public.wearable_preferences
  add column if not exists avatar text not null default 'orb',
  add column if not exists orb_accent text not null default 'turquoise',
  add column if not exists orb_motion text not null default 'full',
  add column if not exists clock_style text not null default 'digital',
  add column if not exists time_format text not null default '12h',
  add column if not exists voice_playback boolean not null default true,
  add column if not exists response_length text not null default 'short',
  add column if not exists show_date boolean not null default false,
  add column if not exists show_greeting boolean not null default true,
  add column if not exists timezone text not null default 'Asia/Manila',
  add column if not exists auto_theme boolean not null default false,
  add column if not exists auto_clock_interval integer not null default 30,
  add column if not exists quick_phrases jsonb not null default '["Maayong buntag!","Palihog tabang.","Tagpila ni?"]'::jsonb,
  add column if not exists recent_translations jsonb not null default '[]'::jsonb;

-- New rows should default to Adam (English Coach), matching the server default.
alter table public.wearable_preferences
  alter column preferred_voice set default 'adam';

-- Keep the additive values inside the ranges the browser and server accept.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'wearable_preferences_orb_motion_check'
  ) then
    alter table public.wearable_preferences
      add constraint wearable_preferences_orb_motion_check
      check (orb_motion in ('full', 'calm'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'wearable_preferences_time_format_check'
  ) then
    alter table public.wearable_preferences
      add constraint wearable_preferences_time_format_check
      check (time_format in ('12h', '24h'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'wearable_preferences_response_length_check'
  ) then
    alter table public.wearable_preferences
      add constraint wearable_preferences_response_length_check
      check (response_length in ('short', 'balanced'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'wearable_preferences_auto_clock_interval_check'
  ) then
    alter table public.wearable_preferences
      add constraint wearable_preferences_auto_clock_interval_check
      check (auto_clock_interval in (15, 30, 60));
  end if;
end $$;

create index if not exists wearable_devices_user_last_seen_idx
  on public.wearable_devices (user_id, last_seen_at desc);
