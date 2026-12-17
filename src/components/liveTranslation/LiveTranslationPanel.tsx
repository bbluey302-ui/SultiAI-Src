import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  ChevronDown,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  createVoiceLoopRecorder,
  microphoneUnavailableMessage,
  type VoiceLoopRecorder,
} from '../../utils/audio';
import { translateLearnerText } from '../../services/learnerContentService';
import { getLanguageById, type LanguageCatalogEntry } from '../../data/languageCatalog';
import { LanguageSelectorModal } from '../sulti/LanguageSelectorModal';
import { MicDeviceSelector } from '../shared/MicDeviceSelector';
import { authHeaders } from '../../services/tokenService';
import {
  LiveTranslationError,
  suggestLiveReply,
  transcribeLiveAudio,
  type LiveSourceLanguage,
} from '../../services/liveTranslationService';
import { sounds } from '../../utils/soundEffects';

type Speaker = 'A' | 'B';
type ListenerState = 'idle' | 'starting' | 'listening' | 'processing' | 'speaking' | 'paused';

interface ReplySuggestion {
  text: string;
  gloss: string;
  provider: string;
  model: string;
}

interface LiveTurn {
  id: string;
  speaker: Speaker;
  original: string;
  translated: string;
  targetLanguage: LiveTranslationLanguage;
  detectedLanguage: string | null;
  meaning: string;
  notes: string;
  provider: string;
  createdAt: string;
  suggestion: ReplySuggestion | null;
  suggestionStatus: 'idle' | 'loading' | 'ready' | 'error';
  suggestionError?: string;
}

interface LiveTranslationPanelProps {
  embedded?: boolean;
  onClose?: () => void;
  /** Language pair restored when the panel is reopened from the Sulti hub. */
  initialSourceLanguage?: LiveSourceLanguage;
  initialTargetLanguage?: LiveTranslationLanguage;
  onLanguagePairChange?: (pair: {
    source: LiveSourceLanguage;
    target: LiveTranslationLanguage;
  }) => void;
}

type LiveTranslationLanguage = string;

const RECENT_STORAGE_KEY = 'sultiai_translator_recent_langs';

function loadRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((id): id is string => typeof id === 'string' && Boolean(getLanguageById(id)))
          .slice(0, 6);
      }
    }
  } catch {
    // ignore
  }
  return ['english', 'cebuano', 'filipino'];
}

const VAD_THRESHOLD = 0.02;
const SILENCE_MS = 900;
const NO_SPEECH_MS = 8000;
const MAX_TURN_MS = 15000;

const STATUS_COPY: Record<ListenerState, { title: string; detail: string }> = {
  idle: {
    title: 'Ready to translate',
    detail: 'Press Start, then speak naturally. Sulti sends each complete segment for recognition.',
  },
  starting: {
    title: 'Opening microphone…',
    detail: 'Allow microphone access in your browser if prompted.',
  },
  listening: {
    title: 'Listening…',
    detail: 'Speak, then pause. The segment is sent when you stop talking.',
  },
  processing: {
    title: 'Recognizing and translating…',
    detail: 'Whisper/Scribe transcribes the segment, then Sulti translates it.',
  },
  speaking: {
    title: 'Playing the translation…',
    detail: 'Listening pauses while the translated audio plays.',
  },
  paused: {
    title: 'Paused',
    detail: 'Resume when you are ready for the next speaker.',
  },
};

const formatElapsed = (seconds: number) => {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};

const friendlyError = (error: unknown): string => {
  const status =
    error instanceof LiveTranslationError
      ? error.status
      : typeof (error as { status?: unknown })?.status === 'number'
        ? Number((error as { status?: number }).status)
        : 0;
  const message =
    error instanceof Error && error.message ? error.message : 'Live translation failed.';

  if (status === 401) return 'Your session expired. Sign in again, then restart Live Translation.';
  if (status === 402) return 'You ran out of AI tokens. Top up your tokens, then try again.';
  if (status === 429) return 'Too many requests. Wait a moment, then resume listening.';
  if (status === 503) return 'A speech or translation provider is not configured right now.';
  if (status >= 500) {
    return 'The speech or translation service had a problem. Wait a moment, then try again.';
  }
  if (error instanceof TypeError || /failed to fetch|network/i.test(message)) {
    return 'Network connection lost. Check your internet connection, then resume listening.';
  }
  if (/microphone|permission|notallowed|denied/i.test(message)) {
    return microphoneUnavailableMessage();
  }
  return message;
};

export const LiveTranslationPanel: React.FC<LiveTranslationPanelProps> = ({
  embedded = false,
  onClose,
  initialSourceLanguage,
  initialTargetLanguage,
  onLanguagePairChange,
}) => {
  // The learning direction is English → Cebuano/Bisaya by default. Automatic
  // detection is available, but it is opt-in so the selected direction is
  // always obvious before the first recording.
  const [sourceLanguage, setSourceLanguage] = useState<LiveSourceLanguage>(
    initialSourceLanguage && initialSourceLanguage !== 'auto' ? initialSourceLanguage : 'english'
  );
  const [targetLanguage, setTargetLanguage] = useState<LiveTranslationLanguage>(
    initialTargetLanguage ?? 'cebuano'
  );
  const [autoDetect, setAutoDetect] = useState(initialSourceLanguage === 'auto');
  const [selectorTarget, setSelectorTarget] = useState<'source' | 'target' | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>(loadRecentIds);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [suggestReplies, setSuggestReplies] = useState(true);
  const [speaker, setSpeaker] = useState<Speaker>('A');
  const [listenerState, setListenerState] = useState<ListenerState>('idle');
  const [sessionActive, setSessionActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<VoiceLoopRecorder | null>(null);
  const vadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsResolveRef = useRef<(() => void) | null>(null);
  const sessionActiveRef = useRef(false);
  const listeningRef = useRef(false);
  const activeTurnRef = useRef(false);
  const finishingRef = useRef(false);
  const openingMicRef = useRef(false);
  const hasSpeechRef = useRef(false);
  const startedAtRef = useRef(0);
  const lastSpeechAtRef = useRef(0);
  const sourceRef = useRef<LiveSourceLanguage>('english');
  const targetRef = useRef<LiveTranslationLanguage>('cebuano');
  const ttsEnabledRef = useRef(true);
  const suggestRepliesRef = useRef(true);
  const speakerRef = useRef<Speaker>('A');
  const turnsRef = useRef<LiveTurn[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    sourceRef.current = autoDetect
      ? 'auto'
      : sourceLanguage === 'auto'
        ? 'cebuano'
        : sourceLanguage;
  }, [autoDetect, sourceLanguage]);

  useEffect(() => {
    targetRef.current = targetLanguage;
  }, [targetLanguage]);

  useEffect(() => {
    onLanguagePairChange?.({
      source: autoDetect ? 'auto' : sourceLanguage,
      target: targetLanguage,
    });
  }, [autoDetect, sourceLanguage, targetLanguage, onLanguagePairChange]);

  useEffect(() => {
    ttsEnabledRef.current = ttsEnabled;
  }, [ttsEnabled]);

  useEffect(() => {
    suggestRepliesRef.current = suggestReplies;
  }, [suggestReplies]);

  useEffect(() => {
    speakerRef.current = speaker;
  }, [speaker]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    if (!sessionActive) return;
    const timer = window.setInterval(() => setElapsedSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [sessionActive]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns.length]);

  const stopVad = () => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
  };

  const stopTts = () => {
    // Resolve any playback promise that is waiting so the session can settle.
    ttsResolveRef.current?.();
    ttsResolveRef.current = null;
    const audio = ttsAudioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.src = '';
      } catch {
        // ignore
      }
      ttsAudioRef.current = null;
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  };

  const playTranslation = async (
    text: string,
    language: LiveTranslationLanguage,
    options: { auto?: boolean; abortOnStop?: boolean } = {}
  ) => {
    // The TTS toggle controls automatic playback. Tapping a play button always
    // plays the line, even when automatic speech is turned off.
    if (options.auto && !ttsEnabledRef.current) return;
    const aborted = () => Boolean(options.abortOnStop) && !sessionActiveRef.current;
    try {
      const response = await fetch('/api/sulti/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await authHeaders()),
        },
        body: JSON.stringify({ text, agentId: 'jen', language }),
      });
      if (!response.ok) {
        throw new Error(`Text-to-speech failed (${response.status})`);
      }
      const blob = await response.blob();
      if (aborted()) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      ttsAudioRef.current = audio;
      await new Promise<void>((resolve) => {
        let settled = false;
        let timer: number | undefined;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (timer) window.clearTimeout(timer);
          if (ttsResolveRef.current === finish) ttsResolveRef.current = null;
          URL.revokeObjectURL(url);
          if (ttsAudioRef.current === audio) ttsAudioRef.current = null;
          resolve();
        };
        ttsResolveRef.current = finish;
        // Guard against an audio element that never fires ended/error.
        timer = window.setTimeout(() => {
          try {
            audio.pause();
          } catch {
            // ignore
          }
          finish();
        }, 30000);
        audio.onended = finish;
        audio.onerror = finish;
        const played = audio.play();
        if (played && typeof played.catch === 'function') played.catch(finish);
      });
    } catch (ttsError) {
      console.warn('Translated speech playback failed:', ttsError);
      if (aborted()) return;
      if (ttsEnabledRef.current && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.92;
        utterance.lang =
          language === 'english' ? 'en-US' : language === 'filipino' ? 'fil-PH' : 'fil-PH';
        await new Promise<void>((resolve) => {
          let settled = false;
          let timer: number | undefined;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (timer) window.clearTimeout(timer);
            if (ttsResolveRef.current === finish) ttsResolveRef.current = null;
            resolve();
          };
          ttsResolveRef.current = finish;
          timer = window.setTimeout(finish, 30000);
          utterance.onend = finish;
          utterance.onerror = finish;
          window.speechSynthesis.speak(utterance);
        });
      }
    }
  };

  const restartListening = () => {
    if (sessionActiveRef.current && listeningRef.current) {
      void beginListening();
    }
  };

  const updateTurn = (turnId: string, patch: Partial<LiveTurn>) => {
    setTurns((previous) =>
      previous.map((turn) => (turn.id === turnId ? { ...turn, ...patch } : turn))
    );
  };

  const generateSuggestion = async (
    turnId: string,
    input: {
      original: string;
      translation: string;
      sourceLanguage: LiveSourceLanguage;
      targetLanguage: LiveTranslationLanguage;
      history: Array<{ original: string; translated: string }>;
    }
  ) => {
    updateTurn(turnId, { suggestionStatus: 'loading', suggestionError: undefined });
    try {
      const result = await suggestLiveReply(input);
      updateTurn(turnId, {
        suggestion: {
          text: result.suggestion,
          gloss: result.translation,
          provider: result.provider,
          model: result.model,
        },
        suggestionStatus: 'ready',
      });
    } catch (err) {
      updateTurn(turnId, {
        suggestionStatus: 'error',
        suggestionError: friendlyError(err),
      });
    }
  };

  async function handleSegment(segment: { base64Audio: string; mimeType: string }) {
    setListenerState('processing');
    setError(null);
    // Snapshot the language pair for this turn so changing the selectors while
    // a segment is in flight cannot translate/speak it in the wrong language.
    const turnSource = sourceRef.current;
    const turnTarget = targetRef.current;
    try {
      const transcription = await transcribeLiveAudio({
        audioBase64: segment.base64Audio,
        mimeType: segment.mimeType,
        sourceLanguage: turnSource,
      });

      // The learner may have pressed Stop while recognition was running.
      if (!sessionActiveRef.current) return;

      const result = await translateLearnerText({
        text: transcription.transcription,
        sourceLanguage: turnSource,
        targetLanguage: turnTarget,
      });

      if (!sessionActiveRef.current) return;

      const detected = result.detectedSourceLanguage || (turnSource === 'auto' ? null : turnSource);
      const turnSpeaker = speakerRef.current;
      const wantsSuggestion = suggestRepliesRef.current;
      const turn: LiveTurn = {
        id: `live_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        speaker: turnSpeaker,
        original: transcription.transcription,
        translated: result.translation,
        targetLanguage: turnTarget,
        detectedLanguage: detected,
        meaning: result.literalMeaning || '',
        notes: result.notes || '',
        provider: `${transcription.provider} → ${result.provider}/${result.model}`,
        createdAt: new Date().toISOString(),
        suggestion: null,
        suggestionStatus: wantsSuggestion ? 'loading' : 'idle',
      };

      setTurns((previous) => [...previous, turn]);
      sounds.playCorrect();

      if (wantsSuggestion) {
        const history = turnsRef.current.slice(-6).map((previousTurn) => ({
          original: previousTurn.original,
          translated: previousTurn.translated,
        }));
        void generateSuggestion(turn.id, {
          original: turn.original,
          translation: turn.translated,
          sourceLanguage: detected || (turnSource === 'auto' ? 'auto' : turnSource),
          targetLanguage: turnTarget,
          history,
        });
      }

      const nextSpeaker: Speaker = turnSpeaker === 'A' ? 'B' : 'A';
      speakerRef.current = nextSpeaker;
      setSpeaker(nextSpeaker);

      if (ttsEnabledRef.current) {
        setListenerState('speaking');
        await playTranslation(result.translation, turnTarget, { auto: true, abortOnStop: true });
      }
    } catch (err) {
      setError(friendlyError(err));
      sounds.playWrong();
    } finally {
      restartListening();
    }
  }

  async function finishTurn() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    stopVad();

    const segment = await recorderRef.current?.stopTurn();
    activeTurnRef.current = false;

    // Pause/Stop may have been pressed while the recorder was settling. Drop
    // this segment instead of translating after the learner asked to stop.
    if (!sessionActiveRef.current || !listeningRef.current) {
      finishingRef.current = false;
      return;
    }

    if (!segment) {
      finishingRef.current = false;
      restartListening();
      return;
    }

    finishingRef.current = false;
    await handleSegment(segment);
  }

  async function beginListening() {
    if (!sessionActiveRef.current || !listeningRef.current) return;
    if (finishingRef.current || activeTurnRef.current) return;

    if (!recorderRef.current) {
      if (openingMicRef.current) return;
      openingMicRef.current = true;
      setListenerState('starting');
      try {
        const recorder = await createVoiceLoopRecorder();
        if (!recorder) {
          if (!sessionActiveRef.current || !listeningRef.current) return;
          listeningRef.current = false;
          setListenerState('paused');
          setError(microphoneUnavailableMessage());
          return;
        }
        // Stop/Pause may have been pressed while the permission prompt was open.
        if (!sessionActiveRef.current || !listeningRef.current) {
          recorder.dispose();
          return;
        }
        if (recorderRef.current) {
          recorder.dispose();
        } else {
          recorderRef.current = recorder;
        }
      } finally {
        openingMicRef.current = false;
      }
    }

    stopVad();
    if (!recorderRef.current.startTurn()) {
      setError('Could not start microphone recording. Please try again.');
      setListenerState('paused');
      listeningRef.current = false;
      return;
    }

    activeTurnRef.current = true;
    hasSpeechRef.current = false;
    startedAtRef.current = Date.now();
    lastSpeechAtRef.current = Date.now();
    setListenerState('listening');
    setError(null);

    vadTimerRef.current = setInterval(() => {
      if (!sessionActiveRef.current || !listeningRef.current || !activeTurnRef.current) {
        stopVad();
        return;
      }
      const now = Date.now();
      const level = recorderRef.current?.getLevel() ?? 0;
      if (level > VAD_THRESHOLD) {
        hasSpeechRef.current = true;
        lastSpeechAtRef.current = now;
      }

      const total = now - startedAtRef.current;
      const silence = now - lastSpeechAtRef.current;

      if ((hasSpeechRef.current && silence >= SILENCE_MS) || total >= MAX_TURN_MS) {
        void finishTurn();
        return;
      }

      if (!hasSpeechRef.current && total >= NO_SPEECH_MS) {
        stopVad();
        activeTurnRef.current = false;
        void recorderRef.current?.stopTurn().then(() => {
          if (sessionActiveRef.current && listeningRef.current) void beginListening();
        });
      }
    }, 120);
  }

  const handleStart = async () => {
    sounds.playTap();
    setError(null);
    sessionActiveRef.current = true;
    listeningRef.current = true;
    setSessionActive(true);
    if (!sessionActive) setElapsedSeconds(0);
    setListenerState('starting');
    await beginListening();
  };

  const handlePause = async () => {
    sounds.playTap();
    listeningRef.current = false;
    stopVad();
    activeTurnRef.current = false;
    await recorderRef.current?.stopTurn();
    // Stop may have been pressed while the recorder was settling.
    if (!sessionActiveRef.current) return;
    setListenerState('paused');
  };

  const handleResume = async () => {
    sounds.playTap();
    setError(null);
    sessionActiveRef.current = true;
    listeningRef.current = true;
    setSessionActive(true);
    setListenerState('starting');
    await beginListening();
  };

  const handleStop = async () => {
    sounds.playTap();
    sessionActiveRef.current = false;
    listeningRef.current = false;
    stopVad();
    activeTurnRef.current = false;
    stopTts();
    await recorderRef.current?.stopTurn();
    recorderRef.current?.dispose();
    recorderRef.current = null;
    setSessionActive(false);
    setListenerState('idle');
  };

  const handleSwap = () => {
    sounds.playTap();
    const currentTarget = targetLanguage;
    const currentSource =
      sourceLanguage === 'auto'
        ? targetLanguage === 'english'
          ? 'cebuano'
          : 'english'
        : sourceLanguage;
    setSourceLanguage(currentTarget);
    setTargetLanguage(currentSource);
    setAutoDetect(false);
  };

  const recordRecentLanguage = (id: string) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSelectLanguage = (lang: LanguageCatalogEntry) => {
    sounds.playTap();
    recordRecentLanguage(lang.id);
    if (selectorTarget === 'source') {
      setAutoDetect(false);
      if (lang.id === targetLanguage) {
        setTargetLanguage(sourceLanguage === 'auto' ? 'cebuano' : sourceLanguage);
      }
      setSourceLanguage(lang.id);
    } else if (selectorTarget === 'target') {
      if (lang.id === sourceLanguage) {
        setSourceLanguage(targetLanguage);
      }
      setTargetLanguage(lang.id);
    }
    setSelectorTarget(null);
  };

  const handleClear = () => {
    sounds.playTap();
    setTurns([]);
    setError(null);
  };

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      listeningRef.current = false;
      stopVad();
      stopTts();
      recorderRef.current?.dispose();
      recorderRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sourceLangEntry = getLanguageById(sourceLanguage);
  const targetLangEntry = getLanguageById(targetLanguage);

  const statusCopy = STATUS_COPY[listenerState];
  const isBusy = listenerState === 'processing' || listenerState === 'speaking';
  const isListening = listenerState === 'listening';
  const canStart = listenerState === 'idle';
  const canResume = listenerState === 'paused';
  const badgeText = isListening || isBusy ? 'Live' : sessionActive ? 'Paused' : 'Ready';

  return (
    <div
      className={
        embedded ? 'space-y-3' : 'min-h-screen min-h-dvh bg-app text-ink selection:bg-brand/30'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-3'
            : 'mx-auto w-full max-w-[480px] space-y-3 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-3'
        }
      >
        <header className="flex items-start gap-2.5">
          {!embedded && onClose && (
            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                void handleStop();
                onClose();
              }}
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface text-muted transition-all active:scale-95"
              aria-label="Close live translation"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-brand/30 bg-brand/15 text-brand">
                <Languages className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-display text-base font-black leading-tight text-ink">
                  Sulti Live Translation
                </h2>
                <p className="truncate text-[10.5px] text-muted">
                  Speak naturally. Understand each other.
                </p>
              </div>
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-brand/25 bg-brand/10 px-2 py-1 font-mono text-[9px] font-black uppercase tracking-wider text-brand">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isListening ? 'animate-pulse bg-emerald-500' : 'bg-brand/60'
              }`}
            />
            {badgeText}
          </span>
        </header>

        {/* Unified control card: status · mic · actions · language pair · options */}
        <section className="overflow-hidden rounded-3xl border border-line bg-elevated shadow-sm">
          <div className="flex items-start justify-between gap-2 p-3 pb-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-muted">
                <Radio
                  className={`h-3 w-3 ${isListening ? 'animate-pulse text-emerald-500' : ''}`}
                />
                <span>{statusCopy.title}</span>
              </div>
              <p className="mt-1 text-[10.5px] leading-snug text-muted">{statusCopy.detail}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-mono text-lg font-black tabular-nums text-ink">
                {formatElapsed(elapsedSeconds)}
              </div>
              <div className="text-[9px] font-mono uppercase tracking-wider text-muted">
                Session
              </div>
            </div>
          </div>

          {canStart && (
            <div className="px-3 pb-2.5">
              <MicDeviceSelector />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 px-3 pb-3">
            {canStart && (
              <button
                type="button"
                onClick={() => void handleStart()}
                className="col-span-2 flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-brand px-3 text-xs font-black text-on-brand shadow-sm transition-all active:scale-[0.98]"
              >
                <Mic className="h-4 w-4" />
                Start Live Translation
              </button>
            )}

            {isListening && (
              <>
                <button
                  type="button"
                  onClick={() => void handlePause()}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-3 text-xs font-bold text-amber-600 transition-all active:scale-[0.98] dark:text-amber-300"
                >
                  <Pause className="h-4 w-4" />
                  Pause Listening
                </button>
                <button
                  type="button"
                  onClick={() => void handleStop()}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 transition-all active:scale-[0.98] dark:text-rose-300"
                >
                  <Square className="h-4 w-4" />
                  Stop Session
                </button>
              </>
            )}

            {canResume && (
              <>
                <button
                  type="button"
                  onClick={() => void handleResume()}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-brand px-3 text-xs font-black text-on-brand transition-all active:scale-[0.98]"
                >
                  <Play className="h-4 w-4" />
                  Resume Listening
                </button>
                <button
                  type="button"
                  onClick={() => void handleStop()}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-xs font-bold text-ink transition-all active:scale-[0.98]"
                >
                  <Square className="h-4 w-4" />
                  Stop Session
                </button>
              </>
            )}

            {isBusy && (
              <>
                <div className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-brand/25 bg-brand/10 px-3 text-xs font-bold text-brand">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {listenerState === 'speaking' ? 'Playing translation…' : 'Translating segment…'}
                </div>
                <button
                  type="button"
                  onClick={() => void handleStop()}
                  className="col-span-2 flex min-h-[40px] items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 transition-all active:scale-[0.98] dark:text-rose-300"
                >
                  <Square className="h-4 w-4" />
                  Stop Session
                </button>
              </>
            )}

            {listenerState === 'starting' && (
              <>
                <div className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 text-xs font-bold text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Opening microphone…
                </div>
                <button
                  type="button"
                  onClick={() => void handleStop()}
                  className="col-span-2 flex min-h-[40px] items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 transition-all active:scale-[0.98] dark:text-rose-300"
                >
                  <Square className="h-4 w-4" />
                  Cancel
                </button>
              </>
            )}
          </div>

          <div className="border-t border-line px-3 py-2.5">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <label className="min-w-0 space-y-1">
                <span className="block text-[9.5px] font-mono font-bold uppercase tracking-wider text-muted">
                  Source
                </span>
                <button
                  type="button"
                  onClick={() => setSelectorTarget('source')}
                  aria-label="Select source language"
                  className="min-h-[40px] w-full rounded-xl border border-line bg-surface px-3 text-[11px] font-bold text-ink outline-none transition-colors hover:border-brand/40 flex items-center justify-between gap-1.5 cursor-pointer"
                >
                  <span className="truncate">
                    {autoDetect ? 'Auto detect' : (sourceLangEntry?.name ?? sourceLanguage)}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
                </button>
              </label>

              <button
                type="button"
                onClick={handleSwap}
                className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-muted transition-all hover:text-brand active:scale-95"
                aria-label="Swap source and target languages"
              >
                <ArrowRightLeft className="h-4 w-4" />
              </button>

              <label className="min-w-0 space-y-1">
                <span className="block text-[9.5px] font-mono font-bold uppercase tracking-wider text-muted">
                  Target
                </span>
                <button
                  type="button"
                  onClick={() => setSelectorTarget('target')}
                  aria-label="Select target language"
                  className="min-h-[40px] w-full rounded-xl border border-line bg-surface px-3 text-[11px] font-bold text-ink outline-none transition-colors hover:border-brand/40 flex items-center justify-between gap-1.5 cursor-pointer"
                >
                  <span className="truncate">{targetLangEntry?.name ?? targetLanguage}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
                </button>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 border-t border-line px-3 py-2.5">
            <button
              type="button"
              onClick={() => {
                const next = !autoDetect;
                setAutoDetect(next);
                if (next) {
                  setSourceLanguage('auto');
                } else if (sourceLanguage === 'auto') {
                  setSourceLanguage('cebuano');
                }
              }}
              aria-pressed={autoDetect}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[10px] font-bold transition-all ${
                autoDetect
                  ? 'border-brand/40 bg-brand/10 text-brand'
                  : 'border-line bg-surface text-ink'
              }`}
            >
              <Check className={`h-3 w-3 ${autoDetect ? 'opacity-100' : 'opacity-0'}`} />
              Auto detect
            </button>
            <button
              type="button"
              onClick={() => setTtsEnabled((value) => !value)}
              aria-pressed={ttsEnabled}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[10px] font-bold transition-all ${
                ttsEnabled
                  ? 'border-brand/40 bg-brand/10 text-brand'
                  : 'border-line bg-surface text-ink'
              }`}
            >
              {ttsEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              Speak
            </button>
            <button
              type="button"
              onClick={() => setSuggestReplies((value) => !value)}
              aria-pressed={suggestReplies}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[10px] font-bold transition-all ${
                suggestReplies
                  ? 'border-brand/40 bg-brand/10 text-brand'
                  : 'border-line bg-surface text-ink'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              Replies
            </button>
            <button
              type="button"
              onClick={() => setSpeaker((value) => (value === 'A' ? 'B' : 'A'))}
              className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-[10px] font-bold text-ink transition-all"
            >
              <Sparkles className="h-3 w-3 text-brand" />
              Speaker {speaker}
            </button>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/10 p-3 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="shrink-0 rounded-lg p-0.5 text-rose-500"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <section className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="font-display text-xs font-black text-ink">Conversation</h3>
            <div className="flex items-center gap-2">
              <span className="text-[9.5px] font-mono font-bold uppercase tracking-wider text-muted">
                {turns.length} {turns.length === 1 ? 'segment' : 'segments'}
              </span>
              <button
                type="button"
                onClick={handleClear}
                disabled={turns.length === 0}
                className="flex min-h-[28px] items-center gap-1 rounded-lg border border-line bg-surface px-2 text-[9.5px] font-bold text-muted transition-all hover:text-ink disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            </div>
          </div>

          {turns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-elevated px-4 py-6 text-center">
              <MicOff className="mx-auto h-5 w-5 text-muted" />
              <p className="mt-2 text-xs font-bold text-ink">No conversation yet</p>
              <p className="mx-auto mt-1 max-w-xs text-[10.5px] leading-snug text-muted">
                Start listening and speak one complete thought at a time. Sulti shows the original
                words and the translation together.
              </p>
            </div>
          ) : (
            <div className="max-h-[52dvh] space-y-2 overflow-y-auto rounded-2xl border border-line bg-surface/60 p-2">
              {turns.map((turn) => (
                <article
                  key={turn.id}
                  className={`rounded-3xl border p-3 shadow-xs ${
                    turn.speaker === 'A'
                      ? 'border-brand/25 bg-brand-soft/50'
                      : 'border-cyan-400/25 bg-cyan-500/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-mono text-[9.5px] font-black uppercase tracking-wider text-ink">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] ${
                          turn.speaker === 'A'
                            ? 'bg-brand text-on-brand'
                            : 'bg-cyan-600 text-on-brand'
                        }`}
                      >
                        {turn.speaker}
                      </span>
                      Speaker {turn.speaker}
                    </span>
                    <span className="text-[9px] font-mono text-muted">
                      {new Date(turn.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p className="mt-2 text-[13px] font-bold leading-snug text-ink">
                    {turn.original}
                  </p>

                  {turn.detectedLanguage && (
                    <p className="mt-1 text-[9.5px] font-mono uppercase tracking-wider text-muted">
                      Detected:{' '}
                      {(turn.detectedLanguage && getLanguageById(turn.detectedLanguage)?.name) ||
                        turn.detectedLanguage}
                    </p>
                  )}

                  <div className="mt-2 rounded-2xl border border-line bg-surface p-2.5">
                    <p className="mb-1 text-[8.5px] font-mono font-bold uppercase tracking-wider text-muted">
                      Translated to{' '}
                      {getLanguageById(turn.targetLanguage)?.name || turn.targetLanguage}
                    </p>
                    <div className="flex items-start gap-2">
                      <Languages className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                      <p className="min-w-0 flex-1 text-[12.5px] font-semibold leading-snug text-ink">
                        {turn.translated}
                      </p>
                      <button
                        type="button"
                        onClick={() => void playTranslation(turn.translated, turn.targetLanguage)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-brand transition-all active:scale-90"
                        aria-label="Play translated speech"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {(turn.meaning || turn.notes) && (
                    <div className="mt-1.5 space-y-1 px-1">
                      {turn.meaning && turn.meaning !== turn.translated && (
                        <p className="text-[10.5px] leading-snug text-muted">
                          <span className="font-mono font-bold uppercase tracking-wider text-ink">
                            Meaning:
                          </span>{' '}
                          {turn.meaning}
                        </p>
                      )}
                      {turn.notes && (
                        <p className="text-[10px] leading-snug text-muted">
                          <span className="font-mono font-bold uppercase tracking-wider text-ink">
                            Note:
                          </span>{' '}
                          {turn.notes}
                        </p>
                      )}
                    </div>
                  )}

                  {turn.suggestionStatus !== 'idle' && (
                    <div className="mt-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-[8.5px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          <Sparkles className="h-3 w-3" />
                          Suggested reply ·{' '}
                          {getLanguageById(turn.targetLanguage)?.name || turn.targetLanguage}
                        </span>
                        {turn.suggestionStatus === 'loading' && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600 dark:text-amber-300" />
                        )}
                      </div>

                      {turn.suggestionStatus === 'loading' && (
                        <p className="mt-1 text-[10.5px] leading-snug text-muted">
                          Writing a natural reply…
                        </p>
                      )}

                      {turn.suggestionStatus === 'error' && (
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="min-w-0 flex-1 text-[10.5px] leading-snug text-rose-600 dark:text-rose-300">
                            {turn.suggestionError || 'Suggestion unavailable.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              const index = turns.findIndex((entry) => entry.id === turn.id);
                              const history = turns
                                .slice(Math.max(0, index - 6), index < 0 ? 0 : index)
                                .map((entry) => ({
                                  original: entry.original,
                                  translated: entry.translated,
                                }));
                              void generateSuggestion(turn.id, {
                                original: turn.original,
                                translation: turn.translated,
                                sourceLanguage:
                                  (turn.detectedLanguage as LiveSourceLanguage) || 'auto',
                                targetLanguage: turn.targetLanguage,
                                history,
                              });
                            }}
                            className="shrink-0 rounded-lg border border-line bg-surface px-2 py-1 text-[9.5px] font-bold text-ink"
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {turn.suggestion && (
                        <div className="mt-1 flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-[12.5px] font-bold leading-snug text-ink">
                              {turn.suggestion.text}
                            </p>
                            {turn.suggestion.gloss &&
                              turn.suggestion.gloss !== turn.suggestion.text && (
                                <p className="mt-0.5 text-[10.5px] leading-snug text-muted">
                                  {turn.suggestion.gloss}
                                </p>
                              )}
                            <p className="mt-1 truncate text-[8px] font-mono text-muted">
                              AI suggestion · {turn.suggestion.provider}/{turn.suggestion.model}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void playTranslation(turn.suggestion!.text, turn.targetLanguage)
                            }
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-brand transition-all active:scale-90"
                            aria-label="Play suggested reply"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="mt-1.5 truncate text-[8.5px] font-mono text-muted">
                    {turn.provider}
                  </p>
                </article>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </section>

        <p className="px-1 text-center text-[9.5px] leading-snug text-muted">
          Each pause sends one speech segment for recognition and translation. Replies and meaning
          notes appear when enabled.
        </p>
      </div>

      <LanguageSelectorModal
        open={selectorTarget !== null}
        title={selectorTarget === 'source' ? 'Select Source Language' : 'Select Target Language'}
        selectedId={
          selectorTarget === 'source' ? (autoDetect ? 'auto' : sourceLanguage) : targetLanguage
        }
        recentIds={recentIds}
        selectionMode={selectorTarget === 'target' ? 'target' : 'all'}
        onSelect={handleSelectLanguage}
        onClose={() => setSelectorTarget(null)}
      />
    </div>
  );
};
