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

export type RagSourceKind =
  'curriculum' | 'course' | 'scenario' | 'journey' | 'community' | 'training';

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
      .limit(120);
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
    // reused as retrieval examples ("hybrid" use of training data).
    const { data: logs } = await supabaseServer
      .from('chat_training_logs')
      .select(
        'id, record_type, user_message, assistant_response, target_language, target_dialect, metadata'
      )
      .eq('is_training_eligible', true)
      .in('record_type', ['community_phrase', 'feedback_correction'])
      .order('created_at', { ascending: false })
      .limit(120);
    for (const row of logs || []) {
      const native = (row.metadata as any)?.nativeText;
      const text =
        row.record_type === 'community_phrase'
          ? chunkText([`English: ${row.user_message || ''}`, native ? `Native: ${native}` : ''])
          : chunkText([
              `Original: ${row.user_message || ''}`,
              `Correction: ${row.assistant_response || ''}`,
            ]);
      const c = makeChunk(
        `training:${row.id}`,
        'training',
        row.record_type === 'community_phrase' ? 'Community training phrase' : 'Learner correction',
        text,
        row.target_language || 'cebuano',
        0.9
      );
      if (c) next.push(c);
    }
  } catch {
    // optional source
  }

  dynamicChunks = next;
  dynamicLoadedAt = now;
  return dynamicChunks;
}

function scoreChunk(chunk: RagChunk, query: string, queryTokens: string[]): number {
  if (queryTokens.length === 0) return 0;
  const hay = ` ${normalize(chunk.title)} ${normalize(chunk.text)} `;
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

  const scored = chunks
    .map((chunk) => {
      let score = scoreChunk(chunk, query, queryTokens);
      if (language && chunk.language) {
        if (chunk.language.toLowerCase() === language) score *= 1.15;
        else if (language !== 'english' && chunk.language.toLowerCase() !== 'english') score *= 0.9;
      }
      return { chunk, score };
    })
    .filter((x) => x.score >= 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map(({ chunk, score }) => ({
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
  const bySource: Record<string, number> = {};
  for (const c of [...getStaticChunks(), ...dynamic]) {
    bySource[c.source] = (bySource[c.source] || 0) + 1;
  }
  return {
    ok: true,
    mode: 'hybrid-lexical-rag',
    staticChunks: staticCount,
    dynamicChunks: dynamic.length,
    totalChunks: staticCount + dynamic.length,
    sources: bySource,
    dynamicLoadedAt: dynamicLoadedAt ? new Date(dynamicLoadedAt).toISOString() : null,
  };
}
