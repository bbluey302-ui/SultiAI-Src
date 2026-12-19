-- Lightweight, read-only reference samples for Sulti AI Chat / Voice Agent RAG.
-- Curated from SEACrowd/palito by data_pipeline/import_to_supabase.py.
--
-- SAFETY: this migration ONLY creates the new dialect_corpus_samples table.
-- It does not alter, drop, or seed dialect_region_reports, dialect_region_stats,
-- or ph_province_dialects. No existing data is touched.

create table if not exists public.dialect_corpus_samples (
  id uuid primary key default gen_random_uuid(),
  dialect text not null check (dialect in (
    'Cebuano/Bisaya', 'Tagalog', 'Hiligaynon', 'Ilocano',
    'Bicolano', 'Waray', 'Kapampangan', 'Pangasinan'
  )),
  lang_code text not null check (lang_code in (
    'bik', 'ceb', 'hil', 'ilo', 'pag', 'pam', 'tgl', 'war'
  )),
  source text not null,
  text text not null check (char_length(text) between 20 and 260),
  created_at timestamptz not null default now(),
  -- Lets the importer re-run safely even if a row is inserted with a fresh id.
  unique (lang_code, text)
);

create index if not exists dialect_corpus_samples_dialect_idx
  on public.dialect_corpus_samples (dialect, lang_code);

comment on table public.dialect_corpus_samples is
  'Short, deduplicated PALITO sentences per Philippine dialect; RAG reference only.';

alter table public.dialect_corpus_samples enable row level security;
-- No public policies: reads/writes go through the Express API or the import
-- script with the service-role key, which bypasses RLS.
