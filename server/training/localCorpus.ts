// ============================================================================
// Local corpus loader — converts the Trained_dataset/ files into
// instruction-tuning records that are merged into every built dataset.
//
//   scenario.json              -> EN gloss -> target-language phrase pairs
//   english-ceb-bible.csv      -> English -> Cebuano sentence pairs
//   cebfilsentences.jsonl      -> Bisaya -> Filipino sentence pairs
//   Cebuano.csv / Filipino.csv -> single-language practice sentences
//   psa-languages-2020.jsonl    -> PSA 2020 Census language/dialect stats
//
// All files are optional; a missing/unreadable file contributes zero records.
// ============================================================================

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { TrainingDatasetRecord } from './chatTraining';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function corpusDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'Trained_dataset'),
    path.resolve(HERE, '..', '..', 'Trained_dataset'),
    path.resolve(HERE, '..', 'Trained_dataset'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

/** Extra corpus dirs that may hold generated datasets (e.g. the PALITO
 *  pipeline output under data_pipeline/output/). Missing dirs are skipped. */
function extraCorpusDirs(): string[] {
  const candidates = [
    path.resolve(process.cwd(), 'data_pipeline', 'output'),
    path.resolve(HERE, '..', '..', 'data_pipeline', 'output'),
    path.resolve(HERE, '..', 'data_pipeline', 'output'),
  ];
  return candidates.filter((d) => fs.existsSync(d));
}

// PALITO ships ~82k sentences; cap per dialect file so dataset builds stay
// a reasonable size. Deterministic-ish (first-N per file is stable since the
// export is already shuffled-free and deduped).
const PALITO_PER_FILE_MAX = 1500;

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

function readLines(file: string): string[] {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/);
}

function record(
  sourceFile: string,
  instruction: string,
  input: string,
  output: string,
  extra?: Partial<TrainingDatasetRecord['metadata']>
): TrainingDatasetRecord | null {
  const out = String(output || '').trim();
  if (out.length < 3) return null;
  return {
    instruction,
    input: String(input || '').trim(),
    output: out.slice(0, 2000),
    metadata: {
      log_id: `local:${sourceFile}`,
      channel: 'local_corpus',
      record_type: 'local_corpus',
      target_language: null,
      target_dialect: null,
      agent_id: null,
      created_at: new Date(0).toISOString(),
      ...extra,
    } as TrainingDatasetRecord['metadata'],
  };
}

/**
 * Load every Trained_dataset file and return instruction-tuning records.
 * Returns [] when the directory is absent or unreadable.
 */
export function loadLocalCorpusRecords(): TrainingDatasetRecord[] {
  const dir = corpusDir();
  if (!dir) return [];
  const records: TrainingDatasetRecord[] = [];
  const push = (r: TrainingDatasetRecord | null) => {
    if (r) records.push(r);
  };

  // --- scenario.json ---------------------------------------------------------
  try {
    const file = path.join(dir, 'scenario.json');
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const cats = (data?.categories || {}) as Record<string, any[]>;
      for (const [cat, scenarios] of Object.entries(cats)) {
        for (const sc of scenarios || []) {
          for (const p of sc.keyPhrases || []) {
            const phrase = String(p?.cebuano || '').trim();
            const gloss = String(p?.english || '').trim();
            if (!phrase || !gloss) continue;
            // english_communication rows are already English->English; emit
            // them as comprehension checks instead of translation pairs.
            const isEnglishCat = cat === 'english_communication';
            push(
              record(
                'scenario.json',
                isEnglishCat
                  ? 'Check that the learner English sentence is natural and polite.'
                  : `Translate the English gloss into natural ${cat.replace(/_/g, ' ')} practice language.`,
                gloss,
                phrase,
                { target_dialect: cat }
              )
            );
          }
        }
      }
    }
  } catch {
    // optional source
  }

  // --- english-ceb-bible.csv: English -> Cebuano ------------------------------
  try {
    const file = path.join(dir, 'english-ceb-bible.csv');
    if (fs.existsSync(file)) {
      for (const line of readLines(file).slice(1)) {
        if (!line.trim()) continue;
        const cols = parseCsvLine(line);
        if (cols.length < 2) continue;
        const en = cols[0].trim();
        const ceb = cols.slice(1).join(',').trim();
        if (en.split(/\s+/).length < 3 || ceb.length < 8) continue;
        push(
          record(
            'english-ceb-bible.csv',
            'Translate the English sentence into natural Cebuano/Bisaya.',
            en,
            ceb,
            { target_language: 'cebuano', target_dialect: 'bisaya' }
          )
        );
      }
    }
  } catch {
    // optional source
  }

  // --- cebfilsentences.jsonl: {"set": [cebuano, filipino]} --------------------
  try {
    const file = path.join(dir, 'cebfilsentences.jsonl');
    if (fs.existsSync(file)) {
      for (const line of readLines(file)) {
        if (!line.trim()) continue;
        try {
          const obj = JSON.parse(line);
          const set = Array.isArray(obj?.set) ? obj.set : [];
          const ceb = String(set[0] || '').trim();
          const fil = String(set[1] || '').trim();
          if (ceb.length < 10 || fil.length < 10) continue;
          push(
            record(
              'cebfilsentences.jsonl',
              'Translate the Bisaya sentence into natural Filipino/Tagalog.',
              ceb,
              fil,
              { target_language: 'filipino', target_dialect: 'tagalog' }
            )
          );
        } catch {
          // skip malformed line
        }
      }
    }
  } catch {
    // optional source
  }

  // --- Cebuano.csv / Filipino.csv: single-language practice -------------------
  const singleLang: Array<{ file: string; lang: string; instruction: string }> = [
    {
      file: 'Cebuano.csv',
      lang: 'cebuano',
      instruction: 'Produce a natural Cebuano/Bisaya sentence for daily practice.',
    },
    {
      file: 'Filipino.csv',
      lang: 'filipino',
      instruction: 'Produce a natural Filipino/Tagalog sentence for daily practice.',
    },
  ];
  for (const { file, lang, instruction } of singleLang) {
    try {
      const pathFile = path.join(dir, file);
      if (!fs.existsSync(pathFile)) continue;
      for (const line of readLines(pathFile).slice(1)) {
        if (!line.trim()) continue;
        const sentence = parseCsvLine(line)[0]?.trim() || '';
        if (sentence.length < 12 || sentence.length > 400) continue;
        push(
          record(file, instruction, `Practice a ${lang} sentence`, sentence, {
            target_language: lang,
          })
        );
      }
    } catch {
      // optional source
    }
  }

  // --- palito_*.jsonl: PALITO corpus single-language sentences --------------
  // Generated by data_pipeline/fetch_palito.py into data_pipeline/output/
  // (or dropped into Trained_dataset/). Each row: {text, dialect, ...}.
  try {
    const dirs = dir ? [dir, ...extraCorpusDirs()] : extraCorpusDirs();
    const seenFiles = new Set<string>();
    for (const base of dirs) {
      let files: string[] = [];
      try {
        files = fs
          .readdirSync(base)
          .filter(
            (f) => f.startsWith('palito_') && f.endsWith('.jsonl') && f !== 'palito_sft.jsonl'
          );
      } catch {
        continue;
      }
      for (const fname of files) {
        if (seenFiles.has(fname)) continue;
        seenFiles.add(fname);
        const file = path.join(base, fname);
        let n = 0;
        for (const line of readLines(file)) {
          if (n >= PALITO_PER_FILE_MAX) break;
          if (!line.trim()) continue;
          try {
            const obj = JSON.parse(line);
            const text = String(obj?.text || '').trim();
            const dialect = String(obj?.dialect || '').trim();
            if (text.length < 12 || text.length > 1200 || !dialect) continue;
            push(
              record(
                fname,
                `Write a natural, fluent ${dialect} sentence in the style of Philippine literature.`,
                '',
                text,
                { target_language: obj?.lang_code || null, target_dialect: dialect }
              )
            );
            n++;
          } catch {
            // skip malformed line
          }
        }
      }
    }
  } catch {
    // optional source
  }

  // --- psa-languages-2020.jsonl: PSA 2020 Census language/dialect stats -----
  try {
    const file = path.join(dir, 'psa-languages-2020.jsonl');
    if (fs.existsSync(file)) {
      for (const line of readLines(file)) {
        if (!line.trim()) continue;
        try {
          const obj = JSON.parse(line);
          const name = String(obj?.language || '').trim();
          const hh = Number(obj?.households) || 0;
          if (!name || hh <= 0) continue;
          const pct = Number(obj?.pct_of_households) || 0;
          const rank = Number(obj?.rank) || 0;
          push(
            record(
              'psa-languages-2020.jsonl',
              'Answer using PSA 2020 Census data on Philippine languages and dialects.',
              `How many Philippine households speak ${name} at home?`,
              `${name} is spoken at home by ${hh.toLocaleString('en-US')} households (${pct}% of all households), ranking #${rank} among Philippine languages and dialects, per the PSA 2020 Census.`,
              { target_language: 'english' }
            )
          );
        } catch {
          // skip malformed line
        }
      }
    }
  } catch {
    // optional source
  }

  return records;
}
