// Live translation transport. Reuses the existing authenticated speech and
// translation endpoints; no provider keys or translation logic live in the
// browser.

import { authHeaders } from './tokenService';

// Language ids come from src/data/languageCatalog.ts — the backend accepts any
// catalog id for translation, and Whisper auto-detects anything outside the
// Filipino/English hints.
export type LiveTranslationLanguage = string;
export type LiveSourceLanguage = string;

export class LiveTranslationError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'LiveTranslationError';
    this.code = code;
    this.status = status;
  }
}

export interface LiveTranscription {
  transcription: string;
  provider: string;
  modelRef: string;
  latencyMs: number;
}

export interface LiveReplySuggestion {
  suggestion: string;
  translation: string;
  provider: string;
  model: string;
  latencyMs: number;
}

export interface LiveSuggestionHistoryTurn {
  original: string;
  translated: string;
}

export async function transcribeLiveAudio(input: {
  audioBase64: string;
  mimeType: string;
  sourceLanguage: LiveSourceLanguage;
}): Promise<LiveTranscription> {
  const response = await fetch('/api/sulti/whisper-transcribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({
      audioBase64: input.audioBase64,
      mimeType: input.mimeType,
      // 'auto' reaches Groq Whisper as an omitted language hint so it can
      // detect Bisaya, Filipino, or English from the audio itself.
      language: input.sourceLanguage,
      agentId: 'jen',
    }),
  });

  const body = (await response.json().catch(() => ({}))) as {
    transcription?: string;
    provider?: string;
    modelRef?: string;
    latencyMs?: number;
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    throw new LiveTranslationError(
      body.error || `Speech recognition failed (${response.status})`,
      body.code || 'STT_FAILED',
      response.status
    );
  }

  const transcription = String(body.transcription || '').trim();
  if (!transcription) {
    throw new LiveTranslationError(
      'No speech was detected in that segment. Try again a little closer to the microphone.',
      'EMPTY_TRANSCRIPT',
      422
    );
  }

  return {
    transcription,
    provider: body.provider || 'speech-recognition',
    modelRef: body.modelRef || body.provider || 'speech-recognition',
    latencyMs: Number(body.latencyMs) || 0,
  };
}

export async function suggestLiveReply(input: {
  original: string;
  translation: string;
  sourceLanguage: LiveSourceLanguage;
  targetLanguage: LiveTranslationLanguage;
  history: LiveSuggestionHistoryTurn[];
}): Promise<LiveReplySuggestion> {
  const response = await fetch('/api/sulti/live-translation/suggest', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({
      original: input.original,
      translation: input.translation,
      sourceLanguage: input.sourceLanguage,
      targetLanguage: input.targetLanguage,
      history: input.history.slice(-6),
    }),
  });

  const body = (await response.json().catch(() => ({}))) as {
    suggestion?: string;
    translation?: string;
    provider?: string;
    model?: string;
    latencyMs?: number;
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    throw new LiveTranslationError(
      body.error || `Reply suggestion failed (${response.status})`,
      body.code || 'SUGGESTION_FAILED',
      response.status
    );
  }

  const suggestion = String(body.suggestion || '').trim();
  if (!suggestion) {
    throw new LiveTranslationError(
      'The reply assistant returned an empty suggestion.',
      'EMPTY_SUGGESTION',
      422
    );
  }

  return {
    suggestion,
    translation: String(body.translation || '').trim() || suggestion,
    provider: body.provider || 'reply-assistant',
    model: body.model || 'reply-assistant',
    latencyMs: Number(body.latencyMs) || 0,
  };
}
