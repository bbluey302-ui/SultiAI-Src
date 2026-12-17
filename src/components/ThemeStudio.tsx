import React, { useEffect, useMemo, useState } from 'react';
import {
  Sun,
  Moon,
  Monitor,
  Palette,
  Check,
  Plus,
  Trash2,
  RotateCcw,
  Type,
  Rows3,
  Wind,
  AlertTriangle,
} from 'lucide-react';
import {
  useTheme,
  PresetTheme,
  ThemeMode,
  CustomTheme,
  ACCENT_SWATCHES,
  normalizeHex,
  isDarkColor,
} from '../context/ThemeContext';
import { checkThemeContrast } from '../utils/colorContrast';
import { sounds } from '../utils/soundEffects';

/* ------------------------------------------------------------------ */
/* Small building blocks                                                */
/* ------------------------------------------------------------------ */

const SectionCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ icon, title, hint, children }) => (
  <div className="p-4 rounded-2xl border-2 border-ink/40 dark:border-white/40 bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-elevated dark:to-cyan-950/40 shadow-md space-y-3">
    <div className="flex items-center gap-2">
      <span className="text-teal-600 dark:text-teal-300">{icon}</span>
      <h3 className="text-xs font-black text-stone-900 dark:text-white font-display">{title}</h3>
    </div>
    {hint && (
      <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">{hint}</p>
    )}
    {children}
  </div>
);

const PRESET_META: Record<
  PresetTheme,
  {
    label: string;
    description: string;
    bg: string;
    surface: string;
    accent: string;
    text: string;
    border: string;
  }
> = {
  'warm-paper': {
    label: 'Warm Paper',
    description: 'Warm off-white · deep teal',
    bg: '#FAF8F5',
    surface: '#FFFFFF',
    accent: '#0F766E',
    text: '#1C1917',
    border: '#E5E0D8',
  },
  'midnight-slate': {
    label: 'Midnight Slate',
    description: 'Deep slate · warm amber',
    bg: '#0F172A',
    surface: '#1E293B',
    accent: '#F59E0B',
    text: '#F8FAFC',
    border: '#334155',
  },
  'forest-sage': {
    label: 'Forest Sage',
    description: 'Soft sage · deep forest',
    bg: '#F2F5F2',
    surface: '#FFFFFF',
    accent: '#2D6A4F',
    text: '#1B2620',
    border: '#D4DDD4',
  },
  'high-contrast': {
    label: 'High Contrast',
    description: 'Pure black · safety yellow',
    bg: '#000000',
    surface: '#121212',
    accent: '#FACC15',
    text: '#FFFFFF',
    border: '#FFFFFF',
  },
};

/** Compact palette preview: bg field, elevated card, accent chip, text line. */
const SwatchPreview: React.FC<{
  bg: string;
  surface: string;
  accent: string;
  text: string;
  border: string;
  active?: boolean;
}> = ({ bg, surface, accent, text, border, active }) => (
  <div
    className="relative h-16 w-full overflow-hidden rounded-xl border"
    style={{ backgroundColor: bg, borderColor: border }}
  >
    <div
      className="absolute left-2 top-2 h-10 w-16 rounded-md border shadow-sm"
      style={{ backgroundColor: surface, borderColor: border }}
    >
      <div className="m-1.5 h-1 w-8 rounded-full" style={{ backgroundColor: text, opacity: 0.7 }} />
      <div
        className="ml-1.5 mt-1 h-1 w-5 rounded-full"
        style={{ backgroundColor: text, opacity: 0.35 }}
      />
      <div
        className="absolute bottom-1.5 right-1.5 h-3.5 w-3.5 rounded-full border border-black/10"
        style={{ backgroundColor: accent }}
      />
    </div>
    {active && (
      <div
        className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-black/10 shadow-sm"
        style={{ backgroundColor: accent }}
      >
        <Check
          className="h-3 w-3"
          style={{ color: luminanceSafe(accent) > 0.6 ? '#101418' : '#fff' }}
          strokeWidth={3.5}
        />
      </div>
    )}
  </div>
);

function luminanceSafe(hex: string): number {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/* ------------------------------------------------------------------ */
/* Color field: native picker + validated HEX input                     */
/* ------------------------------------------------------------------ */

const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => {
  const [text, setText] = useState(value);
  const [error, setError] = useState(false);

  useEffect(() => setText(value), [value]);

  const commit = (raw: string) => {
    const hex = normalizeHex(raw);
    if (hex) {
      setError(false);
      setText(hex);
      onChange(hex);
    } else {
      setError(true);
    }
  };

  return (
    <label className="flex items-center gap-2.5">
      <input
        type="color"
        value={normalizeHex(value) ?? '#888888'}
        onChange={(e) => {
          setError(false);
          setText(e.target.value.toUpperCase());
          onChange(e.target.value.toUpperCase());
        }}
        className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border-2 border-ink/40 bg-white p-1 dark:bg-elevated"
        aria-label={`${label} color picker`}
      />
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-black uppercase tracking-wide text-stone-500 dark:text-stone-400">
          {label}
        </div>
        <input
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
            const hex = normalizeHex(e.target.value);
            if (hex) onChange(hex);
          }}
          onBlur={() => commit(text)}
          onKeyDown={(e) => e.key === 'Enter' && commit(text)}
          spellCheck={false}
          className={`w-full rounded-lg border-2 bg-white/80 px-2.5 py-1.5 font-mono text-xs font-bold text-stone-800 outline-none transition-colors dark:bg-white/5 dark:text-stone-200 ${
            error
              ? 'border-rose-500 focus:ring-2 focus:ring-rose-400/40'
              : 'border-ink/30 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25 dark:border-white/25'
          }`}
          aria-label={`${label} hex value`}
        />
      </div>
      {error && <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />}
    </label>
  );
};

/* ------------------------------------------------------------------ */
/* Theme Studio                                                         */
/* ------------------------------------------------------------------ */

type DraftTheme = Omit<CustomTheme, 'id' | 'dark'>;

const DEFAULT_DRAFT: DraftTheme = {
  name: 'My Theme',
  background: '#FAF8F5',
  surface: '#FFFFFF',
  accent: '#0F766E',
  text: '#1C1917',
  border: '#E5E0D8',
};

export const ThemeStudio: React.FC = () => {
  const {
    theme,
    presetTheme,
    activeCustomTheme,
    customThemes,
    mode,
    accent,
    prefs,
    isDark,
    setPresetTheme,
    selectCustomTheme,
    saveCustomTheme,
    deleteCustomTheme,
    setMode,
    setAccent,
    setPrefs,
    previewCustomTheme,
    resetAppearance,
    updateCustomTheme,
  } = useTheme();

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftTheme>(DEFAULT_DRAFT);
  const [customHex, setCustomHex] = useState('');
  const [customHexError, setCustomHexError] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const draftDark = useMemo(() => isDarkColor(draft.background), [draft.background]);

  /* WCAG contrast check — warns live; text auto-adjusts on save. */
  const contrastIssues = useMemo(() => checkThemeContrast(draft), [draft]);
  const needsTextFix = contrastIssues.some((i) => i.pair !== 'accent-foreground');

  /* Live-preview draft colors on the whole app while the builder is open. */
  useEffect(() => {
    if (builderOpen) previewCustomTheme(draft);
    return () => {
      if (builderOpen) previewCustomTheme(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builderOpen, draft]);

  /* If the builder closes via unmount, restore the active theme. */
  useEffect(() => () => previewCustomTheme(null), [previewCustomTheme]);

  const openBuilder = (existing?: CustomTheme) => {
    sounds.playTap();
    if (existing) {
      setEditingId(existing.id);
      setDraft({
        name: existing.name,
        background: existing.background,
        surface: existing.surface,
        accent: existing.accent,
        text: existing.text,
        border: existing.border,
      });
    } else {
      setEditingId(null);
      setDraft({ ...DEFAULT_DRAFT, name: `My Theme ${customThemes.length + 1}` });
    }
    setBuilderOpen(true);
  };

  const closeBuilder = (apply: boolean) => {
    sounds.playTap();
    if (apply) {
      const name = draft.name.trim() || 'Custom Theme';
      const payload = {
        name,
        background: draft.background,
        surface: draft.surface,
        accent: draft.accent,
        text: draft.text,
        border: draft.border,
      };
      if (editingId) {
        updateCustomTheme(editingId, payload);
        selectCustomTheme(editingId);
      } else {
        saveCustomTheme(payload);
      }
    }
    previewCustomTheme(null);
    setBuilderOpen(false);
    setEditingId(null);
  };

  const applyCustomHex = () => {
    const hex = normalizeHex(customHex);
    if (hex) {
      setCustomHexError(false);
      setCustomHex('');
      setAccent(hex);
    } else {
      setCustomHexError(true);
    }
  };

  const MODE_OPTIONS: { id: ThemeMode; label: string; icon: React.ReactNode; active: string }[] = [
    {
      id: 'light',
      label: 'Light',
      icon: <Sun className="w-4 h-4" />,
      active: 'bg-amber-100 border-amber-400 text-amber-950',
    },
    {
      id: 'dark',
      label: 'Dark',
      icon: <Moon className="w-4 h-4" />,
      active: 'bg-indigo-100 border-indigo-400 text-indigo-950',
    },
    {
      id: 'system',
      label: 'System',
      icon: <Monitor className="w-4 h-4" />,
      active: 'bg-teal-100 border-teal-500 text-teal-950',
    },
  ];

  return (
    <div className="space-y-3">
      {/* 1 — Appearance Mode */}
      <SectionCard
        icon={<Monitor className="w-4 h-4" />}
        title="Appearance Mode"
        hint="Light, Dark, or follow your device's system preference."
      >
        <div className="grid grid-cols-3 gap-2">
          {MODE_OPTIONS.map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  sounds.playTap();
                  setMode(opt.id);
                }}
                className={`p-2.5 rounded-2xl border-2 text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  active
                    ? `${opt.active} font-black shadow-sm ring-2 ring-teal-400/40`
                    : 'bg-white/60 dark:bg-white/5 border-ink/25 dark:border-white/25 text-stone-600 dark:text-stone-300 hover:border-teal-400/60 active:scale-[0.98]'
                }`}
              >
                {opt.icon}
                <span className="text-[11px] font-bold">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </SectionCard>

      {/* 2 — Preset Themes */}
      <SectionCard
        icon={<Palette className="w-4 h-4" />}
        title="Preset Themes"
        hint="Four crafted palettes. Picking one also switches to its native light/dark variant."
      >
        <div className="grid grid-cols-2 gap-2.5">
          {(Object.keys(PRESET_META) as PresetTheme[]).map((id) => {
            const meta = PRESET_META[id];
            const active = theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  sounds.playTap();
                  setPresetTheme(id);
                }}
                className={`rounded-2xl border-2 p-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-brand bg-brand-soft/60 shadow-md ring-2 ring-brand/40'
                    : 'border-ink/30 dark:border-white/30 bg-white/60 dark:bg-white/5 hover:border-brand/50 active:scale-[0.98]'
                }`}
              >
                <SwatchPreview
                  bg={meta.bg}
                  surface={meta.surface}
                  accent={meta.accent}
                  text={meta.text}
                  border={meta.border}
                  active={active}
                />
                <div className="mt-1.5 min-w-0">
                  <div
                    className={`truncate text-[11px] font-black ${
                      active ? 'text-brand' : 'text-stone-800 dark:text-stone-200'
                    }`}
                  >
                    {meta.label}
                  </div>
                  <div className="truncate text-[9.5px] text-stone-500 dark:text-stone-400">
                    {meta.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </SectionCard>

      {/* 3 — Accent Colors */}
      <SectionCard
        icon={<Palette className="w-4 h-4" />}
        title="Accent Color"
        hint="Buttons, links, active nav, and focus rings follow this accent. Backgrounds stay unchanged."
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_SWATCHES.map((sw) => {
            const active = accent === sw.value;
            return (
              <button
                key={sw.value}
                type="button"
                title={sw.name}
                aria-label={`Accent ${sw.name}`}
                onClick={() => {
                  sounds.playTap();
                  setAccent(sw.value);
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all cursor-pointer active:scale-95 ${
                  active
                    ? 'border-stone-900 ring-2 ring-offset-2 ring-stone-900/60 dark:border-white dark:ring-white/60'
                    : 'border-black/15 hover:scale-110'
                }`}
                style={{ backgroundColor: sw.value }}
              >
                {active && <Check className="h-4 w-4 text-white drop-shadow" strokeWidth={3.5} />}
              </button>
            );
          })}
          {/* Custom HEX */}
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={normalizeHex(accent === 'default' ? '#0F766E' : accent) ?? '#0F766E'}
              onChange={(e) => setAccent(e.target.value.toUpperCase())}
              className="h-9 w-9 cursor-pointer rounded-full border-2 border-dashed border-ink/40 bg-white p-0.5 dark:bg-elevated"
              title="Pick custom accent"
              aria-label="Custom accent color picker"
            />
            <input
              type="text"
              value={customHex}
              onChange={(e) => {
                setCustomHex(e.target.value);
                setCustomHexError(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && applyCustomHex()}
              placeholder="#RRGGBB"
              spellCheck={false}
              className={`w-20 rounded-full border-2 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] font-bold text-stone-800 outline-none dark:bg-white/5 dark:text-stone-200 ${
                customHexError
                  ? 'border-rose-500'
                  : 'border-ink/30 focus:border-teal-500 dark:border-white/25'
              }`}
              aria-label="Custom accent hex"
            />
          </div>
          {accent !== 'default' && (
            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                setAccent('default');
              }}
              className="rounded-full border-2 border-ink/40 px-3 py-1.5 text-[10px] font-black text-stone-600 transition-all hover:bg-stone-100 active:scale-[0.97] dark:border-white/40 dark:text-stone-300 dark:hover:bg-white/10"
            >
              Theme default
            </button>
          )}
        </div>
      </SectionCard>

      {/* 4 — Custom Theme Builder */}
      <SectionCard
        icon={<Plus className="w-4 h-4" />}
        title="Custom Theme Builder"
        hint="Changes preview live on the whole app. Apply to save, Cancel to discard."
      >
        {!builderOpen ? (
          <button
            type="button"
            onClick={() => openBuilder()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-teal-400/70 bg-teal-50/60 px-4 py-3 text-xs font-black text-teal-800 transition-all hover:bg-teal-100/70 active:scale-[0.98] dark:border-teal-500/50 dark:bg-teal-950/40 dark:text-teal-200"
          >
            <Plus className="w-4 h-4" /> Build a custom theme
          </button>
        ) : (
          <div className="space-y-3">
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="Theme name"
              className="w-full rounded-xl border-2 border-ink/30 bg-white/80 px-3 py-2 text-sm font-black text-stone-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/25 dark:border-white/25 dark:bg-white/5 dark:text-stone-100"
              aria-label="Custom theme name"
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <ColorField
                label="Background"
                value={draft.background}
                onChange={(v) => setDraft((d) => ({ ...d, background: v }))}
              />
              <ColorField
                label="Surface / Card"
                value={draft.surface}
                onChange={(v) => setDraft((d) => ({ ...d, surface: v }))}
              />
              <ColorField
                label="Accent"
                value={draft.accent}
                onChange={(v) => setDraft((d) => ({ ...d, accent: v }))}
              />
              <ColorField
                label="Text"
                value={draft.text}
                onChange={(v) => setDraft((d) => ({ ...d, text: v }))}
              />
              <ColorField
                label="Border"
                value={draft.border}
                onChange={(v) => setDraft((d) => ({ ...d, border: v }))}
              />
            </div>

            {/* Live preview card */}
            <div
              className="rounded-xl border-2 p-3"
              style={{ backgroundColor: draft.background, borderColor: draft.border }}
            >
              <div
                className="rounded-lg border p-2.5 shadow-sm"
                style={{ backgroundColor: draft.surface, borderColor: draft.border }}
              >
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full" style={{ backgroundColor: draft.accent }} />
                  <span className="text-[11px] font-black" style={{ color: draft.text }}>
                    Preview — {draft.name || 'Untitled'}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 w-3/4 rounded-full"
                  style={{ backgroundColor: draft.text, opacity: 0.7 }}
                />
                <div
                  className="mt-1 h-1.5 w-1/2 rounded-full"
                  style={{ backgroundColor: draft.text, opacity: 0.35 }}
                />
                <button
                  type="button"
                  className="mt-2 rounded-full px-3 py-1 text-[10px] font-black"
                  style={{
                    backgroundColor: draft.accent,
                    color: luminanceSafe(draft.accent) > 0.6 ? '#101418' : '#fff',
                  }}
                >
                  Sample button
                </button>
              </div>
              <p
                className="mt-1.5 text-center text-[9.5px] font-bold"
                style={{ color: draft.text, opacity: 0.6 }}
              >
                {draftDark ? 'Dark variant detected' : 'Light variant detected'} — applies app-wide
              </p>
            </div>

            {/* Contrast warning — WCAG AA enforcement */}
            {contrastIssues.length > 0 && (
              <div className="rounded-xl border-2 border-amber-400/80 bg-amber-50/90 p-2.5 text-[10.5px] font-semibold leading-relaxed text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/50 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-black">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Contrast warning
                </div>
                <ul className="mt-1 list-disc pl-4">
                  {contrastIssues.map((issue) => (
                    <li key={issue.pair}>
                      {issue.pair === 'text-background' &&
                        `Text vs background: ${issue.ratio.toFixed(1)}:1 (needs 4.5:1)`}
                      {issue.pair === 'text-surface' &&
                        `Text vs card surface: ${issue.ratio.toFixed(1)}:1 (needs 4.5:1)`}
                      {issue.pair === 'accent-foreground' &&
                        `Text on accent buttons may be hard to read (${issue.ratio.toFixed(1)}:1)`}
                    </li>
                  ))}
                </ul>
                {needsTextFix && (
                  <p className="mt-1 font-bold">
                    Text color will auto-adjust to the most readable option when you apply.
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => closeBuilder(true)}
                className="flex-1 rounded-2xl border-2 border-teal-600 bg-teal-600 px-4 py-2.5 text-xs font-black text-on-brand shadow-md transition-all hover:bg-teal-700 active:scale-[0.98]"
              >
                {editingId ? 'Save Changes' : 'Apply Theme'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft({ ...DEFAULT_DRAFT, name: draft.name });
                  sounds.playTap();
                }}
                className="rounded-2xl border-2 border-ink/40 px-4 py-2.5 text-xs font-black text-stone-600 transition-all hover:bg-stone-100 active:scale-[0.97] dark:border-white/40 dark:text-stone-300 dark:hover:bg-white/10"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => closeBuilder(false)}
                className="rounded-2xl border-2 border-ink/40 px-4 py-2.5 text-xs font-black text-stone-600 transition-all hover:bg-stone-100 active:scale-[0.97] dark:border-white/40 dark:text-stone-300 dark:hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      {/* 5 — Saved Custom Themes */}
      {customThemes.length > 0 && (
        <SectionCard icon={<Palette className="w-4 h-4" />} title="Saved Custom Themes">
          <div className="space-y-2">
            {customThemes.map((t) => {
              const active = theme === 'custom' && activeCustomTheme?.id === t.id;
              const confirming = confirmDeleteId === t.id;
              return (
                <div
                  key={t.id}
                  className={`flex items-center gap-2.5 rounded-2xl border-2 p-2 transition-all ${
                    active
                      ? 'border-brand bg-brand-soft/50 ring-2 ring-brand/30'
                      : 'border-ink/25 dark:border-white/25 bg-white/50 dark:bg-white/5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playTap();
                      selectCustomTheme(t.id);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className="h-8 w-8 shrink-0 rounded-lg border border-black/10"
                      style={{ backgroundColor: t.background }}
                    >
                      <span
                        className="ml-4 mt-4 block h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/10"
                        style={{ backgroundColor: t.accent }}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-black text-stone-800 dark:text-stone-100">
                        {t.name}
                      </span>
                      <span className="block text-[9.5px] text-stone-500 dark:text-stone-400">
                        {t.dark ? 'Dark' : 'Light'} · tap to apply
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openBuilder(t)}
                    className="rounded-lg border border-ink/30 px-2 py-1 text-[9.5px] font-black text-stone-600 transition-all hover:bg-stone-100 active:scale-95 dark:border-white/30 dark:text-stone-300 dark:hover:bg-white/10"
                  >
                    Edit
                  </button>
                  {confirming ? (
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playTap();
                        deleteCustomTheme(t.id);
                        setConfirmDeleteId(null);
                      }}
                      className="rounded-lg border-2 border-rose-500 bg-rose-500 px-2 py-1 text-[9.5px] font-black text-white transition-all hover:bg-rose-600 active:scale-95"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playTap();
                        setConfirmDeleteId(t.id);
                        setTimeout(() => setConfirmDeleteId((c) => (c === t.id ? null : c)), 3000);
                      }}
                      className="rounded-lg border border-ink/30 p-1.5 text-stone-500 transition-all hover:border-rose-400 hover:text-rose-500 active:scale-95 dark:border-white/30 dark:text-stone-400"
                      aria-label={`Delete ${t.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* 6 — Interface Preferences */}
      <SectionCard icon={<Type className="w-4 h-4" />} title="Interface Preferences">
        {/* Font size */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-stone-500 dark:text-stone-400">
            <Type className="h-3 w-3" /> Font size
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['small', 'medium', 'large'] as const).map((size) => {
              const active = prefs.fontSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    sounds.playTap();
                    setPrefs({ fontSize: size });
                  }}
                  className={`rounded-xl border-2 py-2 text-xs font-black capitalize transition-all cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'border-brand bg-brand-soft/60 text-brand shadow-sm'
                      : 'border-ink/30 bg-white/60 text-stone-600 hover:border-brand/50 dark:border-white/30 dark:bg-white/5 dark:text-stone-300'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>

        {/* Density */}
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-stone-500 dark:text-stone-400">
            <Rows3 className="h-3 w-3" /> Interface density
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['compact', 'comfortable'] as const).map((d) => {
              const active = prefs.density === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    sounds.playTap();
                    setPrefs({ density: d });
                  }}
                  className={`rounded-xl border-2 py-2 text-xs font-black capitalize transition-all cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'border-brand bg-brand-soft/60 text-brand shadow-sm'
                      : 'border-ink/30 bg-white/60 text-stone-600 hover:border-brand/50 dark:border-white/30 dark:bg-white/5 dark:text-stone-300'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reduce motion */}
        <button
          type="button"
          onClick={() => {
            sounds.playTap();
            setPrefs({ reduceMotion: !prefs.reduceMotion });
          }}
          className={`flex w-full items-center justify-between rounded-xl border-2 px-3 py-2.5 transition-all cursor-pointer active:scale-[0.99] ${
            prefs.reduceMotion
              ? 'border-brand bg-brand-soft/60'
              : 'border-ink/30 bg-white/60 dark:border-white/30 dark:bg-white/5'
          }`}
          role="switch"
          aria-checked={prefs.reduceMotion}
        >
          <span className="flex items-center gap-2 text-xs font-black text-stone-800 dark:text-stone-100">
            <Wind className="h-4 w-4 text-teal-600 dark:text-teal-300" />
            Reduce motion
          </span>
          <span
            className={`relative h-6 w-11 rounded-full border-2 transition-colors ${
              prefs.reduceMotion
                ? 'border-brand bg-brand'
                : 'border-ink/30 bg-stone-200 dark:border-white/30 dark:bg-white/10'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                prefs.reduceMotion ? 'left-[22px]' : 'left-0.5'
              }`}
            />
          </span>
        </button>
      </SectionCard>

      {/* 7 — Reset Appearance */}
      <div className="rounded-2xl border-2 border-rose-300/70 bg-rose-50/60 p-4 dark:border-rose-500/40 dark:bg-rose-950/30">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-black text-rose-900 dark:text-rose-200 font-display">
              Reset Appearance
            </h3>
            <p className="text-[10.5px] text-rose-700/80 dark:text-rose-300/70">
              Restore Light mode + Warm Paper, default accent, and clear saved custom themes.
            </p>
          </div>
          {confirmReset ? (
            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                resetAppearance();
                setBuilderOpen(false);
                setEditingId(null);
                setDraft(DEFAULT_DRAFT);
                setConfirmReset(false);
              }}
              className="shrink-0 rounded-xl border-2 border-rose-600 bg-rose-600 px-3 py-2 text-[11px] font-black text-white shadow-sm transition-all hover:bg-rose-700 active:scale-[0.97]"
            >
              Confirm reset
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                sounds.playTap();
                setConfirmReset(true);
                setTimeout(() => setConfirmReset(false), 3500);
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-rose-400 bg-white/70 px-3 py-2 text-[11px] font-black text-rose-700 transition-all hover:bg-rose-100 active:scale-[0.97] dark:border-rose-500/50 dark:bg-white/5 dark:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ThemeStudio;
