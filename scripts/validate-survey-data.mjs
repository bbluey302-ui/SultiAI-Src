// Validates survey CSV structure, provenance mode, and basic statistics.
// Independent of the mock generator: uses its own item list and hand-computed self-test.

import fs from 'fs';
import assert from 'node:assert/strict';

const ITEMS = [
  'FC1','FC2','FC3','FCR1','FCR2','FCR3','FA1','FA2','FA3',
  'PE1','PE2','PE3','EE1','EE2','EE3','FAC1','FAC2','FAC3',
  'SI1','SI2','SI3','SI4','BI1','BI2','BI3',
];

const OPEN = ['q1_most_useful','q2_problems','q3_understanding','q4_improve','q5_use_again'];

const CONSTRUCTS = [
  ['FC', ['FC1','FC2','FC3']],
  ['FCR', ['FCR1','FCR2','FCR3']],
  ['FA', ['FA1','FA2','FA3']],
  ['PE', ['PE1','PE2','PE3']],
  ['EE', ['EE1','EE2','EE3']],
  ['FAC', ['FAC1','FAC2','FAC3']],
  ['SI', ['SI1','SI2','SI3','SI4']],
  ['BI', ['BI1','BI2','BI3']],
];

const EXPECTED_HEADER = [
  'dataset_type','code','sex','age','consent','main_language','occupation_status',
  ...ITEMS,
  ...OPEN,
];

const ALLOWED_RATINGS = new Set(['1','2','3','4','5','NA']);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v !== ''));
}

function numericValues(rows, items) {
  return rows.flatMap((row) => items
    .map((item) => row[item])
    .filter((v) => v !== 'NA')
    .map(Number));
}

function itemStats(rows, item) {
  const counts = { 5:0, 4:0, 3:0, 2:0, 1:0, NA:0 };
  rows.forEach((row) => { counts[row[item]] += 1; });
  const values = numericValues(rows, [item]);
  const mean = values.length
    ? values.reduce((sum, v) => sum + v, 0) / values.length
    : Number.NaN;
  return { counts, mean };
}

function constructMean(rows, items) {
  const values = numericValues(rows, items);
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

// Hand-computed fixture, independent of the generator's model.
function selfTest() {
  const fixture = [
    { FC1:'5', FC2:'4', FC3:'3' },
    { FC1:'4', FC2:'NA', FC3:'2' },
    { FC1:'3', FC2:'3', FC3:'NA' },
    { FC1:'NA', FC2:'5', FC3:'4' },
    { FC1:'2', FC2:'4', FC3:'5' },
  ];

  assert.equal(itemStats(fixture, 'FC1').counts[5], 1);
  assert.equal(itemStats(fixture, 'FC1').counts.NA, 1);
  assert.equal(itemStats(fixture, 'FC1').mean.toFixed(2), '3.50');
  assert.equal(itemStats(fixture, 'FC2').mean.toFixed(2), '4.00');
  assert.equal(itemStats(fixture, 'FC3').mean.toFixed(2), '3.50');
  assert.equal(constructMean(fixture, ['FC1','FC2','FC3']).toFixed(2), '3.67');
  console.log('[self-test] PASS — hand-computed FC1=3.50, FC2=4.00, FC3=3.50, FC=3.67');
}

function fail(message) {
  throw new Error(message);
}

function run() {
  selfTest();

  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith('--'));
  const modeArg = args.find((arg) => arg.startsWith('--mode='));
  const expectedArg = args.find((arg) => arg.startsWith('--expected='));
  const mode = modeArg ? modeArg.slice('--mode='.length) : null;
  const expectedCount = expectedArg ? Number(expectedArg.slice('--expected='.length)) : 100;

  if (!file || !['mock', 'actual'].includes(mode) || !Number.isInteger(expectedCount)) {
    fail('Usage: node scripts/validate-survey-data.mjs <csv> --mode=mock|actual [--expected=100]');
  }
  if (!fs.existsSync(file)) fail(`File not found: ${file}`);

  const table = parseCsv(fs.readFileSync(file, 'utf8'));
  if (table.length === 0) fail('CSV is empty.');

  const header = table[0];
  if (header.join('|') !== EXPECTED_HEADER.join('|')) {
    const missing = EXPECTED_HEADER.filter((col) => !header.includes(col));
    const extra = header.filter((col) => !EXPECTED_HEADER.includes(col));
    fail(`Header mismatch. Missing: ${missing.join(', ') || 'none'}. Extra: ${extra.join(', ') || 'none'}.`);
  }

  const rows = table.slice(1).map((cells) =>
    Object.fromEntries(header.map((col, idx) => [col, cells[idx] ?? ''])));

  if (rows.length !== expectedCount) {
    fail(`Expected ${expectedCount} rows, found ${rows.length}.`);
  }

  const codes = rows.map((row) => row.code);
  if (new Set(codes).size !== codes.length) fail('Duplicate respondent codes found.');

  const badRatings = [];
  rows.forEach((row) => {
    ITEMS.forEach((item) => {
      if (!ALLOWED_RATINGS.has(row[item])) {
        badRatings.push(`${row.code}.${item}=${row[item] || '(blank)'}`);
      }
    });
  });
  if (badRatings.length) fail(`Invalid ratings: ${badRatings.slice(0, 8).join(', ')}${badRatings.length > 8 ? ' ...' : ''}`);

  const openBlanks = rows.filter((row) => OPEN.some((col) => !row[col].trim()));
  if (openBlanks.length) fail(`Blank open answers: ${openBlanks.slice(0, 8).map((r) => r.code).join(', ')}`);

  const mockRows = rows.filter((row) => row.dataset_type === 'MOCK');
  if (mode === 'mock' && mockRows.length !== rows.length) {
    fail(`--mode=mock requires every row to be dataset_type=MOCK; found ${mockRows.length}/${rows.length}.`);
  }
  if (mode === 'actual') {
    const nonActual = rows.filter((row) => row.dataset_type !== 'ACTUAL');
    if (mockRows.length) {
      fail(`REJECTED: ${mockRows.length} MOCK record(s) found in --mode=actual. Mock data cannot enter actual analysis.`);
    }
    if (nonActual.length) {
      fail(`REJECTED: ${nonActual.length} row(s) are not labelled dataset_type=ACTUAL.`);
    }
  }

  const totalNa = ITEMS.reduce((sum, item) => sum + itemStats(rows, item).counts.NA, 0);
  const means = CONSTRUCTS.map(([key, items]) => `${key}=${constructMean(rows, items).toFixed(2)}`).join(' ');

  console.log(`[validate] PASS — mode=${mode} rows=${rows.length} items=${ITEMS.length} totalNA=${totalNa}`);
  console.log(`[validate] construct means (NA excluded): ${means}`);
}

try {
  run();
} catch (error) {
  console.error(`[validate] FAIL — ${error.message}`);
  process.exitCode = 1;
}
