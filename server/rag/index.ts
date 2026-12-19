/**
 * Lightweight RAG (Retrieval-Augmented Generation) for SultiAI.
 *
 * - Builds an in-memory knowledge index from local curriculum/scenario data
 *   (and, when available, approved community/training records from Supabase).
 * - Retrieves top-k chunks with hybrid scoring: lexical overlap + phrase match
 *   + source weighting. No external vector DB required (works offline).
 * - The chat endpoint injects retrieved chunks into the coach prompt so
 *   answers are grounded in SultiAI's own lesson/cultural content.
 */

import { INITIAL_MODULES } from '../../src/data/curriculumData';
import { COURSES } from '../../src/data/coursesData';
import { CHAT_SCENARIOS } from '../../src/data/chatScenariosData';
import { ALL_LANGUAGE_PATHS } from '../../src/data/languageJourneyData';
import { supabaseServer } from '../supabaseServer';
import { buildDatasetChunks } from './datasetChunks';
import { chatLogsSupportRecordType } from '../training/chatTraining';

export type RagSourceKind =
  'curriculum' | 'course' | 'scenario' | 'journey' | 'community' | 'training' | 'dataset';

export interface RagChunk {
  id: string;
  source: RagSourceKind;
  title: string;
  language?: string;
  text: string;
  keywords: string[];
  weight: number;
}

export interface RagHit {
  id: string;
  source: RagSourceKind;
  title: string;
  language?: string;
  text: string;
  score: number;
}

const STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'to',
  'of',
  'in',
  'on',
  'for',
  'with',
  'is',
  'are',
  'was',
  'were',
  'be',
  'it',
  'this',
  'that',
  'you',
  'your',
  'me',
  'my',
  'we',
  'our',
  'how',
  'what',
  'when',
  'where',
  'why',
  'sa',
  'ang',
  'nga',
  'ug',
  'ka',
  'ko',
  'mo',
  'si',
  'ni',
  'nang',
  'mga',
  'og',
  'na',
  'pa',
  'lang',
  'po',
  'opo',
  'ng',
  'ay',
  'ako',
  'ikaw',
  'siya',
  'kami',
  'kayo',
  'sila',
  'ba',
  'din',
  'rin',
  'yung',
]);

function normalize(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'/-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalize(text)
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function chunkText(parts: string[], maxLen = 700): string {
  const joined = parts
    .map((p) =>
      String(p || '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join(' | ');
  return joined.length > maxLen ? joined.slice(0, maxLen - 1) + '...' : joined;
}

function makeChunk(
  id: string,
  source: RagSourceKind,
  title: string,
  text: string,
  language?: string,
  weight = 1
): RagChunk | null {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length < 20) return null;
  const keywords = uniq(tokenize(`${title} ${clean}`)).slice(0, 80);
  return { id, source, title, language, text: clean, keywords, weight };
}

function buildStaticChunks(): RagChunk[] {
  const chunks: RagChunk[] = [];

  for (const mod of INITIAL_MODULES as any[]) {
    for (const lesson of mod.lessons || []) {
      const acts = (lesson.activities || []).slice(0, 8).map((a: any) => {
        const opts = Array.isArray(a.options) ? ` options: ${a.options.join(', ')}` : '';
        const ans = a.correctAnswer !== undefined ? ` answer: ${String(a.correctAnswer)}` : '';
        return `${a.prompt || ''}${a.promptBisaya ? ` (${a.promptBisaya})` : ''}${a.explanation ? ` - ${a.explanation}` : ''}${a.culturalNote ? ` Cultural note: ${a.culturalNote}` : ''}${opts}${ans}`;
      });
      const c = makeChunk(
        `curriculum:${lesson.id}`,
        'curriculum',
        `${mod.title} / ${lesson.title}`,
        chunkText([
          `Module: ${mod.title} (${mod.titleBisaya || ''}).`,
          `Lesson: ${lesson.title} (${lesson.titleBisaya || ''}).`,
          lesson.description || '',
          ...acts,
        ]),
        'cebuano',
        1.15
      );
      if (c) chunks.push(c);
    }
  }

  for (const course of COURSES as any[]) {
    const steps = (course.roadmapSteps || [])
      .slice(0, 12)
      .map((s: any) => `${s.stepNumber}. ${s.title}: ${s.description || ''}`);
    const c = makeChunk(
      `course:${course.id}`,
      'course',
      course.title,
      chunkText([
        `Course: ${course.title} (${course.titleBisaya || ''}).`,
        course.description || '',
        `Level: ${course.level}.`,
        ...steps,
      ]),
      course.languageCategory,
      1.0
    );
    if (c) chunks.push(c);
  }

  for (const scenario of CHAT_SCENARIOS as any[]) {
    const phrases = (scenario.usefulPhrases || [])
      .slice(0, 6)
      .map((p: any) => `${p.phrase} = ${p.translation}`);
    const c = makeChunk(
      `scenario:${scenario.id}`,
      'scenario',
      scenario.title,
      chunkText([
        `Scenario: ${scenario.title} (${scenario.categoryLabel || scenario.category}).`,
        scenario.description || '',
        `Goal: ${scenario.suggestedGoal || ''}.`,
        phrases.length ? `Useful phrases: ${phrases.join('; ')}` : '',
      ]),
      (scenario.supportedLanguages || [])[0] || 'cebuano',
      1.05
    );
    if (c) chunks.push(c);
  }

  for (const language of Object.keys(ALL_LANGUAGE_PATHS) as Array<
    keyof typeof ALL_LANGUAGE_PATHS
  >) {
    const p = (ALL_LANGUAGE_PATHS as any)[language];
    for (const level of p.levels || []) {
      for (const ch of (level.challenges || []).slice(0, 20)) {
        const phrases = (ch.targetPhrases || [])
          .slice(0, 6)
          .map((x: any) => `${x.native} = ${x.english}${x.phonetics ? ` (${x.phonetics})` : ''}`);
        const c = makeChunk(
          `journey:${String(language)}:${ch.id}`,
          'journey',
          `${p.name} / ${ch.title}`,
          chunkText([
            `Language path: ${p.name} / ${level.title}.`,
            `Challenge: ${ch.title}.`,
            ch.description || '',
            phrases.length ? `Target phrases: ${phrases.join('; ')}` : '',
          ]),
          String(language),
          0.95
        );
        if (c) chunks.push(c);
      }
    }
  }

  return chunks;
}

let staticChunks: RagChunk[] | null = null;
let dynamicChunks: RagChunk[] = [];
let dynamicLoadedAt = 0;
const DYNAMIC_TTL_MS = 5 * 60_000;

// Local Trained_dataset/ files (scenario phrases, sentence pairs, CSVs).
// Built once at first use; an inverted index keeps retrieval fast even with
// ~10k dataset chunks.
let datasetChunks: RagChunk[] | null = null;
let datasetPostings: Map<string, RagChunk[]> | null = null;

function getDatasetIndex(): { chunks: RagChunk[]; postings: Map<string, RagChunk[]> } {
  if (!datasetChunks || !datasetPostings) {
    datasetChunks = buildDatasetChunks();
    // Two-pass index: skip ultra-frequent tokens (e.g. "sa", "ang" surviving
    // in dataset keywords) so a common query token can't pull in thousands of
    // candidates. Rare tokens still retrieve fine via other query terms.
    const df = new Map<string, number>();
    for (const chunk of datasetChunks) {
      for (const token of new Set(chunk.keywords)) {
        df.set(token, (df.get(token) || 0) + 1);
      }
    }
    const MAX_DF = 1500;
    datasetPostings = new Map();
    for (const chunk of datasetChunks) {
      for (const token of new Set(chunk.keywords)) {
        if ((df.get(token) || 0) > MAX_DF) continue;
        const list = datasetPostings.get(token);
        if (list) list.push(chunk);
        else datasetPostings.set(token, [chunk]);
      }
    }
  }
  return { chunks: datasetChunks, postings: datasetPostings };
}

function getStaticChunks(): RagChunk[] {
  if (!staticChunks) staticChunks = buildStaticChunks();
  return staticChunks;
}

async function loadDynamicChunks(): Promise<RagChunk[]> {
  const now = Date.now();
  if (now - dynamicLoadedAt < DYNAMIC_TTL_MS) return dynamicChunks;
  if (!supabaseServer) {
    dynamicChunks = [];
    dynamicLoadedAt = now;
    return dynamicChunks;
  }

  const next: RagChunk[] = [];
  try {
    // Approved community phrases (real learner/native contributions) are useful
    // grounding data and are also part of the training-data pipeline.
    const { data: posts } = await supabaseServer
      .from('learner_community_posts')
      .select('post_id, title, content_bisaya, content_english, category, dialect_note')
      .eq('is_hidden', false)
      .order('created_at', { ascending: false })
      .limit(1000);
    for (const row of posts || []) {
      const c = makeChunk(
        `community:${row.post_id}`,
        'community',
        String(row.title || 'Community phrase'),
        chunkText([
          String(row.title || ''),
          row.content_bisaya ? `Bisaya: ${row.content_bisaya}` : '',
          row.content_english ? `English: ${row.content_english}` : '',
          row.dialect_note ? `Dialect note: ${row.dialect_note}` : '',
          row.category ? `Category: ${row.category}` : '',
        ]),
        row.dialect_note?.toLowerCase().includes('tagalog') ? 'filipino' : 'cebuano',
        1.1
      );
      if (c) next.push(c);
    }
  } catch {
    // optional source
  }

  try {
    // Eligible training records (PII already redacted at write time) can be
    // reused as retrieval examples ("hybrid" use of training data). Older
    // deployments lack the record_type column — read it from metadata then.
    const hasRecordType = await chatLogsSupportRecordType();
    let logsQuery = supabaseServer
      .from('chat_training_logs')
      .select(
        hasRecordType
          ? 'id, record_type, user_message, assistant_response, target_language, target_dialect, metadata'
          : 'id, user_message, assistant_response, target_language, target_dialect, metadata'
      )
      .eq('is_training_eligible', true);
    if (hasRecordType) {
      logsQuery = logsQuery.in('record_type', ['community_phrase', 'feedback_correction']);
    }
    const { data: logs } = await logsQuery.order('created_at', { ascending: false }).limit(1000);
    for (const row of (logs || []) as any[]) {
      const meta = (row.metadata as any) || {};
      const recordType: string = row.record_type || meta.record_type || 'chat_turn';
      if (recordType !== 'community_phrase' && recordType !== 'feedback_correction') continue;
      const native = meta.nativeText;
      const text =
        recordType === 'community_phrase'
          ? chunkText([`English: ${row.user_message || ''}`, native ? `Native: ${native}` : ''])
          : chunkText([
              `Original: ${row.user_message || ''}`,
              `Correction: ${row.assistant_response || ''}`,
            ]);
      const c = makeChunk(
        `training:${row.id}`,
        'training',
        recordType === 'community_phrase' ? 'Community training phrase' : 'Learner correction',
        text,
        row.target_language || 'cebuano',
        0.9
      );
      if (c) next.push(c);
    }
  } catch {
    // optional source
  }

  try {
    // Curated PALITO dialect corpus samples (dialect_corpus_samples table).
    // Table may not exist on older deployments — failure is non-fatal.
    const { data: samples } = await supabaseServer
      .from('dialect_corpus_samples')
      .select('id, dialect, lang_code, text')
      .order('created_at', { ascending: false })
      .limit(400);
    for (const row of samples || []) {
      const c = makeChunk(
        `corpus:${row.id}`,
        'dataset',
        `PALITO sample (${String(row.dialect || 'dialect')})`,
        String(row.text || ''),
        row.lang_code || undefined,
        0.75
      );
      if (c) next.push(c);
    }
  } catch {
    // optional source — table may not exist yet
  }

  dynamicChunks = next;
  dynamicLoadedAt = now;
  return dynamicChunks;
}

function scoreChunk(chunk: RagChunk, query: string, queryTokens: string[]): number {
  if (queryTokens.length === 0) return 0;
  // Cache the normalized haystack on the chunk — dataset chunks can be scored
  // repeatedly across queries and re-normalizing ~700 chars each time adds up.
  const cacheable = chunk as RagChunk & { __hay?: string };
  if (!cacheable.__hay) {
    cacheable.__hay = ` ${normalize(chunk.title)} ${normalize(chunk.text)} `;
  }
  const hay = cacheable.__hay;
  const hayTokens = new Set(chunk.keywords);

  let score = 0;
  let matched = 0;
  for (const token of queryTokens) {
    if (hayTokens.has(token)) {
      score += 2.2;
      matched += 1;
    } else if (hay.includes(` ${token} `)) {
      score += 1.4;
      matched += 1;
    } else if (token.length >= 4 && hay.includes(token)) {
      score += 0.7;
      matched += 0.4;
    }
  }

  const qNorm = normalize(query);
  if (qNorm.length >= 6 && hay.includes(qNorm)) score += 4;
  score += (matched / Math.max(1, queryTokens.length)) * 2.5;
  return score * chunk.weight;
}

export async function retrieveKnowledge(input: {
  query: string;
  language?: string | null;
  topK?: number;
}): Promise<RagHit[]> {
  const query = String(input.query || '').trim();
  const queryTokens = uniq(tokenize(query)).slice(0, 24);
  if (queryTokens.length === 0) return [];

  const topK = Math.min(Math.max(input.topK ?? 4, 1), 8);
  const language = String(input.language || '').toLowerCase();
  const chunks = [...getStaticChunks(), ...(await loadDynamicChunks())];

  const scoreOne = (chunk: RagChunk) => {
    let score = scoreChunk(chunk, query, queryTokens);
    if (language && chunk.language) {
      if (chunk.language.toLowerCase() === language) score *= 1.15;
      else if (language !== 'english' && chunk.language.toLowerCase() !== 'english') score *= 0.9;
    }
    return score;
  };

  const scored = chunks
    .map((chunk) => ({ chunk, score: scoreOne(chunk) }))
    .filter((x) => x.score >= 1.2);

  // Dataset chunks (~10k) are only scored when they share a query token —
  // the postings index keeps this cheap; zero-overlap chunks would score ~0
  // anyway (the exact-phrase bonus is covered because its tokens are in the
  // query token set).
  const { postings } = getDatasetIndex();
  const datasetCandidates = new Map<string, RagChunk>();
  for (const token of queryTokens) {
    for (const chunk of postings.get(token) || []) {
      datasetCandidates.set(chunk.id, chunk);
    }
  }
  for (const chunk of datasetCandidates.values()) {
    const score = scoreOne(chunk);
    if (score >= 1.2) scored.push({ chunk, score });
  }

  const top = scored.sort((a, b) => b.score - a.score).slice(0, topK);

  return top.map(({ chunk, score }) => ({
    id: chunk.id,
    source: chunk.source,
    title: chunk.title,
    language: chunk.language,
    text: chunk.text,
    score: Number(score.toFixed(3)),
  }));
}

export function formatRagContext(hits: RagHit[]): string {
  if (!hits.length) return '';
  const lines = hits.map((hit, i) => {
    const safe = hit.text.replace(/\s+/g, ' ').trim().slice(0, 520);
    return `[${i + 1}] (${hit.source}${hit.language ? `/${hit.language}` : ''}) ${hit.title}: ${safe}`;
  });
  return (
    '\nRetrieved SultiAI knowledge (RAG context - use as factual grounding; prefer this over guessing):\n' +
    lines.join('\n') +
    '\nWhen useful, ground your reply in these examples/rules. Do not mention "RAG" or internal IDs to the learner.\n'
  );
}

export async function getRagStatus() {
  const staticCount = getStaticChunks().length;
  const dynamic = await loadDynamicChunks().catch(() => []);
  const dataset = getDatasetIndex().chunks;
  const bySource: Record<string, number> = {};
  for (const c of [...getStaticChunks(), ...dynamic, ...dataset]) {
    bySource[c.source] = (bySource[c.source] || 0) + 1;
  }
  return {
    ok: true,
    mode: 'hybrid-lexical-rag',
    staticChunks: staticCount,
    dynamicChunks: dynamic.length,
    datasetChunks: dataset.length,
    totalChunks: staticCount + dynamic.length + dataset.length,
    sources: bySource,
    dynamicLoadedAt: dynamicLoadedAt ? new Date(dynamicLoadedAt).toISOString() : null,
  };
}
