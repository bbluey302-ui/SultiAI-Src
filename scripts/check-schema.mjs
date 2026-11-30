import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';

if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const required = [
  'learner_saved_phrases',
  'learner_community_posts',
  'learner_community_comments',
  'learner_community_likes',
  'learner_community_reports',
];

const missing = [];
for (const table of required) {
  // A real GET is required: PostgREST's HEAD response can mask a missing table.
  const { error } = await supabase.from(table).select('*').limit(1);
  if (error?.code === 'PGRST205') missing.push(table);
  else if (error) {
    console.error(`${table}: ${error.message}`);
    process.exitCode = 1;
  } else {
    console.log(`${table}: OK`);
  }
}

if (missing.length > 0) {
  console.error(`\nMissing tables: ${missing.join(', ')}`);
  console.error('Paste supabase/APPLY_MIGRATIONS_NOW.sql into the Supabase SQL Editor and run it.');
  process.exit(1);
}
