// Speech-to-text for pronunciation scoring and dialogue evaluation.
//
// Primary path: Groq Whisper (`whisper-large-v3`). Fallback: ElevenLabs Scribe
// (already used by the live voice session). No canned transcript is returned.
// If both providers fail the caller receives an error and must ask the learner
// to try again instead of awarding a score for audio that was never heard.

import { AGENT_IDS, isElevenLabsConfigured, transcribeAudio, type AgentId } from './ai';

export type SpeechProvider = 'groq-whisper' | 'elevenlabs-scribe';

export interface SpeechTranscription {
  text: string;
  provider: SpeechProvider;
  model: string;
  latencyMs: number;
}

export class SpeechTranscriptionError extends Error {
  code: 'NO_AUDIO' | 'NOT_CONFIGURED' | 'PROVIDER_FAILED' | 'EMPTY_TRANSCRIPT';
  status: number;

  constructor(message: string, code: SpeechTranscriptionError['code'], status = 502) {
    super(message);
    this.name = 'SpeechTranscriptionError';
    this.code = code;
    this.status = status;
  }
}

export function isGroqWhisperConfigured(): boolean {
  return Boolean((process.env.GROQ_API_KEY || '').trim());
}

export function isSpeechTranscriptionConfigured(): boolean {
  return isGroqWhisperConfigured() || isElevenLabsConfigured();
}

function groqLanguage(language: string | undefined): string | null {
  const value = String(language || '').toLowerCase();
  if (value === 'filipino' || value === 'tagalog' || value === 'fil') return 'tl';
  if (value === 'english' || value === 'en') return 'en';
  // Whisper has no Cebuano ISO-639-1 code; auto-detect and supply a prompt.
  return null;
}

function extensionFor(mimeType: string): string {
  if (mimeType.includes('wav')) return 'wav';
  if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a';
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
}

function normalizeAgentId(agentId: string | undefined): AgentId {
  return AGENT_IDS.includes(agentId as AgentId) ? (agentId as AgentId) : 'jen';
}

async function transcribeWithGroq(
  audio: Buffer,
  mimeType: string,
  language: string | undefined
): Promise<SpeechTranscription> {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    throw new SpeechTranscriptionError('Groq Whisper is not configured', 'NOT_CONFIGURED', 503);
  }

  const baseUrl = (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
  const model = (process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3').trim();
  const startedAt = Date.now();

  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)], { type: mimeType || 'audio/webm' }), `speech.${extensionFor(mimeType)}`);
  form.append('model', model);
  form.append('response_format', 'json');
  form.append('temperature', '0');
  // A short prompt biases proper nouns and common Bisaya particles without
  // replacing the acoustic decision.
  form.append(
    'prompt',
    'Cebuano/Bisaya and Filipino/Tagalog conversation. Common words: maayong, buntag, kumusta, salamat, palihog, tagpila, puyde, gamay, plete, sakayan, lugar, baktason, asa, unsa, kaayo, hinog, nang, bay, nalipay. Keep proper nouns as spoken.'
  );
  const lang = groqLanguage(language);
  if (lang) form.append('language', lang);

  const response = await fetch(`${baseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new SpeechTranscriptionError(
      `Groq Whisper ${response.status}: ${(body || response.statusText).slice(0, 200)}`,
      'PROVIDER_FAILED',
      response.status
    );
  }

  const data = (await response.json()) as { text?: string };
  const text = (data.text || '').trim();
  if (!text) {
    throw new SpeechTranscriptionError('Whisper returned an empty transcript', 'EMPTY_TRANSCRIPT');
  }

  return {
    text,
    provider: 'groq-whisper',
    model,
    latencyMs: Date.now() - startedAt,
  };
}

async function transcribeWithElevenLabs(
  audio: Buffer,
  mimeType: string,
  language: string | undefined,
  agentId: AgentId
): Promise<SpeechTranscription> {
  if (!isElevenLabsConfigured()) {
    throw new SpeechTranscriptionError('ElevenLabs Scribe is not configured', 'NOT_CONFIGURED', 503);
  }
  const startedAt = Date.now();
  const result = await transcribeAudio(audio, mimeType, agentId, language);
  const text = (result.text || '').trim();
  if (!text) {
    throw new SpeechTranscriptionError('Scribe returned an empty transcript', 'EMPTY_TRANSCRIPT');
  }
  return {
    text,
    provider: 'elevenlabs-scribe',
    model: (process.env.ELEVENLABS_STT_MODEL || 'scribe_v1').trim(),
    latencyMs: Date.now() - startedAt,
  };
}

/**
 * Transcribe a base64 audio payload. Groq Whisper is tried first; Scribe is a
 * genuine fallback, not a simulated result.
 */
export async function transcribeSpeech(
  audioBase64: string,
  options: {
    mimeType?: string;
    language?: string;
    agentId?: string;
  } = {}
): Promise<SpeechTranscription> {
  const audio = Buffer.from(String(audioBase64 || ''), 'base64');
  if (!audio.length) {
    throw new SpeechTranscriptionError('Audio recording is required', 'NO_AUDIO', 400);
  }

  const mimeType = options.mimeType || 'audio/webm';
  const language = options.language;
  const agentId = normalizeAgentId(options.agentId);
  const failures: string[] = [];

  if (isGroqWhisperConfigured()) {
    try {
      return await transcribeWithGroq(audio, mimeType, language);
    } catch (error: any) {
      failures.push(error?.message || 'Groq Whisper failed');
    }
  }

  if (isElevenLabsConfigured()) {
    try {
      return await transcribeWithElevenLabs(audio, mimeType, language, agentId);
    } catch (error: any) {
      failures.push(error?.message || 'ElevenLabs Scribe failed');
    }
  }

  throw new SpeechTranscriptionError(
    failures.length
      ? `Speech recognition failed: ${failures.join(' | ')}`
      : 'No speech-recognition provider is configured',
    'PROVIDER_FAILED'
  );
}
