// ============================================================================
// Inspect a built training dataset JSONL without opening the whole file.
//
// Usage:
//   npx tsx server/scripts/inspect-dataset.ts [path/to/file.jsonl] [--samples 3]
//   npx tsx server/scripts/inspect-dataset.ts            (latest in training_data/)
// ============================================================================

import fs from 'fs';
import path from 'path';

function argValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function latestDataset(dir: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => ({ f, m: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  return files.length ? path.join(dir, files[0].f) : null;
}

function main() {
  const explicit = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const file = explicit || latestDataset(path.join(process.cwd(), 'training_data'));
  if (!file || !fs.existsSync(file)) {
    console.error('No dataset JSONL found. Build one first:');
    console.error('  npx tsx server/scripts/build-training-dataset.ts --name "v1"');
    process.exit(1);
  }

  const samples = Math.min(Math.max(Number(argValue('--samples') || 3), 1), 20);
  const bySource = new Map<string, number>();
  const byRecordType = new Map<string, number>();
  const samplesOut: any[] = [];
  let count = 0;
  let bytes = 0;

  const stream = fs.createReadStream(file, { encoding: 'utf8' });
  let buf = '';
  stream.on('data', (chunk) => {
    buf += chunk;
    let idx: number;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      if (!line.trim()) continue;
      bytes += line.length;
      count++;
      try {
        const rec = JSON.parse(line);
        const src = rec?.metadata?.log_id || 'unknown';
        const rt = rec?.metadata?.record_type || 'chat_turn';
        bySource.set(src, (bySource.get(src) || 0) + 1);
        byRecordType.set(rt, (byRecordType.get(rt) || 0) + 1);
        if (samplesOut.length < samples && Math.random() < 0.02) {
          samplesOut.push(rec);
        }
      } catch {
        // skip malformed line
      }
    }
  });
  stream.on('end', () => {
    // deterministic-ish samples: also keep first N records
    const head: any[] = [];
    const headStream = fs.createReadStream(file, { encoding: 'utf8' });
    let hbuf = '';
    headStream.on('data', (c) => {
      hbuf += c;
      let i: number;
      while ((i = hbuf.indexOf('\n')) >= 0 && head.length < samples) {
        const line = hbuf.slice(0, i);
        hbuf = hbuf.slice(i + 1);
        if (line.trim()) head.push(JSON.parse(line));
      }
    });
    headStream.on('end', () => {
      console.log(`\nDataset: ${file}`);
      console.log(`Records: ${count}  (~${(bytes / 1024 / 1024).toFixed(1)} MB text)`);
      console.log('\nBy source file:');
      for (const [k, v] of [...bySource.entries()].sort((a, b) => b[1] - a[1])) {
        console.log(`  ${v.toString().padStart(7)}  ${k}`);
      }
      console.log('\nBy record type:');
      for (const [k, v] of [...byRecordType.entries()].sort((a, b) => b[1] - a[1])) {
        console.log(`  ${v.toString().padStart(7)}  ${k}`);
      }
      console.log(`\nSample records (first ${head.length}):`);
      for (const r of head) {
        console.log('---');
        console.log('instruction:', String(r.instruction || '').slice(0, 120));
        console.log('input     :', String(r.input || '').slice(0, 120));
        console.log('output    :', String(r.output || '').slice(0, 120));
      }
    });
  });
}

main();
