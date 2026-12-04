import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Languages,
  LogOut,
  Mic,
  Palette,
  Settings,
  Volume2,
  Watch,
} from 'lucide-react';
import { ASSETS } from '../../assets/images';
import { OrbState } from './SultiOrb';
import {
  broadcastWearablePreferences,
  DEFAULT_WEARABLE_PREFERENCES,
  fetchWearableDevices,
  fetchWearablePreferences,
  getOrCreateWearableDeviceKey,
  isWearablePreferenceNewer,
  loadLocalWearablePreferences,
  mergeWearablePreferences,
  normalizeWearablePreferences,
  registerWearableDevice,
  revokeWearableDevice,
  saveWearablePreferences,
  WatchTheme,
  WearablePreferences,
  WearableTalkMode,
  WEARABLE_TIMEZONES,
} from '../../services/wearableService';
import {
  WEARABLE_ACCENTS,
  WEARABLE_AVATARS,
  WEARABLE_CLOCKS,
  WEARABLE_THEMES,
  WearableAccentId,
  WearableAvatarId,
  WearableClockId,
} from './registry';
import { translateLearnerText } from '../../services/learnerContentService';
import { getLanguageById, isLanguagePairSupported } from '../../data/languageCatalog';
import { AI_COACHES } from '../../data/aiCoachesData';
import {
  AudioRecorderController,
  microphoneUnavailableMessage,
  speakBisaya,
  startAudioRecording,
  stopBisayaPlayback,
} from '../../utils/audio';

interface WearableAppProps {
  userName?: string;
  isSimulated?: boolean;
  onExitWearable?: () => void;
  onWearableLogout?: () => void;
}

type WearableScreen = 'menu' | 'talking_ai' | 'settings' | 'watch_face';

type ChatTurn = { role: 'user' | 'assistant'; content: string };
type WatchedLanguage = 'adam' | 'jen' | 'kevin' | 'mika' | 'gentech';

const WATCH_THEME_LIST: { id: WatchTheme; label: string; desc: string; swatch: string }[] = [
  { id: 'dark', label: 'Dark', desc: 'Deep navy', swatch: '#04121c' },
  { id: 'light', label: 'Light', desc: 'Bright surface', swatch: '#f4fbfa' },
  {
    id: 'system',
    label: 'System',
    desc: 'Device default',
    swatch: 'linear-gradient(135deg,#04121c 50%,#f4fbfa 50%)',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    desc: 'Sea blue',
    swatch: 'linear-gradient(160deg,#021b3a,#05547a)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    desc: 'Warm dusk',
    swatch: 'linear-gradient(160deg,#2b0a3d,#a8324a)',
  },
  {
    id: 'forest',
    label: 'Forest',
    desc: 'Emerald',
    swatch: 'linear-gradient(160deg,#04180f,#14532d)',
  },
  { id: 'neon', label: 'Neon', desc: 'Cyber glow', swatch: '#0a0014' },
  { id: 'amoled', label: 'AMOLED', desc: 'Pure black', swatch: '#000000' },
];

function isWearableVoice(value: string): value is WatchedLanguage {
  return ['adam', 'jen', 'kevin', 'mika', 'gentech'].includes(value);
}

function languageLabel(id: string): string {
  return getLanguageById(id)?.name || id;
}

function languageShort(id: string): string {
  const language = getLanguageById(id);
  return (language?.isoCode || id).toUpperCase();
}

function languageSupportsTts(id: string): boolean {
  return getLanguageById(id)?.ttsSupported !== false;
}

async function apiError(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (data.error) return data.error;
  if (res.status === 401) return 'Sign in again to use the watch AI.';
  if (res.status === 402) return 'Not enough AI tokens for this action.';
  if (res.status === 429) return 'Too many requests. Please wait a moment.';
  return fallback;
}

const WearableBackHeader: React.FC<{ title: string; onBack: () => void }> = ({ title, onBack }) => (
  <div className="w-full flex items-center shrink-0">
    <button
      type="button"
      onClick={onBack}
      aria-label={`Back to wearable home from ${title}`}
      className="w-7 h-7 rounded-full bg-teal-500/20 text-teal-300 flex items-center justify-center cursor-pointer shrink-0"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
    </button>
    <h3 className="flex-1 text-center text-[11px] font-bold leading-none px-1">{title}</h3>
    <span className="w-7 shrink-0" aria-hidden />
  </div>
);

export const WearableApp: React.FC<WearableAppProps> = ({
  isSimulated = false,
  onExitWearable,
  onWearableLogout,
}) => {
  const [screen, setScreen] = useState<WearableScreen>('menu');
  const [now, setNow] = useState(() => new Date());
  const [prefs, setPrefs] = useState<WearablePreferences>(() => ({
    ...DEFAULT_WEARABLE_PREFERENCES,
    ...loadLocalWearablePreferences(),
  }));
  const [mode, setMode] = useState<WearableTalkMode>('talk_to_ai');
  const [sourceLang, setSourceLang] = useState('english');
  const [targetLang, setTargetLang] = useState('cebuano');

  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [outputText, setOutputText] = useState('');
  const [outputTranslation, setOutputTranslation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [revoking, setRevoking] = useState(false);
  // null = still checking the server for this device's pairing record.
  const [paired, setPaired] = useState<boolean | null>(null);
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const deviceKeyRef = useRef<string>(getOrCreateWearableDeviceKey());
  const hasRegisteredDeviceRef = useRef(false);
  const mountedRef = useRef(true);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const turnsRef = useRef<ChatTurn[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const loaded = await fetchWearablePreferences();
        if (!mounted) return;
        const local = loadLocalWearablePreferences();
        const merged: WearablePreferences = {
          ...loaded,
          ...local,
          watchTheme: local.watchTheme || loaded.watchTheme,
        };
        setPrefs(merged);
        setMode(merged.defaultMode);
        setSourceLang(merged.sourceLanguage);
        setTargetLang(merged.targetLanguage);
      } catch {
        // use defaults/local if offline
      }
      // Pairing is explicit now: the watch only enters the menu after the
      // device record exists and is not revoked. Simulated previews pair
      // automatically so the demo flow stays one click.
      if (isSimulated) {
        hasRegisteredDeviceRef.current = true;
        try {
          await registerWearableDevice(deviceKeyRef.current, 'Simulated Wearable Preview', true);
        } catch {
          // non-blocking
        }
        if (mounted) setPaired(true);
        return;
      }
      try {
        const devices = await fetchWearableDevices();
        if (!mounted) return;
        const mine = devices.find((d) => d.device_key === deviceKeyRef.current);
        setPaired(Boolean(mine && !mine.revoked_at));
      } catch {
        // Offline / API down: don't lock the watch out of a previously paired
        // session — the next successful check will correct the state.
        if (mounted) setPaired(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [isSimulated]);

  useEffect(() => {
    if (screen !== 'watch_face') return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [screen]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('sulti-wearable');
      channel.onmessage = (event) => {
        const next = event.data as WearablePreferences | undefined;
        if (next && typeof next === 'object') {
          setPrefs(next);
          setMode(next.defaultMode);
          setSourceLang(next.sourceLanguage);
          setTargetLang(next.targetLanguage);
        }
      };
    }

    const onStorage = () => {
      const local = loadLocalWearablePreferences();
      if (Object.keys(local).length > 0) {
        setPrefs((prev) => ({ ...prev, ...local }));
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, []);

  const playTts = useCallback(async (text: string, lang: string, force = false) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!force && prefsRef.current.voicePlayback === false) return;
    if (!languageSupportsTts(lang)) {
      setVoiceNotice(
        `Voice playback is not available for ${languageLabel(lang)}. The text is shown instead.`
      );
      return;
    }
    setVoiceNotice(null);
    setSpeaking(true);
    try {
      const preferred = prefsRef.current.preferredVoice || 'adam';
      const agentId = isWearableVoice(preferred) ? preferred : 'adam';
      await speakBisaya(trimmed, 0.9, lang, agentId);
    } finally {
      if (mountedRef.current) setSpeaking(false);
    }
  }, []);

  const updatePreferences = useCallback((patch: Partial<WearablePreferences>) => {
    const nextPrefs = { ...prefsRef.current, ...patch };
    setPrefs(nextPrefs);
    broadcastWearablePreferences(nextPrefs);
    saveWearablePreferences(nextPrefs).catch(() => {
      // ignore
    });
  }, []);

  const appendTurn = useCallback((userText: string, assistantText: string) => {
    turnsRef.current = [
      ...turnsRef.current,
      { role: 'user' as const, content: userText },
      { role: 'assistant' as const, content: assistantText },
    ].slice(-16);
  }, []);

  const handleTextTurn = useCallback(
    async (spoken: string) => {
      const text = spoken.trim();
      if (!text) return;
      setProcessing(true);
      setError(null);
      setVoiceNotice(null);
      try {
        const preferred = prefsRef.current.preferredVoice || 'adam';
        const agentId = isWearableVoice(preferred) ? preferred : 'adam';
        if (mode === 'talk_and_translate') {
          const translated = await translateLearnerText({
            text,
            sourceLanguage: sourceLang,
            targetLanguage: targetLang,
            includeLearningDetails: false,
          });
          setOutputText(translated.translation);
          setOutputTranslation('');
          updatePreferences({
            recentTranslations: [
              {
                id: `tr_${Date.now().toString(36)}`,
                sourceText: text.slice(0, 180),
                translatedText: translated.translation.slice(0, 180),
                sourceLanguage: sourceLang,
                targetLanguage: targetLang,
                createdAt: new Date().toISOString(),
              },
              ...(prefsRef.current.recentTranslations || []),
            ],
          });
          await playTts(translated.translation, targetLang);
        } else {
          const chatRes = await fetch('/api/sulti/chat', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(await (await import('../../services/tokenService')).authHeaders()),
            },
            body: JSON.stringify({
              agentId,
              targetLanguage: targetLang,
              responseLength: prefsRef.current.responseLength || 'short',
              message: text,
              history: turnsRef.current.slice(-8),
            }),
          });
          if (!chatRes.ok) throw new Error(await apiError(chatRes, 'AI response failed.'));
          const chatData = (await chatRes.json()) as {
            replyBisaya?: string;
            replyEnglish?: string;
            content?: string;
            reply?: string;
            message?: string;
          };
          const reply = (
            chatData.replyBisaya ||
            chatData.content ||
            chatData.reply ||
            chatData.message ||
            ''
          ).trim();
          if (!reply) throw new Error('The AI returned an empty reply. Try again.');
          const gloss = (chatData.replyEnglish || '').trim();
          setOutputText(reply);
          setOutputTranslation(gloss && gloss !== reply ? gloss : '');
          appendTurn(text, reply);
          await playTts(reply, targetLang);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      } finally {
        if (mountedRef.current) setProcessing(false);
      }
    },
    [mode, sourceLang, targetLang, playTts, updatePreferences, appendTurn]
  );

  const handleAudioBase64 = useCallback(
    async (audioBase64: string, mimeType: string) => {
      setProcessing(true);
      setError(null);
      setVoiceNotice(null);
      try {
        const preferred = prefsRef.current.preferredVoice || 'adam';
        const sttRes = await fetch('/api/sulti/transcribe-audio', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(await (await import('../../services/tokenService')).authHeaders()),
          },
          body: JSON.stringify({
            audioBase64,
            mimeType,
            language: sourceLang,
            agentId: isWearableVoice(preferred) ? preferred : 'adam',
          }),
        });
        if (!sttRes.ok) {
          throw new Error(await apiError(sttRes, 'Speech transcription failed.'));
        }
        const sttData = (await sttRes.json()) as {
          transcription?: string;
          transcript?: string;
          text?: string;
        };
        const spoken = (sttData.transcription || sttData.transcript || sttData.text || '').trim();
        if (!spoken) throw new Error('No speech detected. Try again.');
        setTranscript(spoken);
        await handleTextTurn(spoken);
      } catch (err) {
        setProcessing(false);
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    },
    [handleTextTurn, sourceLang]
  );

  const toggleRecording = async () => {
    setError(null);
    setVoiceNotice(null);

    if (recording) {
      setRecording(false);
      const controller = recorderRef.current;
      recorderRef.current = null;
      if (!controller) return;
      try {
        const result = await controller.stop();
        if (!result.base64Audio) {
          setError('No audio was captured. Try speaking a little longer.');
          return;
        }
        await handleAudioBase64(result.base64Audio, result.mimeType);
      } catch {
        setError('Could not finish the recording. Try again.');
      }
      return;
    }

    if (processing) return;
    const controller = await startAudioRecording();
    if (!controller) {
      setError(microphoneUnavailableMessage());
      return;
    }
    recorderRef.current = controller;
    setRecording(true);
    setTranscript('');
    setOutputText('');
    setOutputTranslation('');
    stopBisayaPlayback();
    if (screen !== 'talking_ai') setScreen('talking_ai');
  };

  const cancelRecording = () => {
    if (!recording) return;
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
  };

  const handleWatchExit = () => {
    cancelRecording();
    stopBisayaPlayback();
    setScreen('menu');
  };

  const handleWearableUnpair = async () => {
    if (revoking) return;
    setRevoking(true);
    try {
      await revokeWearableDevice(deviceKeyRef.current);
      setPrefs((prev) => ({ ...prev, watchTheme: 'system' }));
      broadcastWearablePreferences({ ...prefsRef.current, watchTheme: 'system' });
      // Stay inside /wearable: drop the pairing and show the pair screen.
      setPaired(false);
      setScreen('menu');
      setPairError(null);
      onWearableLogout?.();
    } catch {
      // ignore
    } finally {
      if (mountedRef.current) setRevoking(false);
    }
  };

  const handlePairWatch = async () => {
    if (pairing) return;
    setPairing(true);
    setPairError(null);
    try {
      await registerWearableDevice(
        deviceKeyRef.current,
        isSimulated ? 'Simulated Wearable Preview' : 'Smartwatch Browser',
        isSimulated
      );
      setPaired(true);
      setScreen('menu');
    } catch (err) {
      setPairError(err instanceof Error ? err.message : 'Pairing failed. Try again.');
    } finally {
      if (mountedRef.current) setPairing(false);
    }
  };

  const handleModeChange = (newMode: WearableTalkMode) => {
    setMode(newMode);
    const nextPrefs = { ...prefsRef.current, defaultMode: newMode };
    setPrefs(nextPrefs);
    broadcastWearablePreferences(nextPrefs);
    saveWearablePreferences(nextPrefs).catch(() => {
      // Keep the local selection when the backend is unreachable.
    });
  };

  const handleSelectWatchTheme = async (theme: WatchTheme) => {
    const nextPrefs = { ...prefsRef.current, watchTheme: theme };
    setPrefs(nextPrefs);
    broadcastWearablePreferences(nextPrefs);
    try {
      const updated = await saveWearablePreferences(nextPrefs);
      const merged = { ...nextPrefs, ...updated, watchTheme: theme };
      setPrefs(merged);
      broadcastWearablePreferences(merged);
    } catch {
      // Keep the local selection when the backend is unreachable.
    }
  };

  const handleSelectWatchAvatar = async (avatar: WearableAvatarId) => {
    const nextPrefs = { ...prefsRef.current, avatar };
    setPrefs(nextPrefs);
    broadcastWearablePreferences(nextPrefs);
    try {
      const updated = await saveWearablePreferences(nextPrefs);
      const merged = { ...nextPrefs, ...updated, avatar };
      setPrefs(merged);
      broadcastWearablePreferences(merged);
    } catch {
      // Keep the local selection when the backend is unreachable.
    }
  };

  const handleSelectWatcAccent = async (accent: WearableAccentId) => {
    const nextPrefs = { ...prefsRef.current, orbAccent: accent };
    setPrefs(nextPrefs);
    broadcastWearablePreferences(nextPrefs);
    try {
      const updated = await saveWearablePreferences(nextPrefs);
      const merged = { ...nextPrefs, ...updated, orbAccent: accent };
      setPrefs(merged);
      broadcastWearablePreferences(merged);
    } catch {
      // Keep the local selection when the backend is unreachable.
    }
  };

  const handleSpeakOutput = async () => {
    if (!outputText || speaking) return;
    setSpeaking(true);
    try {
      const preferred = prefsRef.current.preferredVoice || 'adam';
      const agentId = isWearableVoice(preferred) ? preferred : 'adam';
      const ttsLang =
        targetLang === 'cebuano' || targetLang === 'filipino' || targetLang === 'english'
          ? targetLang
          : 'english';
      await speakBisaya(outputText, 0.9, ttsLang, agentId);
    } finally {
      setSpeaking(false);
    }
  };

  const handleExitWearableView = () => {
    onExitWearable?.();
  };

  const resolvedThemeKey = (() => {
    if (prefs.autoTheme) {
      const hour = now.getHours();
      return hour >= 18 || hour < 6 ? 'dark' : 'light';
    }
    if (prefs.watchTheme === 'system') {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      return prefersDark ? 'dark' : 'light';
    }
    return prefs.watchTheme in WEARABLE_THEMES ? prefs.watchTheme : 'dark';
  })() as keyof typeof WEARABLE_THEMES;

  const themeTokens = WEARABLE_THEMES[resolvedThemeKey];
  const accentHex =
    WEARABLE_ACCENTS[(prefs.orbAccent as WearableAccentId) || 'turquoise'] ||
    WEARABLE_ACCENTS.turquoise;
  const AvatarComponent =
    WEARABLE_AVATARS[(prefs.avatar as WearableAvatarId) || 'orb'] || WEARABLE_AVATARS.orb;
  const configuredClock = prefs.clockStyle || 'digital';
  const autoClockIds: WearableClockId[] = ['digital', 'analog', 'minimal', 'roman', 'neon', 'ring'];
  const autoIntervalMs = (prefs.autoClockInterval || 15) * 60 * 1000;
  const clockKey =
    configuredClock === 'auto'
      ? autoClockIds[Math.floor(now.getTime() / autoIntervalMs) % autoClockIds.length]
      : configuredClock;
  const ClockComponent =
    clockKey !== 'hidden' && clockKey in WEARABLE_CLOCKS
      ? WEARABLE_CLOCKS[clockKey as keyof typeof WEARABLE_CLOCKS]
      : null;

  const isLight = resolvedThemeKey === 'light';
  const timezone = prefs.timezone || 'Asia/Manila';
  const activeCoach = AI_COACHES.find((coach) => coach.id === prefs.preferredVoice);
  const coachDisplayName = (activeCoach?.name || 'Sulti AI').replace(/^Sulti AI\s*/i, '');

  if (paired === null) {
    return (
      <div
        style={{ background: themeTokens.bg, color: themeTokens.fg }}
        className="min-h-screen w-full flex items-center justify-center"
      >
        <p className="text-[11px] font-semibold opacity-60">Checking watch pairing…</p>
      </div>
    );
  }

  if (paired === false) {
    return (
      <div
        style={{ background: themeTokens.bg, color: themeTokens.fg }}
        className="min-h-screen w-full flex items-center justify-center p-4 overflow-y-auto"
      >
        <div
          className="w-full max-w-xs rounded-3xl border p-6 flex flex-col items-center gap-4 text-center"
          style={{ borderColor: themeTokens.border, background: `${themeTokens.bg}cc` }}
        >
          <div className="flex items-center justify-center gap-1.5">
            <img
              src={ASSETS.logo}
              alt=""
              className="w-7 h-7 rounded-lg object-cover border border-brand/30"
            />
            <span
              className="font-display font-black tracking-tight text-sm"
              style={{ color: accentHex }}
            >
              Sulti<span className="text-brand">AI</span>
            </span>
          </div>
          <div>
            <h2 className="text-sm font-bold">Pair this watch</h2>
            <p className="mt-1 text-[11px] opacity-60 leading-snug">
              Link this device to your SultiAI account to use Sulti AI, Watch, and Settings.
            </p>
          </div>
          {pairError && (
            <p className="w-full rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-300">
              {pairError}
            </p>
          )}
          <button
            type="button"
            onClick={handlePairWatch}
            disabled={pairing}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 text-stone-950 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.99] disabled:opacity-60"
          >
            <Watch className="w-3.5 h-3.5" />
            {pairing ? 'Pairing…' : 'Pair Watch'}
          </button>
          {!isOnline && (
            <p className="text-[10px] text-amber-300">You are offline. Reconnect and try again.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ background: themeTokens.bg, color: themeTokens.fg, minHeight: '100svh' }}
      className="w-full flex flex-col items-center justify-center p-0 sm:p-4 overflow-hidden transition-colors duration-300"
    >
      {/* Galaxy Watch–sized round viewport. Clamped to the live screen so the
          bezel stays inside 220×220. */}
      <div
        style={{
          background: themeTokens.bg,
          color: themeTokens.fg,
          borderColor: themeTokens.border,
          width: 'min(100vw, 100svh, 220px)',
        }}
        className="aspect-square rounded-full border-4 flex flex-col overflow-hidden shadow-2xl"
      >
        {screen === 'menu' && (
          <div className="w-full flex-1 min-h-0 flex flex-col items-center px-6 pt-8 pb-7">
            <div className="flex items-center justify-center gap-1.5 shrink-0">
              <img
                src={ASSETS.logo}
                alt=""
                className="w-6 h-6 rounded-lg object-cover border border-brand/30"
              />
              <span
                className="font-display font-black tracking-tight text-[13px] leading-none"
                style={{ color: accentHex }}
              >
                Sulti<span className="text-brand">AI</span>
              </span>
            </div>

            <div className="flex-1 w-full flex items-center justify-center min-h-0">
              <div className="w-full max-w-[148px] flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('talking_ai')}
                  className="w-full py-1.5 px-2 rounded-2xl bg-gradient-to-r from-teal-500 to-cyan-500 text-stone-950 font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  Sulti AI
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('watch_face')}
                  className="w-full py-1.5 px-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-md active:scale-95 cursor-pointer"
                >
                  <Watch className="w-3.5 h-3.5 shrink-0" />
                  Watch
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('settings')}
                  className={`w-full py-1.5 px-2 rounded-2xl border font-semibold text-[11px] flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer ${
                    isLight ? 'border-stone-300 bg-stone-50' : 'border-white/15 bg-white/5'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5 shrink-0 text-teal-400" />
                  Settings
                </button>
              </div>
            </div>
          </div>
        )}

        {screen === 'talking_ai' && (
          <div className="w-full flex-1 min-h-0 flex flex-col px-5 pt-6 pb-4 gap-1.5">
            <WearableBackHeader title="Sulti AI" onBack={handleWatchExit} />

            <div className="flex items-center justify-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleModeChange('talk_to_ai')}
                className={`px-3 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
                  mode === 'talk_to_ai'
                    ? 'bg-teal-500 text-stone-950'
                    : 'bg-white/10 text-stone-300'
                }`}
              >
                Talk to Sulti
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('talk_and_translate')}
                className={`px-3 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
                  mode === 'talk_and_translate'
                    ? 'bg-teal-500 text-stone-950'
                    : 'bg-white/10 text-stone-300'
                }`}
              >
                Translate
              </button>
            </div>

            {mode === 'talk_and_translate' && (
              <p className="flex items-center justify-center gap-1 text-[9px] font-semibold tracking-wide opacity-60 shrink-0">
                <Languages className="w-3 h-3 text-teal-400" />
                {languageShort(sourceLang)} → {languageShort(targetLang)}
              </p>
            )}

            <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2 overflow-y-auto">
              <div className="flex flex-col items-center leading-none shrink-0">
                <span
                  className="text-[11px] font-black tracking-[0.16em]"
                  style={{ color: accentHex }}
                >
                  {coachDisplayName.toUpperCase()}
                </span>
                <span className="text-[9px] opacity-55 mt-0.5">Voice: {coachDisplayName}</span>
              </div>

              <AvatarComponent
                state={
                  !isOnline
                    ? 'disconnected'
                    : error
                      ? 'error'
                      : recording
                        ? 'listening'
                        : processing
                          ? 'thinking'
                          : speaking
                            ? 'speaking'
                            : 'idle'
                }
                accentHex={accentHex}
                size="md"
                motion={prefs.orbMotion || 'full'}
                onClick={() => {
                  if (!processing) void toggleRecording();
                }}
                ariaLabel={recording ? 'Stop recording' : 'Tap orb to speak'}
              />
              {(recording || processing || speaking) && (
                <p className="text-[9px] opacity-60 leading-none shrink-0">
                  {recording ? 'Listening…' : processing ? 'Thinking…' : 'Speaking…'}
                </p>
              )}

              {error && (
                <p className="text-[9px] text-rose-400 text-center leading-tight">{error}</p>
              )}
              {voiceNotice && !error && (
                <p className="text-[8px] text-amber-300 text-center leading-tight">{voiceNotice}</p>
              )}
              {transcript && !error && (
                <p className="text-[9px] opacity-65 text-center line-clamp-2 leading-tight">
                  {mode === 'talk_and_translate' ? `${languageLabel(sourceLang)}: ` : ''}“
                  {transcript}”
                </p>
              )}
              {outputText && !error && (
                <div className="w-full text-center space-y-1">
                  <p className="text-[11px] font-semibold text-teal-300 line-clamp-4 leading-tight">
                    {outputText}
                  </p>
                  {outputTranslation && (
                    <p className="text-[9px] opacity-60 line-clamp-3 leading-tight">
                      {outputTranslation}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleSpeakOutput}
                    disabled={speaking || !languageSupportsTts(targetLang)}
                    title={
                      languageSupportsTts(targetLang)
                        ? 'Play this answer'
                        : `Voice playback is not available for ${languageLabel(targetLang)}`
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-500/20 text-teal-300 text-[9px] font-bold cursor-pointer disabled:opacity-45"
                  >
                    <Volume2 className="w-3 h-3" />
                    {speaking ? 'Playing...' : 'Listen'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {screen === 'settings' && (
          <div className="w-full flex-1 min-h-0 flex flex-col px-6 pt-7 pb-5 gap-2">
            <WearableBackHeader title="Settings" onBack={handleWatchExit} />
            <div className="flex-1 flex items-center justify-center min-h-0">
              <button
                type="button"
                onClick={() => handleWearableUnpair()}
                disabled={revoking}
                className="w-full max-w-[148px] py-2 px-3 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                {revoking ? 'Unpairing...' : 'Unpair Watch'}
              </button>
            </div>
          </div>
        )}

        {screen === 'watch_face' && (
          <div className="w-full flex-1 min-h-0 flex flex-col items-center px-6 pt-7 pb-5 gap-1">
            <WearableBackHeader title="Watch" onBack={handleWatchExit} />
            <div className="flex-1 w-full min-h-0 flex items-center justify-center">
              {ClockComponent ? (
                <div className="h-full aspect-square max-w-full min-h-0">
                  <ClockComponent
                    now={now}
                    timeFormat={prefs.timeFormat || '12h'}
                    timezone={timezone}
                    accentHex={accentHex}
                  />
                </div>
              ) : (
                <p className="text-[10px] opacity-60 text-center">Clock hidden</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
