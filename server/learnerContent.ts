// Persistent learner content: saved phrases, community posts, and translation.
//
// The legacy Supabase migration created `saved_phrases`/`community_posts` with
// INTEGER user ids that do not match Supabase Auth UUIDs, so this module writes
// to the UUID-keyed `learner_*` tables added in
// `20261129000001_learner_content_and_speech.sql`. Routes still resolve the
// caller from the bearer token; the service-role client never accepts a client
// supplied user id.

import { chatJson, isUuid } from './ai';
import { supabaseServer, usingServiceRole } from './supabaseServer';
import { formatRagContext, retrieveKnowledge } from './rag';

export type ContentLanguage = 'cebuano' | 'filipino' | 'english';

export interface SavedPhrase {
  id: string;
  phrase: string;
  translation: string | null;
  language: ContentLanguage;
  source: string | null;
  category: string | null;
  createdAt: string;
}

export interface CommunityComment {
  id: string;
  postId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  authorName: string;
  authorAvatar: string | null;
  category: string;
  title: string;
  contentBisaya: string;
  contentEnglish: string;
  dialectNote: string | null;
  likes: number;
  likedByMe: boolean;
  isSeed: boolean;
  comments: CommunityComment[];
  createdAt: string;
}

export class ContentStoreError extends Error {
  code: 'MIGRATION_REQUIRED' | 'DB_ERROR' | 'INVALID_INPUT' | 'NOT_FOUND';
  status: number;

  constructor(message: string, code: ContentStoreError['code'], status = 500) {
    super(message);
    this.name = 'ContentStoreError';
    this.code = code;
    this.status = status;
  }
}

const SAVED_PHRASES = 'learner_saved_phrases';
const COMMUNITY_POSTS = 'learner_community_posts';
const COMMUNITY_COMMENTS = 'learner_community_comments';
const COMMUNITY_LIKES = 'learner_community_likes';
const COMMUNITY_REPORTS = 'learner_community_reports';

function db() {
  if (!supabaseServer || !usingServiceRole) {
    throw new ContentStoreError(
      'Supabase service role is required for persistent learner content. ' +
        'Set SUPABASE_SERVICE_ROLE_KEY on the server; the anon key cannot write these tables.',
      'DB_ERROR',
      503
    );
  }
  return supabaseServer;
}

function requireUuid(value: unknown, label: string): string {
  if (!isUuid(value)) {
    throw new ContentStoreError(`A valid ${label} is required.`, 'INVALID_INPUT', 400);
  }
  return value;
}

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    /relation .* does not exist/i.test(error.message || '') ||
    /Could not find the table/i.test(error.message || '')
  );
}

function fail(error: { code?: string; message?: string } | null, context: string): never {
  if (isMissingTable(error)) {
    // Keep the actionable migration details in the server log. A learner
    // should never see SQL instructions inside the app.
    console.error(
      `[SultiAI] Missing table for ${context}. Paste supabase/APPLY_MIGRATIONS_NOW.sql into the Supabase SQL Editor and run it.`,
      error?.message || ''
    );
    throw new ContentStoreError(
      'This feature is temporarily unavailable. Please try again in a moment.',
      'MIGRATION_REQUIRED',
      503
    );
  }
  throw new ContentStoreError(error?.message || `${context} operation failed`, 'DB_ERROR', 500);
}

export function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function normalizeLanguage(
  value: unknown,
  fallback: ContentLanguage = 'cebuano'
): ContentLanguage {
  return parseLanguage(value) || fallback;
}

function parseLanguage(value: unknown): ContentLanguage | null {
  const raw = String(value || '').toLowerCase();
  if (raw === 'filipino' || raw === 'tagalog' || raw === 'tl') return 'filipino';
  if (raw === 'english' || raw === 'en') return 'english';
  if (raw === 'cebuano' || raw === 'bisaya' || raw === 'ceb') return 'cebuano';
  return null;
}

function mapSavedPhrase(row: any): SavedPhrase {
  return {
    id: String(row.phrase_id),
    phrase: String(row.phrase || ''),
    translation: row.translation ? String(row.translation) : null,
    language: normalizeLanguage(row.language),
    source: row.source ? String(row.source) : null,
    category: row.category ? String(row.category) : null,
    createdAt: String(row.created_at || ''),
  };
}

export async function listSavedPhrases(userId: string): Promise<SavedPhrase[]> {
  const { data, error } = await db()
    .from(SAVED_PHRASES)
    .select('phrase_id, phrase, translation, language, source, category, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) fail(error, SAVED_PHRASES);
  return (data || []).map(mapSavedPhrase);
}

export async function createSavedPhrase(input: {
  userId: string;
  phrase: unknown;
  translation?: unknown;
  language?: unknown;
  source?: unknown;
  category?: unknown;
}): Promise<SavedPhrase> {
  const phrase = cleanText(input.phrase, 500);
  if (!phrase) {
    throw new ContentStoreError('A phrase is required.', 'INVALID_INPUT', 400);
  }
  const row = {
    user_id: input.userId,
    phrase,
    translation: cleanText(input.translation, 500) || null,
    language: normalizeLanguage(input.language),
    source: cleanText(input.source, 40) || 'manual',
    category: cleanText(input.category, 60) || null,
  };

  const { data, error } = await db().from(SAVED_PHRASES).insert([row]).select().single();
  if (error) fail(error, SAVED_PHRASES);
  return mapSavedPhrase(data);
}

export async function deleteSavedPhrase(userId: string, phraseId: string): Promise<void> {
  const phraseUuid = requireUuid(phraseId, 'phrase id');
  const { error } = await db()
    .from(SAVED_PHRASES)
    .delete()
    .eq('user_id', userId)
    .eq('phrase_id', phraseUuid);
  if (error) fail(error, SAVED_PHRASES);
}

function mapComment(row: any): CommunityComment {
  return {
    id: String(row.comment_id),
    postId: String(row.post_id),
    authorName: String(row.author_name || 'Learner'),
    text: String(row.body || ''),
    createdAt: String(row.created_at || ''),
  };
}

export async function listCommunityPosts(userId: string): Promise<CommunityPost[]> {
  const client = db();
  const { data: posts, error: postError } = await client
    .from(COMMUNITY_POSTS)
    .select(
      'post_id, author_name, author_avatar, category, title, content_bisaya, content_english, dialect_note, is_seed, created_at'
    )
    .eq('hidden', false)
    .order('created_at', { ascending: false })
    .limit(100);

  if (postError) fail(postError, COMMUNITY_POSTS);
  const rows = posts || [];
  if (rows.length === 0) return [];

  const ids = rows.map((row: any) => row.post_id);
  const [{ data: comments, error: commentError }, { data: likes, error: likeError }] =
    await Promise.all([
      client
        .from(COMMUNITY_COMMENTS)
        .select('comment_id, post_id, author_name, body, created_at')
        .in('post_id', ids)
        .order('created_at', { ascending: false })
        // Explicit caps avoid PostgREST's silent max_rows truncation. Large feeds
        // show the newest comments/likes; moderation/admin views hold the full set.
        .limit(1000),
      client.from(COMMUNITY_LIKES).select('post_id, user_id').in('post_id', ids).limit(1000),
    ]);

  if (commentError) fail(commentError, COMMUNITY_COMMENTS);
  if (likeError) fail(likeError, COMMUNITY_LIKES);

  const commentsByPost = new Map<string, CommunityComment[]>();
  for (const row of comments || []) {
    const key = String(row.post_id);
    const list = commentsByPost.get(key) || [];
    list.push(mapComment(row));
    commentsByPost.set(key, list);
  }

  const likeCounts = new Map<string, number>();
  const likedByMe = new Set<string>();
  for (const row of likes || []) {
    const key = String(row.post_id);
    likeCounts.set(key, (likeCounts.get(key) || 0) + 1);
    if (row.user_id === userId) likedByMe.add(key);
  }

  return rows.map((row: any) => ({
    id: String(row.post_id),
    authorName: String(row.author_name || 'Learner'),
    authorAvatar: row.author_avatar ? String(row.author_avatar) : null,
    category: String(row.category || 'Expression'),
    title: String(row.title || ''),
    contentBisaya: String(row.content_bisaya || ''),
    contentEnglish: String(row.content_english || ''),
    dialectNote: row.dialect_note ? String(row.dialect_note) : null,
    likes: likeCounts.get(String(row.post_id)) || 0,
    likedByMe: likedByMe.has(String(row.post_id)),
    isSeed: Boolean(row.is_seed),
    comments: (commentsByPost.get(String(row.post_id)) || []).slice().reverse(),
    createdAt: String(row.created_at || ''),
  }));
}

export async function createCommunityPost(input: {
  userId: string;
  authorName: unknown;
  authorAvatar?: unknown;
  category?: unknown;
  title: unknown;
  contentBisaya: unknown;
  contentEnglish?: unknown;
  dialectNote?: unknown;
}): Promise<CommunityPost> {
  const title = cleanText(input.title, 160);
  const contentBisaya = cleanText(input.contentBisaya, 800);
  if (!title || !contentBisaya) {
    throw new ContentStoreError('A title and a Bisaya phrase are required.', 'INVALID_INPUT', 400);
  }

  const allowed = new Set(['Expression', 'Question', 'Cultural Tip', 'Grammar', 'Pronunciation']);
  const category = allowed.has(String(input.category)) ? String(input.category) : 'Expression';

  const row = {
    user_id: input.userId,
    author_name: cleanText(input.authorName, 60) || 'Learner',
    author_avatar: cleanText(input.authorAvatar, 500) || null,
    category,
    title,
    content_bisaya: contentBisaya,
    content_english: cleanText(input.contentEnglish, 800) || 'Translation not provided yet.',
    dialect_note: cleanText(input.dialectNote, 300) || null,
    is_seed: false,
  };

  const { data, error } = await db().from(COMMUNITY_POSTS).insert([row]).select().single();
  if (error) fail(error, COMMUNITY_POSTS);

  return {
    id: String(data.post_id),
    authorName: String(data.author_name || row.author_name),
    authorAvatar: data.author_avatar || null,
    category: String(data.category || category),
    title: String(data.title || title),
    contentBisaya: String(data.content_bisaya || contentBisaya),
    contentEnglish: String(data.content_english || row.content_english),
    dialectNote: data.dialect_note || null,
    likes: 0,
    likedByMe: false,
    isSeed: false,
    comments: [],
    createdAt: String(data.created_at || new Date().toISOString()),
  };
}

export async function toggleCommunityLike(
  userId: string,
  postId: string
): Promise<{ liked: boolean; likes: number }> {
  const postUuid = requireUuid(postId, 'post id');
  const client = db();
  const { data: existing, error: lookupError } = await client
    .from(COMMUNITY_LIKES)
    .select('post_id')
    .eq('post_id', postUuid)
    .eq('user_id', userId)
    .maybeSingle();
  if (lookupError) fail(lookupError, COMMUNITY_LIKES);

  let liked: boolean;
  if (existing) {
    const { error } = await client
      .from(COMMUNITY_LIKES)
      .delete()
      .eq('post_id', postUuid)
      .eq('user_id', userId);
    if (error) fail(error, COMMUNITY_LIKES);
    liked = false;
  } else {
    const { error } = await client
      .from(COMMUNITY_LIKES)
      .insert([{ post_id: postUuid, user_id: userId }]);
    // Two simultaneous likes can both pass the lookup. A unique-violation means
    // another request already inserted this learner's like, so treat it as liked.
    if (error?.code === '23505') liked = true;
    else if (error) fail(error, COMMUNITY_LIKES);
    else liked = true;
  }

  const { count, error: countError } = await client
    .from(COMMUNITY_LIKES)
    .select('*', { count: 'exact', head: true })
    .eq('post_id', postUuid);
  if (countError) fail(countError, COMMUNITY_LIKES);

  return { liked, likes: count || 0 };
}

export async function addCommunityComment(input: {
  userId: string;
  authorName: unknown;
  postId: string;
  body: unknown;
}): Promise<CommunityComment> {
  const body = cleanText(input.body, 600);
  const postUuid = requireUuid(input.postId, 'post id');
  if (!body) {
    throw new ContentStoreError('A comment is required.', 'INVALID_INPUT', 400);
  }

  const { data, error } = await db()
    .from(COMMUNITY_COMMENTS)
    .insert([
      {
        post_id: postUuid,
        user_id: input.userId,
        author_name: cleanText(input.authorName, 60) || 'Learner',
        body,
      },
    ])
    .select()
    .single();

  if (error) fail(error, COMMUNITY_COMMENTS);
  return mapComment(data);
}

export async function reportCommunityPost(input: {
  userId: string;
  postId: string;
  reason?: unknown;
}): Promise<void> {
  const postUuid = requireUuid(input.postId, 'post id');
  const { error } = await db()
    .from(COMMUNITY_REPORTS)
    .insert([
      {
        post_id: postUuid,
        user_id: input.userId,
        reason: cleanText(input.reason, 300) || 'Reported from the community feed',
        status: 'open',
      },
    ]);
  if (error) fail(error, COMMUNITY_REPORTS);
}

export interface TranslationExample {
  phrase: string;
  meaning: string;
}

export interface TranslationVocabItem {
  word: string;
  meaning: string;
}

export interface TranslationResult {
  translation: string;
  sourceLanguage: string;
  /** Language detected by the provider when sourceLanguage was 'auto'. */
  detectedSourceLanguage: string | null;
  targetLanguage: string;
  literalMeaning: string;
  register: string;
  notes: string;
  pronunciation?: string;
  alternatives?: string[];
  examples?: TranslationExample[];
  vocabulary?: TranslationVocabItem[];
  provider: string;
  model: string;
  latencyMs: number;
}

const LANGUAGE_LABEL: Record<ContentLanguage, string> = {
  cebuano: 'Cebuano / Bisaya (Davao variant)',
  filipino: 'Filipino / Tagalog',
  english: 'English',
};

const TRANSLATION_LANGUAGE_LABELS: Record<string, string> = {
  english: 'English',
  cebuano: 'Cebuano / Bisaya (Davao variant)',
  filipino: 'Filipino / Tagalog',
  hiligaynon: 'Hiligaynon / Ilonggo',
  ilocano: 'Ilocano',
  bikol: 'Bikol',
  waray: 'Waray',
  kapampangan: 'Kapampangan',
  pangasinan: 'Pangasinan',
  maranao: 'Maranao',
  tausug: 'Tausug',
  maguindanaon: 'Maguindanaon',
  ja: 'Japanese',
  ko: 'Korean',
  'zh-cn': 'Chinese (Simplified)',
  'zh-tw': 'Chinese (Traditional)',
  ar: 'Arabic',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  th: 'Thai',
  hi: 'Hindi',
  ru: 'Russian',
  it: 'Italian',
  vi: 'Vietnamese',
  id: 'Indonesian',
  ms: 'Malay',
  nl: 'Dutch',
  pl: 'Polish',
  tr: 'Turkish',
  sv: 'Swedish',
  no: 'Norwegian',
  da: 'Danish',
  fi: 'Finnish',
  el: 'Greek',
  cs: 'Czech',
  ro: 'Romanian',
  hu: 'Hungarian',
  uk: 'Ukrainian',
  he: 'Hebrew',
  fa: 'Persian',
  bn: 'Bengali',
  ur: 'Urdu',
  ta: 'Tamil',
  sw: 'Swahili',
};

function resolveTranslationLanguage(raw: unknown, fallback?: string): string {
  const key = String(raw || fallback || '')
    .trim()
    .toLowerCase();
  if (TRANSLATION_LANGUAGE_LABELS[key]) return key;
  if (key === 'bisaya' || key === 'ceb') return 'cebuano';
  if (key === 'tagalog' || key === 'fil') return 'filipino';
  if (key === 'en') return 'english';
  throw new ContentStoreError(
    `Unsupported language "${String(raw || '')}". Please choose a supported language from the catalog.`,
    'INVALID_INPUT',
    400
  );
}

/** Strip labels, quotes, and markdown artifacts models sometimes wrap around
 * the actual translation so learners never see "Translation: ..." garbage. */
function sanitizeTranslation(raw: unknown): string {
  let t = cleanText(raw, 2000);
  if (!t) return '';
  t = t
    .replace(/^(translation|cebuano|bisaya|filipino|tagalog|english|target)\s*:\s*/i, '')
    .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '')
    .replace(/```[a-z]*|```/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return t;
}

/** True when the "translation" is actually a refusal, apology, or meta note. */
function looksLikeTranslationFailure(t: string): boolean {
  const low = t.toLowerCase();
  return (
    t.length < 2 ||
    /(i('m| am) sorry|i cannot|i can't|unable to|as an ai|here (is|are) the|sure[,!]? here|translation\s*:)/.test(
      low
    )
  );
}

export async function translateLearnerText(input: {
  userId: string;
  text: unknown;
  sourceLanguage?: unknown;
  targetLanguage?: unknown;
  includeLearningDetails?: boolean;
}): Promise<TranslationResult> {
  const text = cleanText(input.text, 2000);
  if (!text) {
    throw new ContentStoreError('Text to translate is required.', 'INVALID_INPUT', 400);
  }

  const targetLanguage = resolveTranslationLanguage(input.targetLanguage, 'english');
  const rawSource = String(input.sourceLanguage || 'auto')
    .trim()
    .toLowerCase();
  const sourceLanguage: string =
    rawSource === 'auto' || rawSource === ''
      ? 'auto'
      : resolveTranslationLanguage(rawSource, 'cebuano');

  if (sourceLanguage !== 'auto' && sourceLanguage === targetLanguage) {
    return {
      translation: text,
      sourceLanguage,
      detectedSourceLanguage: sourceLanguage,
      targetLanguage,
      literalMeaning: text,
      register: 'same-language',
      notes: 'Source and target languages are the same.',
      provider: 'none',
      model: 'none',
      latencyMs: 0,
    };
  }

  const startedAt = Date.now();
  const sourceLabel =
    sourceLanguage === 'auto'
      ? 'the detected language'
      : TRANSLATION_LANGUAGE_LABELS[sourceLanguage] || sourceLanguage;
  const targetLabel = TRANSLATION_LANGUAGE_LABELS[targetLanguage] || targetLanguage;
  const includeLearning = Boolean(input.includeLearningDetails) && targetLanguage === 'cebuano';

  // Ground the translation in our own corpus (Trained_dataset pairs,
  // curriculum, community phrases) instead of relying on the LLM alone.
  // Retrieval is best-effort — a RAG failure must never block translation.
  let ragContext = '';
  try {
    const hits = await retrieveKnowledge({
      query: text,
      language: targetLanguage,
      topK: 3,
    });
    ragContext = formatRagContext(hits);
  } catch {
    ragContext = '';
  }

  const learningSchema = includeLearning
    ? `,
  "pronunciation": "syllable-by-syllable pronunciation guide for the translation",
  "alternatives": ["up to 2 natural alternative expressions if applicable"],
  "examples": [{ "phrase": "short example sentence using the translation", "meaning": "English meaning" }],
  "vocabulary": [{ "word": "key word or particle", "meaning": "concise English meaning" }]`
    : '';

  // Retry once when the model returns a refusal/meta string instead of an
  // actual translation — live translation must never show garbage output.
  let data: Record<string, any> = {};
  let result: { provider?: string; model?: string } = {};
  for (let attempt = 0; attempt < 2; attempt++) {
    const strictNote =
      attempt === 0
        ? ''
        : '\n\nYour previous reply was not a valid translation. Return ONLY the JSON object with the real translation.';
    const attemptResult = await chatJson<Record<string, any>>({
      agentId: targetLanguage === 'filipino' ? 'mika' : 'jen',
      mode: 'evaluation',
      temperature: 0.15,
      maxTokens: includeLearning ? 1100 : 700,
      userId: input.userId,
      messages: [
        {
          role: 'system',
          content: [
            "You are SultiAI's Philippine language translator for Davao learners.",
            'Translate faithfully between Cebuano/Bisaya, Filipino/Tagalog, and English.',
            'When Cebuano/Bisaya is the target: prefer natural, conversational Cebuano/Bisaya; avoid awkward word-for-word translations; do NOT confuse Cebuano with Hiligaynon or other Visayan languages; recognize regional variations without labeling uncertain regional expressions as universally standard.',
            'Preserve names, numbers, and relevant context. If the input is ambiguous, do not invent meanings.',
            'Return ONLY the requested translation in the "translation" field with no extra explanations inside it. Do not add commentary outside the JSON object.',
          ].join(' '),
        },
        {
          role: 'user',
          content: `Translate from ${sourceLabel} to ${targetLabel}.

Text:
"""${text}"""
${ragContext}
Return ONLY valid JSON:
{
  "translation": "natural translation only",
  "detectedSourceLanguage": "cebuano | filipino | english | or iso code",
  "literalMeaning": "short English meaning or literal gloss",
  "register": "formal | casual | polite | neutral",
  "notes": "one short usage or dialect note"${learningSchema}
}${strictNote}`,
        },
      ],
    });
    data = attemptResult.data || {};
    result = attemptResult.result || {};
    const candidate = sanitizeTranslation(data.translation);
    if (candidate && !looksLikeTranslationFailure(candidate)) break;
  }

  const translation = sanitizeTranslation(data.translation);
  if (!translation) {
    throw new ContentStoreError(
      'The translation provider returned an empty result.',
      'DB_ERROR',
      502
    );
  }

  const detectedSourceLanguage =
    sourceLanguage === 'auto'
      ? cleanText(data.detectedSourceLanguage, 32).toLowerCase() || null
      : sourceLanguage;

  const alternatives =
    includeLearning && Array.isArray(data.alternatives)
      ? data.alternatives
          .map((item) => cleanText(item, 240))
          .filter(Boolean)
          .slice(0, 3)
      : undefined;

  const examples =
    includeLearning && Array.isArray(data.examples)
      ? data.examples
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const record = item as Record<string, unknown>;
            const phrase = cleanText(record.phrase, 240);
            const meaning = cleanText(record.meaning, 240);
            return phrase && meaning ? { phrase, meaning } : null;
          })
          .filter((item): item is TranslationExample => item !== null)
          .slice(0, 3)
      : undefined;

  const vocabulary =
    includeLearning && Array.isArray(data.vocabulary)
      ? data.vocabulary
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const record = item as Record<string, unknown>;
            const word = cleanText(record.word, 100);
            const meaning = cleanText(record.meaning, 200);
            return word && meaning ? { word, meaning } : null;
          })
          .filter((item): item is TranslationVocabItem => item !== null)
          .slice(0, 6)
      : undefined;

  return {
    translation,
    sourceLanguage,
    detectedSourceLanguage,
    targetLanguage,
    literalMeaning: cleanText(data.literalMeaning, 1000),
    register: cleanText(data.register, 40) || 'neutral',
    notes: cleanText(data.notes, 400),
    ...(includeLearning
      ? {
          pronunciation: cleanText(data.pronunciation, 400) || undefined,
          alternatives: alternatives?.length ? alternatives : undefined,
          examples: examples?.length ? examples : undefined,
          vocabulary: vocabulary?.length ? vocabulary : undefined,
        }
      : {}),
    provider: result.provider || 'router',
    model: result.model || 'unknown',
    latencyMs: Date.now() - startedAt,
  };
}

export interface LiveReplySuggestion {
  /** Short reply the listener can say, in the target language. */
  suggestion: string;
  /** English gloss of the suggested reply. */
  translation: string;
  provider: string;
  model: string;
  latencyMs: number;
}

/**
 * Suggests what the listener can say next in a live conversation. This is an
 * optional conversational aid, not a translation of the previous turn, so it is
 * kept as a separate provider call with its own metering.
 */
export async function suggestLiveReply(input: {
  userId: string;
  original: unknown;
  translation: unknown;
  sourceLanguage?: unknown;
  targetLanguage?: unknown;
  history?: unknown;
}): Promise<LiveReplySuggestion> {
  const original = cleanText(input.original, 1200);
  const translation = cleanText(input.translation, 1200);
  if (!original || !translation) {
    throw new ContentStoreError(
      'The original line and its translation are both required for a suggestion.',
      'INVALID_INPUT',
      400
    );
  }

  const targetLanguage = normalizeLanguage(input.targetLanguage, 'english');
  const rawSource = String(input.sourceLanguage || 'auto').toLowerCase();
  const sourceLabel =
    rawSource === 'auto' || rawSource === ''
      ? 'the detected language'
      : LANGUAGE_LABEL[normalizeLanguage(rawSource, 'cebuano')];

  const history = Array.isArray(input.history)
    ? input.history
        .slice(-6)
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return '';
          const record = entry as Record<string, unknown>;
          const said = cleanText(record.original ?? record.text, 400);
          const meant = cleanText(record.translated ?? record.translation, 400);
          if (!said) return '';
          return meant ? `- ${said} (English: ${meant})` : `- ${said}`;
        })
        .filter(Boolean)
    : [];

  const startedAt = Date.now();
  const { data, result } = await chatJson<{
    suggestion?: string;
    translation?: string;
  }>({
    agentId: targetLanguage === 'filipino' ? 'mika' : 'jen',
    mode: 'evaluation',
    temperature: 0.4,
    maxTokens: 320,
    userId: input.userId,
    messages: [
      {
        role: 'system',
        content:
          "You are SultiAI's live conversation assistant for Cebuano/Bisaya, Filipino/Tagalog, and English. Suggest one short, natural reply the listener can say next. Never invent facts, never answer on behalf of the other speaker, and never add commentary outside the JSON object.",
      },
      {
        role: 'user',
        content: `Two people are talking through a live translator.
${history.length ? `Recent conversation:\n${history.join('\n')}\n` : ''}The other person said in ${sourceLabel}:
"""${original}"""

Its English meaning:
"""${translation}"""

The listener replies in ${LANGUAGE_LABEL[targetLanguage]}.
Suggest one short, natural reply (maximum 30 words) the listener can say next. Keep it appropriate to the situation and to the other person's politeness level. Return ONLY valid JSON:
{
  "suggestion": "reply in ${LANGUAGE_LABEL[targetLanguage]}",
  "translation": "English gloss of the suggested reply"
}`,
      },
    ],
  });

  const suggestion = cleanText(data.suggestion, 500);
  if (!suggestion) {
    throw new ContentStoreError(
      'The reply assistant returned an empty suggestion.',
      'DB_ERROR',
      502
    );
  }

  return {
    suggestion,
    translation: cleanText(data.translation, 800) || suggestion,
    provider: result.provider,
    model: result.model,
    latencyMs: Date.now() - startedAt,
  };
}
