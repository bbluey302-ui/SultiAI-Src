-- Wearable preferences & paired device sessions synced per authenticated Supabase user

create table if not exists public.wearable_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  watch_theme text not null default 'system' check (watch_theme in ('dark', 'light', 'system', 'ocean', 'sunset', 'forest', 'neon', 'amoled')),
  default_mode text not null default 'talk_to_ai' check (default_mode in ('talk_to_ai', 'talk_and_translate')),
  source_language text not null default 'english',
  target_language text not null default 'cebuano',
  preferred_voice text not null default 'jen',
  updated_at timestamptz not null default now()
);

alter table public.wearable_preferences enable row level security;

create policy "Users can read own wearable preferences"
  on public.wearable_preferences for select
  using (auth.uid() = user_id);

create policy "Users can upsert own wearable preferences"
  on public.wearable_preferences for insert
  with check (auth.uid() = user_id);

create policy "Users can update own wearable preferences"
  on public.wearable_preferences for update
  using (auth.uid() = user_id);

create table if not exists public.wearable_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_key text not null,
  device_label text not null default 'Smartwatch Browser',
  is_simulated boolean not null default false,
  revoked_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_key)
);

alter table public.wearable_devices enable row level security;

create policy "Users can read own wearable devices"
  on public.wearable_devices for select
  using (auth.uid() = user_id);

create policy "Users can register own wearable devices"
  on public.wearable_devices for insert
  with check (auth.uid() = user_id);

create policy "Users can update own wearable devices"
  on public.wearable_devices for update
  using (auth.uid() = user_id);

create policy "Users can delete own wearable devices"
  on public.wearable_devices for delete
  using (auth.uid() = user_id);
