import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe2,
  Loader2,
  Mic,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Watch,
  X,
} from 'lucide-react';
import {
  broadcastWearablePreferences,
  DEFAULT_WEARABLE_PREFERENCES,
  fetchWearableDevices,
  fetchWearablePreferences,
  getOrCreateWearableDeviceKey,
  loadLocalWearablePreferences,
  mergeWearablePreferences,
  normalizeWearablePreferences,
  revokeWearableDevice,
  saveWearablePreferences,
  WatchTheme,
  WearableDeviceRecord,
  WearablePreferences,
  WearableTalkMode,
  WEARABLE_TIMEZONES,
} from '../../services/wearableService';
import {
  AutoRotatePreview,
  HiddenClockPreview,
  WEARABLE_ACCENTS,
  WEARABLE_AVATARS,
  WEARABLE_CLOCKS,
  WEARABLE_THEMES,
  WearableAccentId,
  WearableAvatarId,
  WearableClockId,
} from '../wearable/registry';
import { ALL_LANGUAGES } from '../../data/languageCatalog';
import type { LanguageCatalogEntry } from '../../data/languageCatalog';
import { LanguageSelectorModal } from '../sulti/LanguageSelectorModal';

interface WearableSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

type SettingsView = 'main' | 'theme' | 'clockDesign' | 'talking_ai_customize';

const RECENT_WEARABLE_LANGS_KEY = 'sulti.wearable.recentLanguages';
const FALLBACK_RECENT_LANGS = ['english', 'cebuano', 'filipino'];

const CLOCK_OPTIONS: { id: WearableClockId; label: string; desc: string }[] = [
  { id: 'digital', label: 'Digital', desc: 'Crisp digital time' },
  { id: 'analog', label: 'Analog', desc: 'Classic hour & minute hands' },
  { id: 'minimal', label: 'Minimal', desc: 'Clean compact time' },
  { id: 'roman', label: 'Roman', desc: 'Classic dial' },
  { id: 'neon', label: 'Neon', desc: 'High-contrast digital' },
  { id: 'ring', label: 'Ring', desc: 'Seconds progress ring' },
  { id: 'auto', label: 'Auto Rotate', desc: 'Cycles clock styles' },
  { id: 'hidden', label: 'Hidden', desc: 'No clock on menu' },
];

const VOICE_OPTIONS = [
  { id: 'adam', label: 'Adam' },
  { id: 'jen', label: 'Jen' },
  { id: 'kevin', label: 'Kevin' },
  { id: 'mika', label: 'Mika' },
  { id: 'gentech', label: 'GenTech' },
];

const CLOCK_BADGE_SIZE = 200;

const ClockStyleBadge: React.FC<{
  id: WearableClockId;
  accentHex: string;
  timeFormat: '12h' | '24h';
  timezone: string;
}> = ({ id, accentHex, timeFormat, timezone }) => {
  const [now] = useState(() => new Date());
  const Face =
    id !== 'auto' && id !== 'hidden' ? WEARABLE_CLOCKS[id as keyof typeof WEARABLE_CLOCKS] : null;
  return (
    <span
      className="w-12 h-12 rounded-full border border-line bg-[#04121c] overflow-hidden shrink-0 flex items-center justify-center"
      style={{ color: '#e6fffb' }}
      aria-hidden
    >
      {Face ? (
        <span
          className="block origin-top-left"
          style={{
            width: CLOCK_BADGE_SIZE,
            height: CLOCK_BADGE_SIZE,
            transform: 'scale(0.24)',
          }}
        >
          <Face now={now} timeFormat={timeFormat} timezone={timezone} accentHex={accentHex} />
        </span>
      ) : id === 'auto' ? (
        <AutoRotatePreview accentHex={accentHex} size={44} />
      ) : (
        <HiddenClockPreview accentHex={accentHex} size={44} />
      )}
    </span>
  );
};

export const WearableSettingsModal: React.FC<WearableSettingsModalProps> = ({ open, onClose }) => {
  const [prefs, setPrefs] = useState<WearablePreferences>(DEFAULT_WEARABLE_PREFERENCES);
  const [devices, setDevices] = useState<WearableDeviceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<SettingsView>('main');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [newQuickPhrase, setNewQuickPhrase] = useState('');
  const [langPicker, setLangPicker] = useState<null | 'source' | 'target'>(null);
  const [recentLangIds, setRecentLangIds] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_WEARABLE_LANGS_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const currentDeviceKey = useMemo(() => getOrCreateWearableDeviceKey(), []);

  useEffect(() => {
    if (!open) {
      setView('main');
      setDeviceError(null);
      return;
    }

    let mounted = true;
    setLoading(true);
    setLoadError(null);
    setDeviceError(null);

    const local = loadLocalWearablePreferences();
    setPrefs(normalizeWearablePreferences({ ...DEFAULT_WEARABLE_PREFERENCES, ...local }));

    void (async () => {
      try {
        const remote = await fetchWearablePreferences();
        if (!mounted) return;
        // Never let an older local cache overwrite a newer server snapshot.
        setPrefs(mergeWearablePreferences(remote, loadLocalWearablePreferences()));
      } catch (err) {
        if (!mounted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Could not load synced settings. Showing this device’s saved setup.'
        );
      } finally {
        if (mounted) setLoading(false);
      }

      try {
        const nextDevices = await fetchWearableDevices();
        if (mounted) setDevices(nextDevices);
      } catch (err) {
        if (mounted) {
          setDeviceError(
            err instanceof Error ? err.message : 'Could not load paired watch sessions.'
          );
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [open]);

  if (!open) return null;

  /**
   * Auto-save: apply the change locally, broadcast + persist to localStorage
   * immediately, then sync to the backend. If the backend call fails the local
   * selection stays active.
   */
  const updatePrefs = (updater: (prev: WearablePreferences) => WearablePreferences) => {
    const nextPrefs = normalizeWearablePreferences(updater(prefsRef.current));
    setPrefs(nextPrefs);
    broadcastWearablePreferences(nextPrefs);
    void saveWearablePreferences(nextPrefs)
      .then((updated) => {
        const merged = mergeWearablePreferences(updated, nextPrefs);
        setPrefs(merged);
        broadcastWearablePreferences(merged);
      })
      .catch(() => {
        // Keep the local selection when the backend is unreachable.
      });
  };

  const handleRevoke = async (deviceKey: string) => {
    setDeviceError(null);
    try {
      await revokeWearableDevice(deviceKey);
      setDevices((prev) =>
        prev.map((d) =>
          d.device_key === deviceKey ? { ...d, revoked_at: new Date().toISOString() } : d
        )
      );
    } catch (err) {
      setDeviceError(err instanceof Error ? err.message : 'Failed to revoke that watch session.');
    }
  };

  const handleSelectTheme = (theme: WatchTheme) => {
    updatePrefs((p) => ({ ...p, watchTheme: theme }));
  };

  const handleSelectAvatar = (av: WearableAvatarId) => {
    updatePrefs((p) => ({ ...p, avatar: av }));
  };

  const handleSelectAccent = (orbAccent: WearableAccentId) => {
    updatePrefs((p) => ({ ...p, orbAccent }));
  };

  const handleSelectClock = (clockStyle: WearableClockId) => {
    updatePrefs((p) => ({ ...p, clockStyle }));
    setView('main');
  };

  const addQuickPhrase = () => {
    const phrase = newQuickPhrase.trim().slice(0, 80);
    if (!phrase) return;
    updatePrefs((p) => ({
      ...p,
      quickPhrases: [...(p.quickPhrases || []), phrase],
    }));
    setNewQuickPhrase('');
  };

  const removeQuickPhrase = (phrase: string) => {
    updatePrefs((p) => ({
      ...p,
      quickPhrases: (p.quickPhrases || []).filter((item) => item !== phrase),
    }));
  };

  const removeRecentTranslation = (id: string) => {
    updatePrefs((p) => ({
      ...p,
      recentTranslations: (p.recentTranslations || []).filter((item) => item.id !== id),
    }));
  };

  const catalogLanguageName = (id: string) => ALL_LANGUAGES.find((l) => l.id === id)?.name || id;

  const rememberLanguage = (id: string) => {
    setRecentLangIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_WEARABLE_LANGS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };

  const handlePickLanguage = (lang: LanguageCatalogEntry) => {
    if (langPicker === 'target') {
      updatePrefs((p) => ({ ...p, targetLanguage: lang.id }));
    } else {
      updatePrefs((p) => ({ ...p, sourceLanguage: lang.id }));
    }
    rememberLanguage(lang.id);
  };

  const THEME_DESCRIPTIONS: Record<WatchTheme, { label: string; desc: string; swatch: string }> = {
    dark: { label: 'Dark', desc: 'Deep navy AMOLED-friendly', swatch: '#04121c' },
    light: { label: 'Light', desc: 'Clean bright surface', swatch: '#f4fbfa' },
    system: {
      label: 'System',
      desc: 'Matches device appearance',
      swatch: 'linear-gradient(135deg,#04121c 50%,#f4fbfa 50%)',
    },
    ocean: {
      label: 'Ocean',
      desc: 'Deep sea blue gradient',
      swatch: 'linear-gradient(160deg,#021b3a,#05547a)',
    },
    sunset: {
      label: 'Sunset',
      desc: 'Warm dusk violet & rose',
      swatch: 'linear-gradient(160deg,#2b0a3d,#a8324a)',
    },
    forest: {
      label: 'Forest',
      desc: 'Calm emerald woodland',
      swatch: 'linear-gradient(160deg,#04180f,#14532d)',
    },
    neon: { label: 'Neon', desc: 'High-contrast cyber glow', swatch: '#0a0014' },
    amoled: { label: 'AMOLED', desc: 'Pure black battery saver', swatch: '#000000' },
  };

  const accentHex =
    WEARABLE_ACCENTS[(prefs.orbAccent as WearableAccentId) || 'turquoise'] ||
    WEARABLE_ACCENTS.turquoise;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Wearable Control Center"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[85vh] bg-surface border border-line rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            {view !== 'main' ? (
              <button
                type="button"
                onClick={() => setView('main')}
                aria-label="Back to Wearable Control Center"
                className="w-7 h-7 rounded-lg bg-canvas border border-line text-muted hover:text-ink flex items-center justify-center cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <Watch className="w-4 h-4 text-brand" />
            )}
            <h2 className="text-base font-bold text-ink">
              {view === 'theme'
                ? 'Select Watch Theme'
                : view === 'clockDesign'
                  ? 'Watch / Clock Style'
                  : view === 'talking_ai_customize'
                    ? 'Sulti AI'
                    : 'Wearable Control Center'}
            </h2>
          </div>
          {view === 'talking_ai_customize' ? (
            <button
              type="button"
              onClick={() => setView('main')}
              aria-label="Back to Wearable Control Center"
              className="w-8 h-8 rounded-xl bg-canvas border border-line text-muted hover:text-ink flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close wearable settings"
              className="w-8 h-8 rounded-xl bg-canvas border border-line text-muted hover:text-ink flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="py-8 flex items-center justify-center text-muted">
              <Loader2 className="w-5 h-5 animate-spin text-brand" />
            </div>
          ) : view === 'theme' ? (
            <div className="space-y-2">
              {(Object.keys(THEME_DESCRIPTIONS) as WatchTheme[]).map((themeKey) => {
                const item = THEME_DESCRIPTIONS[themeKey];
                const isSelected = prefs.watchTheme === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => handleSelectTheme(themeKey)}
                    className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-brand-soft border-brand text-brand'
                        : 'bg-canvas border-line text-ink hover:border-brand/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        style={{ background: item.swatch }}
                        className="w-8 h-8 rounded-lg border border-line shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{item.label}</p>
                        <p className="text-[11px] text-muted truncate">{item.desc}</p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 shrink-0 text-brand" />}
                  </button>
                );
              })}
            </div>
          ) : view === 'talking_ai_customize' ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold text-muted mb-2">Choose Avatar</p>
                <div className="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x snap-mandatory touch-pan-x">
                  {(Object.keys(WEARABLE_AVATARS) as WearableAvatarId[]).map((av) => {
                    const AvatarPreview = WEARABLE_AVATARS[av];
                    const isSelected = (prefs.avatar || 'orb') === av;
                    return (
                      <div
                        key={av}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectAvatar(av)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectAvatar(av);
                          }
                        }}
                        className={`shrink-0 w-28 snap-start p-3 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-colors relative ${
                          isSelected
                            ? 'bg-brand-soft border-brand text-brand'
                            : 'bg-canvas border-line text-ink hover:border-brand/40'
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-brand text-on-brand flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                        <div className="pointer-events-none">
                          <AvatarPreview state="idle" accentHex={accentHex} size="md" />
                        </div>
                        <span className="text-xs font-bold capitalize text-center">{av}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-muted mb-2">Choose Avatar Color</p>
                <div className="flex items-center gap-3 overflow-x-auto pb-2 snap-x snap-mandatory touch-pan-x">
                  {(Object.keys(WEARABLE_ACCENTS) as WearableAccentId[]).map((acc) => {
                    const hex = WEARABLE_ACCENTS[acc];
                    const isSelected = (prefs.orbAccent || 'turquoise') === acc;
                    return (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => handleSelectAccent(acc)}
                        className={`shrink-0 p-2.5 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-brand-soft border-brand text-brand scale-105'
                            : 'bg-canvas border-line text-ink hover:border-brand/40'
                        }`}
                      >
                        <span
                          style={{ backgroundColor: hex }}
                          className="w-10 h-10 rounded-full border-2 border-white/30 shrink-0 shadow-sm"
                        />
                        <span className="text-[10px] font-bold capitalize leading-none text-center">
                          {acc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : view === 'clockDesign' ? (
            <div className="space-y-2">
              {CLOCK_OPTIONS.map((item) => {
                const isSelected = (prefs.clockStyle || 'digital') === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectClock(item.id)}
                    className={`w-full p-3 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-brand-soft border-brand text-brand'
                        : 'bg-canvas border-line text-ink hover:border-brand/40'
                    }`}
                  >
                    <ClockStyleBadge
                      id={item.id}
                      accentHex={accentHex}
                      timeFormat={prefs.timeFormat || '12h'}
                      timezone={prefs.timezone || 'Asia/Manila'}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{item.label}</p>
                      <p className="text-[11px] text-muted truncate">{item.desc}</p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 shrink-0 text-brand" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {loadError && (
                <p className="text-xs text-amber-600 font-medium bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                  {loadError}
                </p>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setView('theme')}
                  className="w-full p-3 rounded-xl bg-canvas border border-line hover:border-brand/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Palette className="w-4 h-4 text-brand shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">Change Theme</p>
                      <p className="text-[11px] text-muted capitalize truncate">
                        {THEME_DESCRIPTIONS[prefs.watchTheme]?.label || prefs.watchTheme}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setView('talking_ai_customize')}
                  className="w-full p-3 rounded-xl bg-canvas border border-line hover:border-brand/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Mic className="w-4 h-4 text-brand shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">Sulti AI</p>
                      <p className="text-[11px] text-muted capitalize truncate">
                        {(prefs.avatar || 'orb').charAt(0).toUpperCase() +
                          (prefs.avatar || 'orb').slice(1)}{' '}
                        Avatar ·{' '}
                        {(prefs.orbAccent || 'turquoise').charAt(0).toUpperCase() +
                          (prefs.orbAccent || 'turquoise').slice(1)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setView('clockDesign')}
                  className="w-full p-3 rounded-xl bg-canvas border border-line hover:border-brand/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Clock className="w-4 h-4 text-brand shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">Watch / Clock Style</p>
                      <p className="text-[11px] text-muted capitalize truncate">
                        {prefs.clockStyle || 'digital'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted uppercase tracking-wider">
                  Default Sulti AI Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'talk_to_ai', label: 'Talk to Sulti' },
                      { id: 'talk_and_translate', label: 'Talk & Translate' },
                    ] as { id: WearableTalkMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updatePrefs((p) => ({ ...p, defaultMode: m.id }))}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                        prefs.defaultMode === m.id
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-canvas border-line text-ink'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted uppercase">Source</label>
                  <button
                    type="button"
                    onClick={() => setLangPicker('source')}
                    className="w-full bg-canvas border border-line rounded-xl px-2.5 py-2 text-xs text-ink flex items-center justify-between gap-1 cursor-pointer hover:border-brand/40"
                  >
                    <span className="truncate">{catalogLanguageName(prefs.sourceLanguage)}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
                  </button>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted uppercase">Target</label>
                  <button
                    type="button"
                    onClick={() => setLangPicker('target')}
                    className="w-full bg-canvas border border-line rounded-xl px-2.5 py-2 text-xs text-ink flex items-center justify-between gap-1 cursor-pointer hover:border-brand/40"
                  >
                    <span className="truncate">{catalogLanguageName(prefs.targetLanguage)}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted uppercase">
                  AI Personality &amp; Voice
                </label>
                <select
                  value={prefs.preferredVoice}
                  onChange={(e) => updatePrefs((p) => ({ ...p, preferredVoice: e.target.value }))}
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-ink"
                >
                  {VOICE_OPTIONS.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted uppercase">
                  Response Length
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['short', 'balanced'] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => updatePrefs((p) => ({ ...p, responseLength: len }))}
                      className={`py-2 rounded-xl text-xs font-semibold border capitalize cursor-pointer ${
                        (prefs.responseLength || 'short') === len
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-canvas border-line text-ink'
                      }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl bg-canvas border border-line p-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand" />
                  <p className="text-xs font-bold text-ink">Orb animation</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['full', 'calm'] as const).map((motion) => (
                    <button
                      key={motion}
                      type="button"
                      onClick={() => updatePrefs((p) => ({ ...p, orbMotion: motion }))}
                      className={`py-1.5 rounded-lg text-xs font-semibold border capitalize cursor-pointer ${
                        (prefs.orbMotion || 'full') === motion
                          ? 'bg-brand-soft border-brand text-brand'
                          : 'bg-white border-line text-ink'
                      }`}
                    >
                      {motion}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-muted">
                  Calm keeps the orb static for reduced motion or battery saving.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted uppercase">Time Format</label>
                  <select
                    value={prefs.timeFormat || '12h'}
                    onChange={(e) =>
                      updatePrefs((p) => ({
                        ...p,
                        timeFormat: e.target.value === '24h' ? '24h' : '12h',
                      }))
                    }
                    className="w-full bg-canvas border border-line rounded-xl px-2.5 py-2 text-xs text-ink"
                  >
                    <option value="12h">12-Hour</option>
                    <option value="24h">24-Hour</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.voicePlayback !== false}
                      onChange={(e) =>
                        updatePrefs((p) => ({ ...p, voicePlayback: e.target.checked }))
                      }
                      className="rounded border-line accent-brand"
                    />
                    <Volume2 className="w-3.5 h-3.5 text-brand" />
                    Voice Playback
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted uppercase flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5" /> Clock Timezone
                </label>
                <select
                  value={prefs.timezone || 'Asia/Manila'}
                  onChange={(e) => updatePrefs((p) => ({ ...p, timezone: e.target.value }))}
                  className="w-full bg-canvas border border-line rounded-xl px-2.5 py-2 text-xs text-ink"
                >
                  {WEARABLE_TIMEZONES.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer bg-canvas border border-line rounded-xl px-2.5 py-2">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs.showDate)}
                    onChange={(e) => updatePrefs((p) => ({ ...p, showDate: e.target.checked }))}
                    className="rounded border-line accent-brand"
                  />
                  Show date
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer bg-canvas border border-line rounded-xl px-2.5 py-2">
                  <input
                    type="checkbox"
                    checked={prefs.showGreeting !== false}
                    onChange={(e) => updatePrefs((p) => ({ ...p, showGreeting: e.target.checked }))}
                    className="rounded border-line accent-brand"
                  />
                  Show greeting
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-brand" />
                  <p className="text-xs font-bold text-muted uppercase tracking-wider">
                    Quick phrases
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(prefs.quickPhrases || []).map((phrase) => (
                    <span
                      key={phrase}
                      className="inline-flex items-center gap-1 rounded-full bg-canvas border border-line px-2.5 py-1 text-[11px] text-ink"
                    >
                      {phrase}
                      <button
                        type="button"
                        onClick={() => removeQuickPhrase(phrase)}
                        aria-label={`Remove quick phrase ${phrase}`}
                        className="text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {(prefs.quickPhrases || []).length === 0 && (
                    <p className="text-xs text-muted">No quick phrases yet.</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newQuickPhrase}
                    onChange={(e) => setNewQuickPhrase(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addQuickPhrase();
                      }
                    }}
                    maxLength={80}
                    placeholder="Add a watch quick phrase"
                    className="flex-1 bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={addQuickPhrase}
                    disabled={!newQuickPhrase.trim()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-canvas border border-line text-xs font-bold text-ink disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-muted uppercase tracking-wider">
                    Recent translations
                  </p>
                  {(prefs.recentTranslations || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => updatePrefs((p) => ({ ...p, recentTranslations: [] }))}
                      className="text-[10px] font-bold text-muted hover:text-rose-500 cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {(prefs.recentTranslations || []).length === 0 ? (
                  <p className="text-xs text-muted">
                    Translations made on the watch will appear here.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {(prefs.recentTranslations || []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 bg-canvas border border-line rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{item.sourceText}</p>
                          <p className="text-[11px] text-muted truncate">{item.translatedText}</p>
                          <p className="text-[10px] text-muted capitalize">
                            {item.sourceLanguage} → {item.targetLanguage}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRecentTranslation(item.id)}
                          aria-label="Remove recent translation"
                          className="p-1 rounded-lg text-muted hover:text-rose-500 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-line">
                <span className="text-xs font-bold text-muted uppercase tracking-wider">
                  Paired Wearable Sessions
                </span>
                {deviceError && <p className="text-xs text-rose-500 font-medium">{deviceError}</p>}
                {devices.length === 0 ? (
                  <p className="text-xs text-muted">No watch browser sessions yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {devices.map((d) => (
                      <div
                        key={d.device_key}
                        className="flex items-center justify-between gap-2 bg-canvas border border-line rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">
                            {d.device_label}
                            {d.is_simulated ? ' (Simulated preview)' : ''}
                            {d.device_key === currentDeviceKey ? ' · This browser' : ''}
                          </p>
                          <p className="text-[10px] text-muted">
                            {d.revoked_at
                              ? 'Revoked'
                              : `Active · last seen ${new Date(d.last_seen_at).toLocaleString()}`}
                          </p>
                        </div>
                        {!d.revoked_at && (
                          <button
                            type="button"
                            onClick={() => void handleRevoke(d.device_key)}
                            aria-label={`Revoke ${d.device_label}`}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <LanguageSelectorModal
          open={langPicker !== null}
          title={langPicker === 'target' ? 'Select Target Language' : 'Select Source Language'}
          selectedId={langPicker === 'target' ? prefs.targetLanguage : prefs.sourceLanguage}
          recentIds={recentLangIds.length > 0 ? recentLangIds : FALLBACK_RECENT_LANGS}
          selectionMode={langPicker === 'target' ? 'target' : 'all'}
          onSelect={handlePickLanguage}
          onClose={() => setLangPicker(null)}
        />
      </div>
    </div>
  );
};
