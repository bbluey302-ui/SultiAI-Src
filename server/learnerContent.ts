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

export function normalizeLanguage(value: unknown, fallback: ContentLanguage = 'cebuano'): ContentLanguage {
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
  const { error } = await db().from(SAVED_PHRASES).delete().eq('user_id', userId).eq('phrase_id', phraseUuid);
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
  const [{ data: comments, error: commentError }, { data: likes, error: likeError }] = await Promise.all([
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
    const { error } = await client.from(COMMUNITY_LIKES).insert([{ post_id: postUuid, user_id: userId }]);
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
  const { error } = await db().from(COMMUNITY_REPORTS).insert([
    {
      post_id: postUuid,
      user_id: input.userId,
      reason: cleanText(input.reason, 300) || 'Reported from the community feed',
      status: 'open',
    },
  ]);
  if (error) fail(error, COMMUNITY_REPORTS);
}

export interface TranslationResult {
  translation: string;
  sourceLanguage: ContentLanguage | 'auto';
  /** Language detected by the provider when sourceLanguage was 'auto'. */
  detectedSourceLanguage: ContentLanguage | null;
  targetLanguage: ContentLanguage;
  literalMeaning: string;
  register: string;
  notes: string;
  provider: string;
  model: string;
  latencyMs: number;
}

const LANGUAGE_LABEL: Record<ContentLanguage, string> = {
  cebuano: 'Cebuano / Bisaya (Davao variant)',
  filipino: 'Filipino / Tagalog',
  english: 'English',
};

export async function translateLearnerText(input: {
  userId: string;
  text: unknown;
  sourceLanguage?: unknown;
  targetLanguage?: unknown;
}): Promise<TranslationResult> {
  const text = cleanText(input.text, 2000);
  if (!text) {
    throw new ContentStoreError('Text to translate is required.', 'INVALID_INPUT', 400);
  }

  const targetLanguage = normalizeLanguage(input.targetLanguage, 'english');
  const rawSource = String(input.sourceLanguage || 'auto').toLowerCase();
  const sourceLanguage: ContentLanguage | 'auto' =
    rawSource === 'auto' || rawSource === '' ? 'auto' : normalizeLanguage(rawSource, 'cebuano');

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
  const sourceLabel = sourceLanguage === 'auto' ? 'the detected language' : LANGUAGE_LABEL[sourceLanguage];
  const { data, result } = await chatJson<{
    translation?: string;
    detectedSourceLanguage?: string;
    literalMeaning?: string;
    register?: string;
    notes?: string;
    confidence?: number;
  }>({
    agentId: targetLanguage === 'filipino' ? 'mika' : 'jen',
    mode: 'evaluation',
    temperature: 0.15,
    maxTokens: 700,
    userId: input.userId,
    messages: [
      {
        role: 'system',
        content:
          'You are SultiAI\'s Philippine language translator for Davao learners. Translate faithfully between Cebuano/Bisaya, Filipino/Tagalog and English. Preserve politeness markers and local meaning; do not add commentary outside the JSON object.',
      },
      {
        role: 'user',
        content: `Translate from ${sourceLabel} to ${LANGUAGE_LABEL[targetLanguage]}.

Text:
"""${text}"""

Return ONLY valid JSON:
{
  "translation": "natural translation",
  "detectedSourceLanguage": "cebuano | filipino | english",
  "literalMeaning": "short literal gloss in English",
  "register": "formal | casual | polite | neutral",
  "notes": "one short usage or dialect note",
  "confidence": 0.0
}`,
      },
    ],
  });

  const translation = cleanText(data.translation, 2000);
  if (!translation) {
    throw new ContentStoreError('The translation provider returned an empty result.', 'DB_ERROR', 502);
  }

  const detectedSourceLanguage =
    sourceLanguage === 'auto' ? parseLanguage(data.detectedSourceLanguage) : sourceLanguage;

  return {
    translation,
    sourceLanguage,
    detectedSourceLanguage,
    targetLanguage,
    literalMeaning: cleanText(data.literalMeaning, 1000),
    register: cleanText(data.register, 40) || 'neutral',
    notes: cleanText(data.notes, 400),
    provider: result.provider,
    model: result.model,
    latencyMs: Date.now() - startedAt,
  };
}
