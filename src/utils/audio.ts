// Web Speech API and Audio synthesis utilities for Bisaya speech practice
// Uses ElevenLabs TTS server-side for natural-sounding audio, falls back to Web Speech API
import { authHeaders } from '../services/tokenService';
import { normalizeBisayaForSpeech } from './bisayaSpeech';
import { getPreferredMicDeviceId, microphoneErrorMessage, requestMicStream } from './micDevices';
import { activeVoiceTtsParams } from '../services/voiceConfig';

let activePlayback: HTMLAudioElement | null = null;
let lastMicError: unknown = null;

/** Stops any in-flight TTS playback (ElevenLabs audio or Web Speech fallback). */
export function stopBisayaPlayback(): void {
  if (activePlayback) {
    try {
      activePlayback.pause();
    } catch {
      // ignore
    }
    activePlayback = null;
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

/**
 * Plays a static audio clip (e.g. a pre-rendered community phrase). Shares
 * `activePlayback` with TTS so clips and speech can never overlap.
 */
export async function playAudioUrl(url: string): Promise<void> {
  stopBisayaPlayback();
  const audio = new Audio(url);
  activePlayback = audio;
  return new Promise<void>((resolve) => {
    const finish = () => {
      if (activePlayback === audio) activePlayback = null;
      resolve();
    };
    audio.onended = finish;
    audio.onerror = finish;
    const played = audio.play();
    if (played && typeof played.catch === 'function') {
      played.catch(finish);
    }
  });
}

export async function speakBisaya(
  text: string,
  rate: number = 0.88,
  language: string = 'cebuano',
  agentId?: string | null,
  voiceId?: string
): Promise<void> {
  stopBisayaPlayback();

  // When no coach/agent is specified, speaker buttons follow the user's active
  // voice profile (SultiAI character tone or premade ElevenLabs voice).
  const voice = agentId != null ? { agentId, voiceId } : activeVoiceTtsParams();

  // ElevenLabs multilingual TTS pronounces Bisaya correctly with the raw
  // text, so it stays the primary path for every language.
  // Try ElevenLabs TTS first for natural-sounding audio. The endpoint requires a
  // verified Supabase session, so the bearer token must be attached.
  try {
    const res = await fetch('/api/sulti/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(await authHeaders()),
      },
      body: JSON.stringify({
        text,
        agentId: voice.agentId,
        voiceId: voice.voiceId,
        language,
      }),
    });
    if (!res.ok) throw new Error(`ElevenLabs TTS failed (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activePlayback = audio;
    await new Promise<void>((resolve) => {
      const finish = () => {
        if (activePlayback === audio) activePlayback = null;
        URL.revokeObjectURL(url);
        resolve();
      };
      audio.onended = finish;
      audio.onerror = finish;
      audio.onpause = finish;
      const played = audio.play();
      if (played && typeof played.catch === 'function') {
        played.catch(finish);
      }
    });
    return;
  } catch (e) {
    console.warn('ElevenLabs TTS failed, falling back to Web Speech API:', e);
  }

  return speakViaWebSpeech(text, language, rate);
}

/**
 * Web Speech API playback with a Philippine-locale voice. Exported behavior is
 * shared by speakBisaya's fallback and its Filipino-first path.
 */
export async function speakViaWebSpeech(
  text: string,
  language: string,
  rate: number
): Promise<void> {
  if (!('speechSynthesis' in window)) {
    console.warn('Speech synthesis not supported in this browser');
    return;
  }

  stopBisayaPlayback(); // Cancel any ongoing speech

  const utterance = new SpeechSynthesisUtterance(normalizeBisayaForSpeech(text, language));

  // Cebuano/Bisaya has no dedicated browser voice; Filipino (fil-PH / tl-PH)
  // is the closest natural match and keeps the accent regional instead of
  // whatever en-US voice the browser would otherwise default to.
  const isEnglish = language.toLowerCase() === 'english';
  utterance.lang = isEnglish ? 'en-PH' : 'fil-PH';
  utterance.rate = rate; // Support normal or slower audio for learners
  utterance.pitch = 1.0;

  const voices = await getSpeechVoices();
  const langOf = (v: SpeechSynthesisVoice) => v.lang.toLowerCase();
  const preferredVoice = isEnglish
    ? voices.find((v) => langOf(v) === 'en-ph' || langOf(v).startsWith('en-ph')) ||
      voices.find((v) => langOf(v).startsWith('en'))
    : voices.find((v) => langOf(v) === 'fil-ph') ||
      voices.find((v) => langOf(v) === 'tl-ph') ||
      voices.find((v) => langOf(v).startsWith('fil') || langOf(v).startsWith('tl')) ||
      voices.find((v) => langOf(v) === 'en-ph' || langOf(v).startsWith('en-ph'));

  if (preferredVoice) {
    utterance.voice = preferredVoice;
    // Keep utterance.lang aligned with the chosen voice so engines that
    // ignore `voice` still land on a Philippine locale.
    utterance.lang = preferredVoice.lang || utterance.lang;
  }

  // Speak and wait for completion
  return new Promise<void>((resolve) => {
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * `getVoices()` is empty until the engine finishes loading its voice list.
 * Wait for `voiceschanged` once so the Filipino voice isn't missed on the
 * first playback after page load.
 */
function getSpeechVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const available = synth.getVoices();
    if (available.length > 0) {
      resolve(available);
      return;
    }
    let settled = false;
    const done = (voices: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      synth.onvoiceschanged = null;
      resolve(voices.length ? voices : synth.getVoices());
    };
    const onChanged = () => done(synth.getVoices());
    // SpeechSynthesis is not a consistent EventTarget across browsers.
    synth.onvoiceschanged = onChanged;
    // Some browsers never fire voiceschanged; don't hang playback forever.
    window.setTimeout(() => done(synth.getVoices()), 400);
  });
}

// Browser speech recognition interface
export interface SpeechRecognitionResult {
  transcript: string;
  confidence: number;
}

// MediaRecorder Audio Recorder for Whisper / Gemini Audio transcription
export interface AudioRecorderController {
  stop: () => Promise<{ base64Audio: string; mimeType: string }>;
  cancel: () => void;
}

/** Learner-facing explanation when the browser cannot open the microphone. */
export function microphoneUnavailableMessage(): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Microphone access needs a secure connection. Open the app over HTTPS (or localhost), then try again.';
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'This browser does not support microphone recording. Please use an updated Chrome, Edge, Safari, or Firefox browser.';
  }
  if (typeof MediaRecorder === 'undefined') {
    return 'This browser cannot record audio. Please update your browser and try again.';
  }
  if (lastMicError) {
    return microphoneErrorMessage(lastMicError);
  }
  return 'Microphone access was blocked. Allow microphone permission in your browser settings, then try again.';
}

export async function startAudioRecording(
  deviceId?: string
): Promise<AudioRecorderController | null> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    console.warn('getUserMedia not supported in this environment');
    return null;
  }

  try {
    const stream = await requestMicStream(deviceId || getPreferredMicDeviceId() || undefined);
    lastMicError = null;
    const mimeType = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : 'audio/ogg';

    const mediaRecorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    mediaRecorder.start(100);

    return {
      stop: () => {
        return new Promise<{ base64Audio: string; mimeType: string }>((resolve) => {
          mediaRecorder.onstop = () => {
            // Stop all audio tracks
            stream.getTracks().forEach((track) => track.stop());
            const blob = new Blob(chunks, { type: mimeType });
            const reader = new FileReader();
            reader.onloadend = () => {
              const dataUrl = reader.result as string;
              const base64Audio = dataUrl.split(',')[1] || '';
              resolve({ base64Audio, mimeType });
            };
            reader.readAsDataURL(blob);
          };
          mediaRecorder.stop();
        });
      },
      cancel: () => {
        try {
          stream.getTracks().forEach((track) => track.stop());
          if (mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
          }
        } catch {
          // ignore
        }
      },
    };
  } catch (err) {
    lastMicError = err;
    console.warn('Failed to start microphone stream:', err);
    return null;
  }
}

/** Reusable microphone recorder for turn-taking voice conversations.
 * One `getUserMedia` stream is opened for the whole session and a new
 * MediaRecorder is started per learner turn, so the browser does not show a new
 * permission prompt / mic hand-off on every turn. The live `getLevel()` reading
 * (RMS of the time-domain signal) drives client-side voice activity detection.
 */
export interface VoiceLoopRecorder {
  startTurn: () => boolean;
  stopTurn: () => Promise<{ base64Audio: string; mimeType: string } | null>;
  getLevel: () => number;
  dispose: () => void;
}

export async function createVoiceLoopRecorder(
  deviceId?: string
): Promise<VoiceLoopRecorder | null> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    console.warn('getUserMedia not supported in this environment');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await requestMicStream(deviceId || getPreferredMicDeviceId() || undefined);
    lastMicError = null;
  } catch (err) {
    lastMicError = err;
    console.warn('Microphone access failed:', err);
    return null;
  }

  const supportsType = (type: string): boolean => {
    try {
      return (
        typeof MediaRecorder !== 'undefined' &&
        typeof MediaRecorder.isTypeSupported === 'function' &&
        MediaRecorder.isTypeSupported(type)
      );
    } catch {
      return false;
    }
  };

  const mimeType = supportsType('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : supportsType('audio/webm')
      ? 'audio/webm'
      : supportsType('audio/mp4')
        ? 'audio/mp4'
        : '';

  // Optional level metering. If Web Audio is unavailable the conversation still
  // works; the caller falls back to tap-to-finish.
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let timeData: Uint8Array<ArrayBuffer> | null = null;
  try {
    const AudioCtxCtor: typeof AudioContext | undefined =
      (window as any).AudioContext || (window as any).webkitAudioContext;
    if (AudioCtxCtor) {
      audioCtx = new AudioCtxCtor();
      const source = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined);
    }
  } catch {
    analyser = null;
    timeData = null;
  }

  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];

  const getLevel = (): number => {
    if (!analyser || !timeData) return 0;
    try {
      analyser.getByteTimeDomainData(timeData);
      let sum = 0;
      for (let i = 0; i < timeData.length; i += 1) {
        const v = (timeData[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / timeData.length);
    } catch {
      return 0;
    }
  };

  const startTurn = (): boolean => {
    if (recorder) {
      if (recorder.state === 'inactive') {
        recorder = null;
      } else {
        return true;
      }
    }
    if (typeof MediaRecorder === 'undefined') return false;
    try {
      chunks = [];
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };
      recorder.start(150);
      return true;
    } catch (err) {
      console.warn('Could not start recorder:', err);
      recorder = null;
      return false;
    }
  };

  // Calling `stopTurn` twice while `MediaRecorder.stop()` is settling used to
  // overwrite the first `onstop` handler and leave the first promise pending
  // forever. Return the same in-flight promise instead so pause/stop and the
  // automatic turn finisher can safely race.
  let stopInFlight: Promise<{ base64Audio: string; mimeType: string } | null> | null = null;

  const stopTurn = (): Promise<{ base64Audio: string; mimeType: string } | null> => {
    if (stopInFlight) return stopInFlight;
    const current = recorder;
    if (!current) return Promise.resolve(null);

    const promise = new Promise<{ base64Audio: string; mimeType: string } | null>((resolve) => {
      const finish = () => {
        recorder = null;
        const captured = chunks;
        chunks = [];
        if (!captured.length) {
          resolve(null);
          return;
        }
        const blob = new Blob(captured, { type: current.mimeType || mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const base64Audio = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
          resolve(
            base64Audio
              ? { base64Audio, mimeType: current.mimeType || mimeType || 'audio/webm' }
              : null
          );
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      };

      current.onstop = finish;
      try {
        current.stop();
      } catch {
        finish();
      }
    });

    stopInFlight = promise;
    void promise.finally(() => {
      if (stopInFlight === promise) stopInFlight = null;
    });
    return promise;
  };

  const dispose = () => {
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } catch {
      // ignore
    }
    recorder = null;
    chunks = [];
    stream.getTracks().forEach((track) => track.stop());
    if (audioCtx) {
      try {
        void audioCtx.close();
      } catch {
        // ignore
      }
    }
    analyser = null;
    timeData = null;
  };

  return { startTurn, stopTurn, getLevel, dispose };
}

export function startSpeechRecognition(
  onResult: (result: string) => void,
  onError: (err: string) => void,
  onEnd: () => void
): { stop: () => void } | null {
  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRecognition) {
    onError(
      'Speech recognition is not supported in this browser. You can type or tap the quick phrases.'
    );
    return null;
  }

  try {
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'fil-PH'; // Closest native phoneme model for Philippine languages

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      onResult(transcript);
    };

    recognition.onerror = (event: any) => {
      onError(event.error || 'Speech capture failed');
    };

    recognition.onend = () => {
      onEnd();
    };

    recognition.start();

    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      },
    };
  } catch (err: any) {
    onError(err.message || 'Microphone access denied');
    return null;
  }
}
