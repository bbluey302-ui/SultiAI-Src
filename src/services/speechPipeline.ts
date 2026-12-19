// Shared speech pipeline — the single client-side source of truth for
// speech-to-text and text-to-speech. Live Translation and the Voice Agent
// session both run on these helpers so recognition accuracy, language
// handling, and playback behavior stay identical.
//
// STT: POST /api/sulti/transcribe-audio → Groq Whisper (primary) with
// ElevenLabs Scribe fallback. 'auto' (or Cebuano, which Whisper cannot hint)
// lets the recognizer detect Bisaya / Filipino / English from the audio.
// TTS: POST /api/sulti/tts → ElevenLabs, with a browser-speech fallback.

import { authHeaders } from './tokenService';
import { speakViaWebSpeech } from '../utils/audio';

export class SpeechPipelineError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = 'SPEECH_FAILED') {
    super(message);
    this.name = 'SpeechPipelineError';
    this.status = status;
    this.code = code;
  }
}

export interface TranscribedClip {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
}

interface SpeechRequestOptions {
  signal?: AbortSignal;
  /** Hard timeout for the fetch itself. Default 25s for STT, 15s for TTS. */
  timeoutMs?: number;
}

function linkAbortSignal(controller: AbortController, signal?: AbortSignal) {
  if (!signal) return () => undefined;
  if (signal.aborted) {
    controller.abort();
    return () => undefined;
  }
  const onAbort = () => controller.abort();
  signal.addEventListener('abort', onAbort);
  return () => signal.removeEventListener('abort', onAbort);
}

async function readErrorBody(response: Response): Promise<{ error?: string; code?: string }> {
  return response.json().catch(() => ({})) as Promise<{ error?: string; code?: string }>;
}

/**
 * Transcribe one recorded clip. `language` accepts 'auto', 'cebuano',
 * 'filipino', 'english', or any catalog id — values Whisper cannot hint are
 * auto-detected server-side.
 */
export async function transcribeAudioClip(
  input: SpeechRequestOptions & {
    audioBase64: string;
    mimeType: string;
    language?: string;
    agentId?: string;
  }
): Promise<TranscribedClip> {
  const timeoutMs = input.timeoutMs ?? 25_000;
  const controller = new AbortController();
  const unlink = linkAbortSignal(controller, input.signal);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/api/sulti/transcribe-audio', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      signal: controller.signal,
      body: JSON.stringify({
        audioBase64: input.audioBase64,
        mimeType: input.mimeType || 'audio/webm',
        language: input.language || 'auto',
        agentId: input.agentId || 'jen',
      }),
    });

    if (!response.ok) {
      const body = await readErrorBody(response);
      throw new SpeechPipelineError(
        body.error || `Speech recognition failed (${response.status})`,
        response.status,
        body.code || 'STT_FAILED'
      );
    }

    const body = (await response.json().catch(() => ({}))) as {
      transcription?: string;
      text?: string;
      provider?: string;
      model?: string;
      latencyMs?: number;
    };
    const text = String(body.transcription || body.text || '').trim();
    // Server flagged the clip as silence/noise (hallucination filtered):
    // return an empty transcript so callers skip the turn silently instead
    // of surfacing an error for every background-noise segment.
    if (!text && (body as { noSpeech?: boolean }).noSpeech) {
      return {
        text: '',
        provider: body.provider || 'speech-recognition',
        model: body.model || body.provider || 'speech-recognition',
        latencyMs: Number(body.latencyMs) || 0,
      };
    }
    if (!text) {
      throw new SpeechPipelineError(
        'No speech was detected in that clip. Try again a little closer to the microphone.',
        422,
        'EMPTY_TRANSCRIPT'
      );
    }
    return {
      text,
      provider: body.provider || 'speech-recognition',
      model: body.model || body.provider || 'speech-recognition',
      latencyMs: Number(body.latencyMs) || 0,
    };
  } catch (err) {
    if (err instanceof SpeechPipelineError) throw err;
    throw new SpeechPipelineError(
      err instanceof Error ? err.message : 'Speech recognition failed',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

/** Fetch synthesized speech audio (MP3) from the shared TTS endpoint. */
export async function fetchSpeechAudio(
  input: SpeechRequestOptions & {
    text: string;
    agentId?: string;
    language?: string;
  }
): Promise<Blob> {
  const timeoutMs = input.timeoutMs ?? 15_000;
  const controller = new AbortController();
  const unlink = linkAbortSignal(controller, input.signal);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/api/sulti/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      signal: controller.signal,
      body: JSON.stringify({
        text: input.text,
        agentId: input.agentId || 'jen',
        language: input.language || 'cebuano',
      }),
    });

    if (!response.ok) {
      const body = await readErrorBody(response);
      throw new SpeechPipelineError(
        body.error || `Text-to-speech failed (${response.status})`,
        response.status,
        body.code || 'TTS_FAILED'
      );
    }
    return await response.blob();
  } catch (err) {
    if (err instanceof SpeechPipelineError) throw err;
    throw new SpeechPipelineError(
      err instanceof Error ? err.message : 'Text-to-speech failed',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

export interface PlayAudioBlobOptions {
  /** Polled every ~100ms; return true to stop playback early (skip/barge-in). */
  shouldInterrupt?: () => boolean;
  /** Hard cap so a stalled audio element can never freeze a session. */
  maxMs?: number;
}

/**
 * Play an audio blob to completion. Resolves on ended/error/interrupt/cap —
 * never rejects — and always pauses the element and revokes the object URL.
 */
export async function playAudioBlob(blob: Blob, options: PlayAudioBlobOptions = {}): Promise<void> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  const maxMs = options.maxMs ?? 30_000;
  let pollTimer: number | undefined;
  let maxTimer: number | undefined;
  try {
    await new Promise<void>((resolve) => {
      const finish = () => {
        if (pollTimer !== undefined) window.clearInterval(pollTimer);
        if (maxTimer !== undefined) window.clearTimeout(maxTimer);
        resolve();
      };
      audio.onended = finish;
      audio.onerror = finish;
      if (options.shouldInterrupt) {
        pollTimer = window.setInterval(() => {
          if (options.shouldInterrupt?.()) finish();
        }, 100);
      }
      maxTimer = window.setTimeout(finish, maxMs);
      void audio.play().catch(finish);
    });
  } finally {
    try {
      audio.pause();
    } catch {
      // ignore
    }
    URL.revokeObjectURL(url);
  }
}

export interface SpeakSpeechOptions {
  text: string;
  agentId?: string;
  /** TTS language hint; also selects the browser fallback voice locale. */
  language?: string;
  /** Playback rate for the browser-speech fallback. */
  rate?: number;
  /** Return true to interrupt playback early (skip intro / barge-in / stop). */
  shouldInterrupt?: () => boolean;
  fetchTimeoutMs?: number;
  /** Playback cap in ms. Default 30s. */
  maxMs?: number;
  /** Fall back to browser speech when server TTS fails. Default true. */
  fallbackToBrowser?: boolean;
  /**
   * Inspect a failure before the fallback runs. Return true when the caller
   * handled it (e.g. end the session on 402/401) — fallback is then skipped.
   */
  onError?: (error: SpeechPipelineError) => boolean;
}

/**
 * Speak a line through the shared pipeline: ElevenLabs TTS first, browser
 * speech as fallback. This is the single entry point both Live Translation
 * and the Voice Agent session use for voice output.
 */
export async function speakSpeech(options: SpeakSpeechOptions): Promise<void> {
  const maxMs = options.maxMs ?? 30_000;
  try {
    const blob = await fetchSpeechAudio({
      text: options.text,
      agentId: options.agentId,
      language: options.language,
      timeoutMs: options.fetchTimeoutMs,
    });
    await playAudioBlob(blob, {
      shouldInterrupt: options.shouldInterrupt,
      maxMs,
    });
    return;
  } catch (err) {
    const speechError =
      err instanceof SpeechPipelineError
        ? err
        : new SpeechPipelineError(
            err instanceof Error ? err.message : 'Speech playback failed',
            0,
            'UNKNOWN'
          );
    if (options.onError?.(speechError)) return;
    if (options.fallbackToBrowser === false) throw speechError;
    console.warn('Server TTS unavailable, using browser speech:', speechError);
  }

  // Browser-speech fallback — same voice selection rules as speakBisaya.
  const fallback = speakViaWebSpeech(
    options.text,
    options.language || 'cebuano',
    options.rate ?? 0.9
  );
  if (!options.shouldInterrupt) {
    await fallback;
    return;
  }
  let pollTimer: number | undefined;
  try {
    await Promise.race([
      fallback,
      new Promise<void>((resolve) => {
        pollTimer = window.setInterval(() => {
          if (options.shouldInterrupt?.()) resolve();
        }, 100);
      }),
      new Promise<void>((resolve) => window.setTimeout(resolve, maxMs)),
    ]);
  } finally {
    if (pollTimer !== undefined) window.clearInterval(pollTimer);
  }
  // An interrupted fallback must not keep talking after barge-in/skip.
  if (options.shouldInterrupt()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
