// Client for the authenticated learner-content API (saved phrases, community,
// translation). All calls attach the Supabase bearer token; nothing is kept in
// local component state after a refresh.

import { authHeaders } from './tokenService';
import type { CommunityComment, CommunityPost } from '../types';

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

export interface TranslationExample {
  phrase: string;
  meaning: string;
}

export interface TranslationVocabItem {
  word: string;
  meaning: string;
}

export interface TranslationResult<L extends string = ContentLanguage> {
  translation: string;
  sourceLanguage: L | 'auto';
  detectedSourceLanguage: L | null;
  targetLanguage: L;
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

interface ServerComment {
  id: string;
  postId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

interface ServerPost {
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
  comments: ServerComment[];
  createdAt: string;
}

export class LearnerContentError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'LearnerContentError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(await authHeaders()),
  };
  const response = await fetch(path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new LearnerContentError(
      body?.error || `Request failed (${response.status})`,
      body?.code || 'REQUEST_FAILED',
      response.status
    );
  }
  return body as T;
}

export function formatRelativeTime(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return 'Just now';
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (seconds < 45) return 'Just now';
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(time).toLocaleDateString();
}

function mapComment(comment: ServerComment): CommunityComment {
  return {
    id: comment.id,
    authorName: comment.authorName,
    authorRole: 'Community Member',
    text: comment.text,
    timestamp: formatRelativeTime(comment.createdAt),
    likes: 0,
  };
}

function mapPost(post: ServerPost): CommunityPost {
  const category = ['Expression', 'Grammar', 'Cultural Tip', 'Question', 'Pronunciation'].includes(
    post.category
  )
    ? (post.category as CommunityPost['category'])
    : 'Expression';
  return {
    id: post.id,
    authorName: post.authorName,
    authorAvatar: post.authorAvatar || '',
    authorTag: post.isSeed ? 'SultiAI Team' : 'Active Learner',
    category,
    title: post.title,
    contentBisaya: post.contentBisaya,
    contentEnglish: post.contentEnglish,
    dialectNote: post.dialectNote || undefined,
    likes: post.likes,
    likedByMe: post.likedByMe,
    comments: (post.comments || []).map(mapComment),
    timestamp: formatRelativeTime(post.createdAt),
  };
}

export async function listSavedPhrases(): Promise<SavedPhrase[]> {
  const data = await request<{ phrases: SavedPhrase[] }>('/api/sulti/saved-phrases');
  return data.phrases || [];
}

export async function createSavedPhrase(input: {
  phrase: string;
  translation?: string;
  language?: ContentLanguage;
  source?: string;
  category?: string;
}): Promise<SavedPhrase> {
  const data = await request<{ phrase: SavedPhrase }>('/api/sulti/saved-phrases', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.phrase;
}

export async function deleteSavedPhrase(id: string): Promise<void> {
  await request(`/api/sulti/saved-phrases/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listCommunityPosts(): Promise<CommunityPost[]> {
  const data = await request<{ posts: ServerPost[] }>('/api/sulti/community/posts');
  return (data.posts || []).map(mapPost);
}

export async function createCommunityPost(input: {
  authorName: string;
  authorAvatar?: string;
  category: string;
  title: string;
  contentBisaya: string;
  contentEnglish?: string;
  dialectNote?: string;
}): Promise<CommunityPost> {
  const data = await request<{ post: ServerPost }>('/api/sulti/community/posts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return mapPost(data.post);
}

export async function toggleCommunityLike(id: string): Promise<{ liked: boolean; likes: number }> {
  return request(`/api/sulti/community/posts/${encodeURIComponent(id)}/like`, { method: 'POST' });
}

export async function addCommunityComment(
  id: string,
  body: string,
  authorName: string
): Promise<CommunityComment> {
  const data = await request<{ comment: ServerComment }>(
    `/api/sulti/community/posts/${encodeURIComponent(id)}/comments`,
    { method: 'POST', body: JSON.stringify({ body, authorName }) }
  );
  return mapComment(data.comment);
}

export async function reportCommunityPost(id: string, reason?: string): Promise<void> {
  await request(`/api/sulti/community/posts/${encodeURIComponent(id)}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function translateLearnerText<L extends string = ContentLanguage>(input: {
  text: string;
  sourceLanguage?: L | 'auto';
  targetLanguage: L;
  includeLearningDetails?: boolean;
}): Promise<TranslationResult<L>> {
  return request('/api/sulti/translate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
