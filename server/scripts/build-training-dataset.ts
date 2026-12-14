// ============================================================================
// Build a versioned training dataset from eligible chat logs.
//
// Usage:
//   npx tsx server/scripts/build-training-dataset.ts [--limit 5000] [--since ISO_DATE] [--name "my-dataset"]
//
// Output: training_data/<dataset_id>.jsonl  + a row in `training_datasets`.
// Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in the environment.
// ============================================================================

import { buildTrainingDataset } from '../training/chatTraining';

function argValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const result = await buildTrainingDataset({
    limit: argValue('--limit') ? Number(argValue('--limit')) : undefined,
    since: argValue('--since'),
    name: argValue('--name'),
  });
  console.log('Dataset build complete:', JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('[build-training-dataset] failed:', err?.message || err);
  process.exit(1);
});
