-- Dialect Map: privacy-safe, region-level dialect aggregation.
-- Stores only coarse location (region/province/city names — never lat/lng
-- or street addresses) plus detected dialect + confidence + source.

create table if not exists public.dialect_region_reports (
  id uuid primary key default gen_random_uuid(),
  region text not null default 'Unsorted',
  province text not null default 'Unsorted',
  city text,
  detected_dialect text not null,
  confidence numeric(4,3) not null default 0,
  source_type text not null check (source_type in ('profile', 'chat', 'voice', 'translation')),
  created_at timestamptz not null default now()
);

create index if not exists dialect_region_reports_province_idx
  on public.dialect_region_reports (province, detected_dialect);
create index if not exists dialect_region_reports_created_idx
  on public.dialect_region_reports (created_at desc);

-- Aggregated rollup refreshed on read by the API; kept as a view for
-- ad-hoc Supabase inspection.
create or replace view public.dialect_region_stats as
select
  province,
  region,
  detected_dialect,
  count(*)::int as reports,
  round(avg(confidence)::numeric, 3) as avg_confidence,
  max(created_at) as last_seen_at
from public.dialect_region_reports
group by province, region, detected_dialect;

alter table public.dialect_region_reports enable row level security;
-- No public policies: all reads/writes go through the Express API using the
-- service role, which bypasses RLS.
