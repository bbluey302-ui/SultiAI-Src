#!/usr/bin/env node
/**
 * Import a survey respondent list into public.users.
 *
 * Input: a tab- or comma-separated file with a header row. The script finds the
 * email column and the name column by header name, so a raw Google Forms /
 * MS Forms export can be passed directly. If a consent column exists, rows that
 * did not answer "Yes"/"Agree" are skipped.
 *
 * These rows are NOT activated app accounts. Each one is labelled honestly:
 *
 *   status          pending            (visible in admin, not an activated account)
 *   is_verified     0
 *   password_hash   !imported-no-login  (no credential exists)
 *   bio             "Imported survey respondent — account not yet activated."
 *
 * No auth.users row is created, so nobody can sign in as these people until
 * they register themselves through the normal flow.
 *
 * Usage:
 *   node scripts/import-respondents.mjs data/respondents.tsv            # preview
 *   node scripts/import-respondents.mjs data/respondents.tsv --apply
 *   node scripts/import-respondents.mjs data/respondents.tsv --apply --status=approved
 *   node scripts/import-respondents.mjs data/respondents.tsv --apply --reset
 *
 * The file holds personal data. data/ is git-ignored on purpose.
 */

import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const APPLY = args.includes('--apply');
const RESET = args.includes('--reset');
const statusArg = args.find((a) => a.startsWith('--status='));
const STATUS = statusArg ? statusArg.split('=')[1] : 'pending';

if (!file) {
  console.error('Pass a respondent file (tsv or csv).');
  process.exit(1);
}
if (!['pending', 'approved', 'rejected'].includes(STATUS)) {
  console.error('--status must be pending, approved or rejected.');
  process.exit(1);
}

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BIO = 'Imported survey respondent — account not yet activated.';
const EMAIL_RE = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;

/** Cap first letter of each word, keep "De Guzman" style intact. */
function titleCase(value) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function splitRows(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const delimiter =
    (lines[0].match(/\t/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? '\t' : ',';
  return {
    delimiter,
    rows: lines.map((line) => line.split(delimiter).map((cell) => cell.trim())),
  };
}

function findColumn(header, test) {
  return header.findIndex((h) => test(h.toLowerCase()));
}

function parseRespondents(text) {
  const { rows } = splitRows(text);
  if (rows.length < 2) throw new Error('File needs a header row plus at least one respondent.');

  const header = rows[0];
  const emailCol = findColumn(header, (h) => h.includes('email'));
  const nameCol = findColumn(header, (h) => h.includes('name') && !h.includes('user'));
  const consentCol = findColumn(header, (h) => h.includes('consent') || h.includes('agree'));

  if (emailCol === -1) throw new Error('No email column found in the header.');

  const skipped = [];
  const people = [];

  for (const row of rows.slice(1)) {
    const email = (row[emailCol] ?? '').toLowerCase();
    if (!EMAIL_RE.test(email)) {
      skipped.push(`${email || '(blank)'} — invalid address`);
      continue;
    }
    if (consentCol !== -1) {
      const consent = (row[consentCol] ?? '').toLowerCase();
      if (!/^(yes|y|agree|true|1)\b/.test(consent)) {
        skipped.push(`${email} — consent not given ("${row[consentCol] ?? ''}")`);
        continue;
      }
    }
    const rawName = nameCol !== -1 ? row[nameCol] : '';
    people.push({
      email,
      fullname: rawName
        ? titleCase(rawName)
        : titleCase(email.split('@')[0].replace(/[0-9]+$/, '')),
    });
  }

  return { people, skipped, columns: { emailCol, nameCol, consentCol } };
}

async function main() {
  const { people, skipped } = parseRespondents(readFileSync(file, 'utf8'));

  console.log(`\nRespondent import — ${SUPABASE_URL}`);
  console.log(`File: ${file}`);
  console.log(`Valid respondents: ${people.length}  |  status: ${STATUS}\n`);

  if (skipped.length) {
    console.log(`Skipped ${skipped.length} row(s):`);
    for (const s of skipped) console.log(`  ${s}`);
    console.log('');
  }

  console.log('Preview:');
  for (const p of people.slice(0, 8)) console.log(`  ${p.email.padEnd(38)} ${p.fullname}`);
  console.log(`  ... and ${Math.max(0, people.length - 8)} more\n`);

  if (RESET) {
    if (!APPLY) {
      console.log(`[preview] would delete imported respondents (bio = "${BIO}")`);
      return;
    }
    const { data, error } = await db.from('users').delete().eq('bio', BIO).select('user_id');
    if (error) throw new Error(error.message);
    console.log(`Removed ${data?.length ?? 0} imported respondent row(s).`);
    return;
  }

  const emails = people.map((p) => p.email);
  const before = await db.from('users').select('user_id', { count: 'exact', head: true });

  const existing = new Set();
  for (let i = 0; i < emails.length; i += 40) {
    const chunk = emails.slice(i, i + 40);
    const { data, error } = await db.from('users').select('email').in('email', chunk);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) existing.add(r.email.toLowerCase());
  }

  const toCreate = people
    .filter((p) => !existing.has(p.email))
    .map((p) => ({
      email: p.email,
      fullname: p.fullname,
      username: p.email.split('@')[0],
      password_hash: '!imported-no-login',
      role: 'user',
      status: STATUS,
      is_verified: 0,
      is_native_speaker: 0,
      country: 'Philippines',
      preferred_lang: 'English',
      learning_lang: 'Bisaya',
      bio: BIO,
    }));

  console.log(`Users before     : ${before.count}`);
  console.log(`Already in table : ${existing.size}`);
  console.log(`Rows to insert   : ${toCreate.length}`);

  if (!APPLY) {
    console.log('\nPreview only — nothing written. Re-run with --apply.\n');
    return;
  }
  if (!toCreate.length) {
    console.log('\nNothing new to insert.\n');
    return;
  }

  const { data, error } = await db
    .from('users')
    .insert(toCreate)
    .select('user_id, email, fullname');
  if (error) throw new Error(`Insert failed: ${error.message}`);

  const after = await db.from('users').select('user_id', { count: 'exact', head: true });
  console.log(`\nInserted ${data.length} respondent row(s).`);
  console.log(`Users after      : ${after.count}\n`);
  console.log(`Remember: status="${STATUS}", no login credential, bio marks them as imported.`);
  console.log(`Undo: node scripts/import-respondents.mjs "${file}" --reset --apply\n`);
}

main().catch((err) => {
  console.error(`\nFailed: ${err.message}\n`);
  process.exit(1);
});
