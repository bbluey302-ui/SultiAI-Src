// ============================================================================
// Chat-to-training data pipeline (server side)
// ----------------------------------------------------------------------------
// Flow: live chat turn -> PII-redacted insert into `chat_training_logs` ->
// curated export into versioned JSONL datasets recorded in `training_datasets`.
//
// Everything here is fire-and-forget safe: logging must NEVER break or slow
// down a learner's chat response, so every function swallows errors.
// ============================================================================

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { supabaseServer } from '../supabaseServer';
import { writeAuditLog } from '../supabaseServer';
import { loadLocalCorpusRecords } from './localCorpus';

// ---- PII redaction ---------------------------------------------------------

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Philippine + generic mobile/landline patterns: 09xx-xxx-xxxx, +63..., (02)8xxx-xxxx
const PHONE_RE =
  /(\+?63|0)?[\s-]?9\d{2}[\s-]?\d{3}[\s-]?\d{4}|\(\d{2}\)\s?\d{3}[\s-]?\d{4}|\b\d{3}[\s-]\d{3}[\s-]\d{4}\b/g;

/** Strip emails and phone numbers before a message is stored for training. */
export function redactPii(text: string): string {
  if (!text) return '';
  return text.replace(EMAIL_RE, '[EMAIL]').replace(PHONE_RE, '[PHONE]').slice(0, 8000); // hard cap per field
}

// ---- Opt-out ---------------------------------------------------------------

const optOutCache = new Map<string, { optedOut: boolean; checkedAt: number }>();
const OPT_OUT_CACHE_TTL_MS = 5 * 60_000;

/** True when the learner has opted out of training-data logging. */
export async function isTrainingOptedOut(userId: string | null | undefined): Promise<boolean> {
  if (!userId || !supabaseServer) return false;
  const cached = optOutCache.get(userId);
  if (cached && Date.now() - cached.checkedAt < OPT_OUT_CACHE_TTL_MS) return cached.optedOut;

  try {
    const { data, error } = await supabaseServer
      .from('user_training_preferences')
      .select('opted_out')
      .eq('user_id', userId)
      .maybeSingle();
    const optedOut = !error && Boolean(data?.opted_out);
    optOutCache.set(userId, { optedOut, checkedAt: Date.now() });
    return optedOut;
  } catch {
    return false; // fail open: a missing prefs table must not break logging UX
  }
}

// ---- Logging ----------------------------------------------------------------

export interface ChatTrainingTurn {
  userId?: string | null;
  email?: string | null;
  sessionId?: string | null;
  channel?: 'chat' | 'voice' | 'scenario' | 'translation' | 'community' | 'feedback';
  /** Defaults to 'chat_turn'; community posts and corrections use their own. */
  recordType?: 'chat_turn' | 'community_phrase' | 'feedback_correction';
  userMessage: string;
  assistantResponse?: string | null;
  targetLanguage?: string | null;
  targetDialect?: string | null;
  agentId?: string | null;
  feedback?: string | null;
  metadata?: Record<string, unknown>;
}

const MIN_MESSAGE_LEN = 2;
const MIN_RESPONSE_LEN = 10;

// Older deployments of chat_training_logs predate the record_type column.
// Detect support once and fall back to storing the type inside metadata so
// logging keeps working on both schemas.
let recordTypeColumn: boolean | null = null;
export async function chatLogsSupportRecordType(): Promise<boolean> {
  if (recordTypeColumn !== null) return recordTypeColumn;
  if (!supabaseServer) return false;
  try {
    const { error } = await supabaseServer
      .from('chat_training_logs')
      .select('record_type')
      .limit(0);
    recordTypeColumn = !error;
  } catch {
    recordTypeColumn = false;
  }
  return recordTypeColumn;
}

/**
 * Record one completed interaction for the training pipeline.
 * Fire-and-forget: call with `void logChatTrainingTurn(...)`.
 */
export async function logChatTrainingTurn(turn: ChatTrainingTurn): Promise<void> {
  try {
    if (!supabaseServer) return;
    const userMessage = redactPii(turn.userMessage || '');
    const assistantResponse = redactPii(turn.assistantResponse || '');
    const recordType = turn.recordType || 'chat_turn';
    // Chat turns need a real coach reply; community/feedback rows carry their
    // payload in user_message (+ assistant_response for corrections).
    const needsResponse = recordType === 'chat_turn' || recordType === 'feedback_correction';
    if (
      userMessage.trim().length < MIN_MESSAGE_LEN ||
      (needsResponse && assistantResponse.trim().length < MIN_RESPONSE_LEN)
    ) {
      return; // skip empty/degenerate turns
    }
    if (await isTrainingOptedOut(turn.userId)) return;

    const hasRecordType = await chatLogsSupportRecordType();
    const { error } = await supabaseServer.from('chat_training_logs').insert([
      {
        user_id: turn.userId || null,
        session_id: turn.sessionId || null,
        channel: turn.channel || 'chat',
        ...(hasRecordType ? { record_type: recordType } : {}),
        user_message: userMessage,
        assistant_response: assistantResponse || null,
        target_language: turn.targetLanguage || null,
        target_dialect: turn.targetDialect || null,
        agent_id: turn.agentId || null,
        user_feedback: turn.feedback ? redactPii(turn.feedback) : null,
        is_training_eligible: true,
        metadata: {
          ...(turn.metadata || {}),
          ...(hasRecordType ? {} : { record_type: recordType }),
        },
      },
    ]);
    if (error) {
      console.warn('[TrainingPipeline] interaction log insert failed:', error.message);
    }
  } catch (err: any) {
    console.warn('[TrainingPipeline] interaction log exception:', err?.message);
  }
}

/**
 * Log a community phrase contribution (post or comment) as a training pair:
 * the English text is the input, the Bisaya/Filipino text is the output.
 */
export async function logCommunityContribution(input: {
  userId?: string | null;
  email?: string | null;
  postId?: string | null;
  kind?: 'post' | 'comment';
  title?: string | null;
  contentBisaya?: string | null;
  contentEnglish?: string | null;
  body?: string | null;
  dialectNote?: string | null;
  category?: string | null;
}): Promise<void> {
  const bisaya = input.contentBisaya || input.body || '';
  const english = input.contentEnglish || input.title || '';
  if (!bisaya.trim() || !english.trim()) return;

  await logChatTrainingTurn({
    userId: input.userId,
    email: input.email,
    channel: 'community',
    recordType: 'community_phrase',
    // English side becomes the "input"; the native phrase becomes metadata so
    // the dataset builder can emit input=English -> output=Bisaya pairs.
    userMessage: english,
    assistantResponse: null,
    targetDialect: input.dialectNote || null,
    metadata: {
      postId: input.postId || null,
      kind: input.kind || 'post',
      category: input.category || null,
      nativeText: bisaya,
      dialectNote: input.dialectNote || null,
    },
  });
}

/**
 * Log an explicit learner correction/feedback pair for the training set.
 */
export async function logFeedbackCorrection(input: {
  userId?: string | null;
  email?: string | null;
  originalText: string;
  correction: string;
  note?: string | null;
  context?: string | null;
}): Promise<void> {
  if (!input.originalText?.trim() || !input.correction?.trim()) return;
  await logChatTrainingTurn({
    userId: input.userId,
    email: input.email,
    channel: 'feedback',
    recordType: 'feedback_correction',
    userMessage: input.originalText,
    assistantResponse: input.correction,
    feedback: input.note || null,
    metadata: { context: input.context || null },
  });
}

// ---- Dataset builder --------------------------------------------------------

export interface TrainingDatasetRecord {
  instruction: string;
  input: string;
  output: string;
  metadata: {
    log_id: string;
    channel: string;
    record_type?: string;
    target_language: string | null;
    target_dialect: string | null;
    agent_id: string | null;
    created_at: string;
  };
}

export interface BuildDatasetOptions {
  /** Max eligible logs to include (default 5000, newest first excluded — oldest→newest kept). */
  limit?: number;
  /** Optional ISO lower bound on created_at. */
  since?: string;
  /** Optional output directory (default ./training_data). */
  outputDir?: string;
  /** Optional human-readable dataset name. */
  name?: string;
}

export interface BuildDatasetResult {
  datasetId: string;
  recordCount: number;
  filePath: string;
  sourceRange: { from: string | null; to: string | null };
}

const DEFAULT_OUTPUT_DIR = path.join(process.cwd(), 'training_data');

function datasetId(): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `ds_${stamp}_${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Build a versioned JSONL fine-tuning dataset from eligible chat logs and
 * record the build in `training_datasets`. Status transitions
 * (building -> built/failed) are persisted so the admin panel / panel demo
 * can show live progress.
 */
export async function buildTrainingDataset(
  options: BuildDatasetOptions = {}
): Promise<BuildDatasetResult> {
  const limit = Math.min(Math.max(options.limit ?? 5000, 1), 50000);
  const outputDir = options.outputDir || DEFAULT_OUTPUT_DIR;
  const id = datasetId();
  const startedAt = new Date().toISOString();

  if (!supabaseServer) throw new Error('Supabase is not configured on the server');
  const db = supabaseServer;

  // 1. Mark the build as in-progress so status is visible immediately.
  const { data: buildRow, error: insertError } = await db
    .from('training_datasets')
    .insert([
      {
        dataset_id: id,
        name: options.name || `chat-training-${id}`,
        status: 'building',
        source_range: { since: options.since || null, limit },
        metadata: { startedAt },
      },
    ])
    .select('id')
    .single();
  if (insertError) throw new Error(`Failed to register dataset build: ${insertError.message}`);

  const fail = async (message: string): Promise<never> => {
    await db
      .from('training_datasets')
      .update({ status: 'failed', error: message, built_at: new Date().toISOString() })
      .eq('id', buildRow.id);
    throw new Error(message);
  };

  try {
    // 2. Query eligible logs (oldest -> newest so JSONL reads chronologically).
    // record_type may not exist on older deployments — fall back to reading
    // it from metadata.record_type (where the logger stashes it).
    const hasRecordType = await chatLogsSupportRecordType();
    const columns = hasRecordType
      ? 'id, record_type, channel, user_message, assistant_response, target_language, target_dialect, agent_id, metadata, created_at'
      : 'id, channel, user_message, assistant_response, target_language, target_dialect, agent_id, metadata, created_at';
    let query = db
      .from('chat_training_logs')
      .select(columns)
      .eq('is_training_eligible', true)
      .order('created_at', { ascending: true })
      .limit(limit);
    if (options.since) query = query.gte('created_at', options.since);

    const { data: logs, error: queryError } = await query;
    if (queryError) await fail(`Dataset query failed: ${queryError.message}`);

    const rows = (logs || []) as any[];
    const records: TrainingDatasetRecord[] = rows
      .map((row: any) => {
        const meta = row.metadata || {};
        const recordType: string = row.record_type || meta.record_type || 'chat_turn';
        // Community phrases store the native (Bisaya/Filipino) text in metadata
        // and the English gloss in user_message — emit them as translation pairs.
        if (recordType === 'community_phrase') {
          return {
            instruction:
              'Translate the English phrase into natural, everyday ' +
              (row.target_dialect || 'Bisaya') +
              ' as used in the Philippines.',
            input: row.user_message,
            output: String(meta.nativeText || ''),
            metadata: {
              log_id: row.id,
              channel: row.channel,
              record_type: recordType,
              target_language: row.target_language,
              target_dialect: row.target_dialect,
              agent_id: row.agent_id,
              created_at: row.created_at,
            },
          };
        }
        return {
          instruction:
            "You are a SultiAI language coach. Respond in the learner's target " +
            'language/dialect with a natural, helpful reply plus English support.',
          input: row.user_message,
          output: row.assistant_response || '',
          metadata: {
            log_id: row.id,
            channel: row.channel,
            record_type: recordType,
            target_language: row.target_language,
            target_dialect: row.target_dialect,
            agent_id: row.agent_id,
            created_at: row.created_at,
          },
        };
      })
      .filter((r) => r.output.trim().length > 0);

    // Merge the local Trained_dataset/ corpus (scenario phrases, sentence
    // pairs, CSVs) so every build includes the curated/base data, not just
    // live chat logs.
    const localRecords = loadLocalCorpusRecords();
    if (localRecords.length) {
      // Push in a loop — spreading ~170k records into push() overflows the stack.
      for (const r of localRecords) records.push(r);
      console.log(`[TrainingPipeline] merged ${localRecords.length} local corpus records`);
    }

    // 3. Write the versioned JSONL artifact.
    fs.mkdirSync(outputDir, { recursive: true });
    const filePath = path.join(outputDir, `${id}.jsonl`);
    const jsonl = records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : '');
    fs.writeFileSync(filePath, jsonl, 'utf8');

    const sourceRange = {
      from: rows.length ? rows[0].created_at : null,
      to: rows.length ? rows[rows.length - 1].created_at : null,
    };

    // 4. Record the completed build.
    await db
      .from('training_datasets')
      .update({
        status: 'built',
        record_count: records.length,
        file_path: filePath,
        source_range: sourceRange,
        built_at: new Date().toISOString(),
        metadata: { startedAt, finishedAt: new Date().toISOString() },
      })
      .eq('id', buildRow.id);

    void writeAuditLog({
      eventType: 'TRAINING_DATASET_BUILT',
      category: 'SYSTEM_CONFIG',
      actor: 'system',
      description: `Training dataset ${id} built with ${records.length} records -> ${filePath}`,
      severity: 'INFO',
      metadata: { datasetId: id, recordCount: records.length, filePath },
    });

    console.log(`[TrainingPipeline] dataset ${id}: ${records.length} records -> ${filePath}`);

    return { datasetId: id, recordCount: records.length, filePath, sourceRange };
  } catch (err: any) {
    return fail(err?.message || 'Unknown dataset build error');
  }
}

/** List recent dataset builds (for admin/verification endpoints). */
export async function listTrainingDatasets(limit = 20): Promise<any[]> {
  if (!supabaseServer) return [];
  const { data, error } = await supabaseServer
    .from('training_datasets')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.warn('[TrainingPipeline] dataset list failed:', error.message);
    return [];
  }
  return data || [];
}

/** Corpus statistics for the admin panel / architecture documentation. */
export async function getTrainingCorpusStats(): Promise<{
  totalLogs: number;
  eligibleLogs: number;
  byRecordType: Record<string, number>;
  optedOutUsers: number;
}> {
  const empty = {
    totalLogs: 0,
    eligibleLogs: 0,
    byRecordType: {} as Record<string, number>,
    optedOutUsers: 0,
  };
  if (!supabaseServer) return empty;
  try {
    const hasRecordType = await chatLogsSupportRecordType();
    const { data, error } = await supabaseServer
      .from('chat_training_logs')
      .select(
        hasRecordType ? 'record_type, is_training_eligible' : 'is_training_eligible, metadata'
      );
    if (error) {
      console.warn('[TrainingPipeline] corpus stats failed:', error.message);
      return empty;
    }
    const stats = { ...empty, totalLogs: data?.length || 0 };
    const byRecordType: Record<string, number> = {};
    for (const row of (data || []) as any[]) {
      if (row.is_training_eligible) stats.eligibleLogs += 1;
      const meta = row.metadata || {};
      const key = row.record_type || meta.record_type || 'chat_turn';
      byRecordType[key] = (byRecordType[key] || 0) + 1;
    }
    stats.byRecordType = byRecordType;
    const { count } = await supabaseServer
      .from('user_training_preferences')
      .select('user_id', { count: 'exact', head: true })
      .eq('opted_out', true);
    stats.optedOutUsers = count || 0;
    return stats;
  } catch {
    return empty;
  }
}
