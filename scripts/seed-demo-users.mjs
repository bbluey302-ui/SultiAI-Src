#!/usr/bin/env node
/**
 * Seed DEMO learner accounts for system demonstration only.
 *
 * These are NOT research participants. They exist so the admin console and
 * dashboards can be shown with realistic volume during a capstone defense.
 * Every seeded row is reversible and clearly identifiable:
 *
 *   email          demo001@sultiai.local ... (never a real address)
 *   username       demo001 ...
 *   bio            "Seeded demo account — not a study participant."
 *   password_hash  !seeded-demo-no-login  (these accounts cannot log in)
 *
 * Usage:
 *   node scripts/seed-demo-users.mjs                 # preview, writes nothing
 *   node scripts/seed-demo-users.mjs --apply         # create/refresh demo rows
 *   node scripts/seed-demo-users.mjs --apply --count=120
 *   node scripts/seed-demo-users.mjs --reset --apply # delete every demo row
 *
 * Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (read from .env).
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const RESET = args.includes('--reset');
const countArg = args.find((a) => a.startsWith('--count='));
const COUNT = countArg ? Number(countArg.split('=')[1]) : 50;

if (!Number.isInteger(COUNT) || COUNT < 1 || COUNT > 500) {
  console.error('--count must be an integer between 1 and 500');
  process.exit(1);
}

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error(
    'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Put them in .env at the repo root.'
  );
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const EMAIL_DOMAIN = 'sultiai.local';
const BIO = 'Seeded demo account — not a study participant.';

// Deterministic RNG so re-running produces the same demo dataset.
function mulberry32(seed) {
  return function rng() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Separate stream for names so changing the XP curve does not reshuffle people.
const rngData = mulberry32(20261213);
const rngNames = mulberry32(20261213 ^ 0x9e3779b9);

const FIRST = [
  'Maria',
  'Jose',
  'Ana',
  'Mark',
  'Grace',
  'John Paul',
  'Rhea',
  'Kevin',
  'Angelica',
  'Ramon',
  'Kristine',
  'Paulo',
  'Jasmine',
  'Dennis',
  'Liza',
  'Arnel',
  'Cherry',
  'Michael',
  'Nikki',
  'Rodel',
  'Sheila',
  'Bryan',
  'Joanna',
  'Efren',
  'Michelle',
  'Aldrin',
  'Katrina',
  'Rico',
  'Divine',
  'Renz',
  'Aileen',
  'Jomar',
  'Precious',
  'Nestor',
  'May Ann',
  'Carlo',
  'Rica',
  'Ferdinand',
  'Lovely',
  'Jerome',
  'Hazel',
  'Vincent',
  'Erika',
  'Rey',
  'Maricel',
  'Alvin',
  'Shaira',
  'Danilo',
  'Kaye',
  'Leandro',
];

const LAST = [
  'Santos',
  'Reyes',
  'Cruz',
  'Bautista',
  'Gonzales',
  'Ramos',
  'Mendoza',
  'Garcia',
  'Torres',
  'Flores',
  'Villanueva',
  'Aquino',
  'Navarro',
  'Domingo',
  'Salazar',
  'Pascual',
  'Castillo',
  'Ocampo',
  'Alvarez',
  'Fernandez',
  'Dela Cruz',
  'Lim',
  'Tan',
  'Morales',
  'Santiago',
  'Aguilar',
  'Escobar',
  'Malinao',
  'Dagohoy',
  'Pacana',
  'Sumagaysay',
  'Laurente',
  'Ampo',
];

const COUNTRIES = ['Philippines', 'Philippines', 'Philippines', 'UAE', 'Qatar', 'USA'];

const pad = (n) => String(n).padStart(3, '0');

function levelFor(xp) {
  if (xp >= 3200) return 'advanced';
  if (xp >= 1400) return 'intermediate';
  return 'beginner';
}

/** Build the deterministic demo roster. Pure: same input -> same output. */
function buildRoster(count) {
  const now = Date.now();
  const rows = [];

  for (let i = 1; i <= count; i += 1) {
    const first = FIRST[Math.floor(rngNames() * FIRST.length)];
    const last = LAST[Math.floor(rngNames() * LAST.length)];

    // Skewed right: most learners modest XP, a few power users.
    const xp = 40 + Math.floor(Math.pow(rngData(), 2.2) * 4200);
    const streak = rngData() < 0.35 ? 0 : 1 + Math.floor(rngData() * 21);
    const sessions = 2 + Math.floor(rngData() * 88);
    const daysAgo = Math.floor(Math.pow(rngData(), 1.6) * 88);
    const joined = new Date(now - daysAgo * 86400000 - Math.floor(rngData() * 86400000));
    const lastActive = new Date(now - Math.floor(rngData() * 14) * 86400000);

    rows.push({
      fullname: `${first} ${last}`,
      username: `demo${pad(i)}`,
      email: `demo${pad(i)}@${EMAIL_DOMAIN}`,
      password_hash: '!seeded-demo-no-login',
      role: 'user',
      status: 'approved',
      is_verified: 1,
      country: COUNTRIES[Math.floor(rngData() * COUNTRIES.length)],
      preferred_lang: 'English',
      learning_lang: 'Bisaya',
      bio: BIO,
      created_at: joined.toISOString(),
      // Learner metrics, applied to learner_profiles after the user row exists.
      _profile: {
        level: levelFor(xp),
        total_xp: xp,
        coins: Math.floor(xp / 7),
        streak,
        daily_xp: Math.floor(rngData() * 60),
        daily_goal: 50,
        total_sessions: sessions,
        last_active: lastActive.toISOString(),
      },
    });
  }

  return rows;
}

async function countExisting() {
  const { count, error } = await db.from('users').select('user_id', { count: 'exact', head: true });
  if (error) throw new Error(`Cannot read users table: ${error.message}`);
  return count ?? 0;
}

async function resetDemo() {
  const { data, error } = await db
    .from('users')
    .delete()
    .like('email', `demo%@${EMAIL_DOMAIN}`)
    .select('user_id');
  if (error) throw new Error(`Reset failed: ${error.message}`);
  return data?.length ?? 0;
}

async function upsertDemo(rows) {
  // Upsert users on the unique email so re-running is safe.
  const { data: saved, error } = await db
    .from('users')
    .upsert(
      rows.map(({ _profile, ...row }) => row),
      { onConflict: 'email' }
    )
    .select('user_id, email');
  if (error) throw new Error(`User upsert failed: ${error.message}`);

  const idByEmail = new Map(saved.map((r) => [r.email, r.user_id]));

  const profiles = rows.map((row) => ({
    user_id: idByEmail.get(row.email),
    ...row._profile,
  }));

  const { error: profileError } = await db
    .from('learner_profiles')
    .upsert(profiles, { onConflict: 'user_id' });
  if (profileError) throw new Error(`learner_profiles upsert failed: ${profileError.message}`);

  return profiles.length;
}

async function main() {
  console.log(`\nSultiAI demo seeding — ${new Date().toISOString()}`);
  console.log(`Target: ${SUPABASE_URL}`);
  console.log(`Demo emails: demo001@${EMAIL_DOMAIN} ... demo${pad(COUNT)}@${EMAIL_DOMAIN}\n`);

  if (RESET) {
    if (!APPLY) {
      console.log(`[preview] would DELETE every user whose email ends with @${EMAIL_DOMAIN}`);
      return;
    }
    const removed = await resetDemo();
    console.log(`Deleted ${removed} demo user(s). Real accounts untouched.`);
    return;
  }

  const before = await countExisting();
  const rows = buildRoster(COUNT);

  console.log(`Users currently in table : ${before}`);
  console.log(`Demo accounts to seed    : ${rows.length}`);
  console.log(`Expected total after seed : ${before + rows.length}\n`);

  console.log('Sample of the roster:');
  for (const row of rows.slice(0, 5)) {
    console.log(
      `  ${row.email.padEnd(28)} ${row.fullname.padEnd(22)} xp=${row._profile.total_xp
        .toString()
        .padStart(4)} streak=${row._profile.streak}`
    );
  }
  console.log('');

  if (!APPLY) {
    console.log('Preview only — nothing was written.');
    console.log('Run again with --apply to create these accounts.\n');
    return;
  }

  const written = await upsertDemo(rows);
  const after = await countExisting();

  console.log(`Seeded ${written} demo profile(s).`);
  console.log(`Users now in table: ${after}\n`);
  console.log('Disclosure line for your defense notes:');
  console.log('  "The admin console also shows 50 seeded demo accounts used to demonstrate');
  console.log(
    `${'   '}the system at scale. Evaluation data comes only from the study participants."\n`
  );
  console.log(`To undo: node scripts/seed-demo-users.mjs --reset --apply\n`);
}

main().catch((err) => {
  console.error(`\nFailed: ${err.message}\n`);
  process.exit(1);
});
