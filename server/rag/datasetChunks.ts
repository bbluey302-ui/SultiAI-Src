/**
 * Loads the local Trained_dataset/ files into RAG chunks.
 *
 * Sources (all optional — missing files are skipped silently):
 *   - scenario.json               curated scenario key phrases (highest weight)
 *   - english-ceb-bible.csv       English <-> Cebuano parallel sentences
 *   - cebfilsentences.jsonl       Bisaya/Filipino sentence pairs
 *   - Cebuano.csv                 single-column Cebuano sentences
 *   - Filipino.csv                Filipino sentences (sentiment-labeled)
 *
 * Large files are deterministically sampled so the in-memory index stays
 * responsive; curated scenario.json is always fully included.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RagChunk, RagSourceKind } from './index';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function datasetDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'Trained_dataset'),
    path.resolve(HERE, '..', '..', 'Trained_dataset'),
    path.resolve(HERE, '..', 'Trained_dataset'),
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) return dir;
  }
  return null;
}

/** Extra corpus dirs that may hold generated datasets (e.g. the PALITO
 *  pipeline output). Missing dirs are skipped silently. */
function extraCorpusDirs(): string[] {
  const candidates = [
    path.resolve(process.cwd(), 'data_pipeline', 'output'),
    path.resolve(HERE, '..', '..', 'data_pipeline', 'output'),
    path.resolve(HERE, '..', 'data_pipeline', 'output'),
  ];
  return candidates.filter((d) => existsSync(d));
}

/** Deterministic sample so rebuilds are stable. */
function sample<T>(arr: T[], max: number, seed = 7): T[] {
  if (arr.length <= max) return arr;
  const out = arr.slice();
  let s = seed;
  const rand = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, max);
}

/** Minimal CSV field parser (handles quoted fields with commas/quotes). */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    rows.push(parseCsvLine(line));
  }
  return rows;
}

function chunkify(
  id: string,
  title: string,
  parts: string[],
  language: string,
  weight: number
): RagChunk | null {
  const text = parts
    .map((p) =>
      String(p || '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join(' | ');
  if (text.length < 20) return null;
  const hay = `${title} ${text}`.toLowerCase();
  const keywords = [
    ...new Set(
      hay
        .replace(/[^\p{L}\p{N}\s'/-]+/gu, ' ')
        .split(' ')
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
    ),
  ].slice(0, 48);
  return {
    id,
    source: 'dataset' as RagSourceKind,
    title,
    language,
    text: text.length > 700 ? text.slice(0, 699) + '…' : text,
    keywords,
    weight,
  };
}

// All rows are loaded — no sampling. The postings index + df cap in
// index.ts keeps query-time scoring fast regardless of corpus size.
const BIBLE_MAX = Infinity;
const JSONL_MAX = Infinity;
const CEBUANO_CSV_MAX = Infinity;
const FILIPINO_CSV_MAX = Infinity;
// PALITO ships ~82k sentences; cap per dialect file so the in-memory index
// stays responsive. Deterministic sample keeps rebuilds stable.
const PALITO_PER_FILE_MAX = 1500;

export function buildDatasetChunks(): RagChunk[] {
  const dir = datasetDir();
  if (!dir) return [];
  const chunks: RagChunk[] = [];

  // --- scenario.json: curated scenario phrases -----------------------------
  try {
    const file = path.join(dir, 'scenario.json');
    if (existsSync(file)) {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      const cats = (data?.categories || {}) as Record<string, any[]>;
      for (const [cat, scenarios] of Object.entries(cats)) {
        for (const sc of scenarios || []) {
          for (const [i, p] of (sc.keyPhrases || []).entries()) {
            const c = chunkify(
              `dataset:scenario:${sc.id}:${i}`,
              `Scenario: ${sc.title} (${cat})`,
              [`Cebuano: ${p.cebuano || ''}`, `English: ${p.english || ''}`],
              'cebuano',
              1.2
            );
            if (c) chunks.push(c);
          }
        }
      }
    }
  } catch {
    // optional source
  }

  // --- english-ceb-bible.csv: EN <-> CEB parallel pairs ---------------------
  try {
    const file = path.join(dir, 'english-ceb-bible.csv');
    if (existsSync(file)) {
      const rows = parseCsvRows(readFileSync(file, 'utf8'));
      const pairs: [string, string][] = [];
      for (const cols of rows.slice(1)) {
        if (cols.length < 2) continue;
        const en = cols[0].trim();
        const ceb = cols.slice(1).join(',').trim();
        const enW = en.split(/\s+/).filter(Boolean).length;
        if (enW < 3 || enW > 30 || ceb.length < 8) continue;
        pairs.push([en, ceb]);
      }
      sample(pairs, BIBLE_MAX).forEach(([en, ceb], i) => {
        const c = chunkify(
          `dataset:bible:${i}`,
          'English-Cebuano sentence pair',
          [`English: ${en}`, `Cebuano: ${ceb}`],
          'cebuano',
          0.65
        );
        if (c) chunks.push(c);
      });
    }
  } catch {
    // optional source
  }

  // --- cebfilsentences.jsonl: {"set": [a, b]} sentence pairs ---------------
  try {
    const file = path.join(dir, 'cebfilsentences.jsonl');
    if (existsSync(file)) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
      const pairs: [string, string][] = [];
      for (const line of lines) {
        try {
          const obj = JSON.parse(line);
          const set = Array.isArray(obj?.set) ? obj.set : [];
          const a = String(set[0] || '').trim();
          const b = String(set[1] || '').trim();
          if (a.length >= 10 && b.length >= 10) pairs.push([a, b]);
        } catch {
          // skip malformed line
        }
      }
      sample(pairs, JSONL_MAX).forEach(([a, b], i) => {
        const c = chunkify(
          `dataset:jsonl:${i}`,
          'Bisaya-Filipino sentence pair',
          [`Bisaya: ${a}`, `Filipino: ${b}`],
          'cebuano',
          0.7
        );
        if (c) chunks.push(c);
      });
    }
  } catch {
    // optional source
  }

  // --- Cebuano.csv: single-column Cebuano sentences --------------------------
  try {
    const file = path.join(dir, 'Cebuano.csv');
    if (existsSync(file)) {
      const rows = parseCsvRows(readFileSync(file, 'utf8'));
      const sentences = rows
        .slice(1)
        .map((cols) => cols.join(',').trim())
        .filter((s) => s.length >= 12 && s.length <= 400);
      sample(sentences, CEBUANO_CSV_MAX).forEach((s, i) => {
        const c = chunkify(
          `dataset:cebuano:${i}`,
          'Cebuano sentence',
          [`Cebuano: ${s}`],
          'cebuano',
          0.8
        );
        if (c) chunks.push(c);
      });
    }
  } catch {
    // optional source
  }

  // --- Filipino.csv: sentence,label ------------------------------------------
  try {
    const file = path.join(dir, 'Filipino.csv');
    if (existsSync(file)) {
      const rows = parseCsvRows(readFileSync(file, 'utf8'));
      const sentences = rows
        .slice(1)
        .map((cols) => String(cols[0] || '').trim())
        .filter((s) => s.length >= 12 && s.length <= 400);
      sample(sentences, FILIPINO_CSV_MAX).forEach((s, i) => {
        const c = chunkify(
          `dataset:filipino:${i}`,
          'Filipino sentence',
          [`Filipino: ${s}`],
          'filipino',
          0.8
        );
        if (c) chunks.push(c);
      });
    }
  } catch {
    // optional source
  }

  // --- palito_*.jsonl: PALITO corpus single-language sentences --------------
  // Lives in data_pipeline/output/ (generated, gitignored) or Trained_dataset/.
  try {
    const dirs = [dir, ...extraCorpusDirs()];
    const seenFiles = new Set<string>();
    for (const base of dirs) {
      let files: string[] = [];
      try {
        files = readdirSync(base).filter(
          (f) => f.startsWith('palito_') && f.endsWith('.jsonl') && f !== 'palito_sft.jsonl'
        );
      } catch {
        continue;
      }
      for (const fname of files) {
        if (seenFiles.has(fname)) continue;
        seenFiles.add(fname);
        const file = path.join(base, fname);
        const rows: { text: string; dialect: string; domain: string; lang: string }[] = [];
        for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
          if (!line.trim()) continue;
          try {
            const obj = JSON.parse(line);
            const text = String(obj?.text || '').trim();
            if (text.length < 12 || text.length > 1200) continue;
            rows.push({
              text,
              dialect: String(obj?.dialect || 'Philippine dialect'),
              domain: String(obj?.domain || ''),
              lang: String(obj?.lang_code || ''),
            });
          } catch {
            // skip malformed line
          }
        }
        sample(rows, PALITO_PER_FILE_MAX).forEach((r, i) => {
          const c = chunkify(
            `dataset:palito:${fname}:${i}`,
            `PALITO ${r.dialect} sentence${r.domain ? ` (${r.domain})` : ''}`,
            [`${r.dialect}: ${r.text}`],
            r.lang || 'philippine',
            0.6
          );
          if (c) chunks.push(c);
        });
      }
    }
  } catch {
    // optional source
  }

  // --- psa-languages-2020.jsonl: PSA 2020 Census language/dialect stats -----
  try {
    const file = path.join(dir, 'psa-languages-2020.jsonl');
    if (existsSync(file)) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
      lines.forEach((line, i) => {
        try {
          const obj = JSON.parse(line);
          const name = String(obj?.language || '').trim();
          const hh = Number(obj?.households) || 0;
          if (!name || hh <= 0) return;
          const pct = Number(obj?.pct_of_households) || 0;
          const rank = Number(obj?.rank) || i + 1;
          const c = chunkify(
            `dataset:psa:${i}`,
            `PSA 2020 language/dialect: ${name}`,
            [
              `Language/dialect: ${name}`,
              `Households speaking it at home (PSA 2020 Census): ${hh.toLocaleString('en-US')} (${pct}%)`,
              `Rank among Philippine languages/dialects: #${rank}`,
            ],
            'english',
            0.9
          );
          if (c) chunks.push(c);
        } catch {
          // skip malformed line
        }
      });
    }
  } catch {
    // optional source
  }

  return chunks;
}
