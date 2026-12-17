import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  normalizeHex,
  isDarkBackground,
  pickReadableText,
  autoFixTextColor,
} from '../utils/colorContrast';

/* Re-exported for existing consumers (ThemeStudio). */
export { normalizeHex };
export const isDarkColor = isDarkBackground;

/* ==========================================================================
   SultiAI Appearance engine
   - theme:     preset palette or a user-built custom theme
   - mode:      light | dark | system (drives the .dark variant class)
   - accent:    'default' or any #RRGGBB override applied app-wide
   - prefs:     font size, interface density, reduce motion
   Everything persists to localStorage and is applied to <html> attributes
   + inline custom properties. An inline script in index.html performs the
   same resolution before hydration to prevent theme flash.
   ========================================================================== */

export type PresetTheme = 'warm-paper' | 'midnight-slate' | 'forest-sage' | 'high-contrast';
export type ThemeId = PresetTheme | 'custom';
export type ThemeMode = 'light' | 'dark' | 'system';
export type FontSizePref = 'small' | 'medium' | 'large';
export type DensityPref = 'compact' | 'comfortable';

export interface CustomTheme {
  id: string;
  name: string;
  background: string;
  surface: string;
  accent: string;
  text: string;
  border: string;
  /** Auto-detected from background luminance at save time. */
  dark: boolean;
}

export interface AppearancePrefs {
  fontSize: FontSizePref;
  density: DensityPref;
  reduceMotion: boolean;
}

export const PRESET_THEMES: PresetTheme[] = [
  'warm-paper',
  'midnight-slate',
  'forest-sage',
  'high-contrast',
];

export const ACCENT_SWATCHES = [
  { name: 'Red', value: '#DC2626' },
  { name: 'Orange', value: '#EA580C' },
  { name: 'Yellow', value: '#EAB308' },
  { name: 'Green', value: '#16A34A' },
  { name: 'Blue', value: '#2563EB' },
  { name: 'Indigo', value: '#4F46E5' },
  { name: 'Violet', value: '#7C3AED' },
] as const;

const DARK_PRESETS = new Set<PresetTheme>(['midnight-slate', 'high-contrast']);

const THEME_META: Record<ThemeId, { label: string; description: string; themeColor: string }> = {
  'warm-paper': {
    label: 'Warm Paper',
    description: 'Warm off-white with deep teal accents',
    themeColor: '#FAF8F5',
  },
  'midnight-slate': {
    label: 'Midnight Slate',
    description: 'Deep slate with warm amber accents',
    themeColor: '#0F172A',
  },
  'forest-sage': {
    label: 'Forest Sage',
    description: 'Soft sage green with deep forest accents',
    themeColor: '#F2F5F2',
  },
  'high-contrast': {
    label: 'High Contrast',
    description: 'Maximum readability, black and yellow',
    themeColor: '#000000',
  },
  custom: {
    label: 'Custom',
    description: 'Your personal theme',
    themeColor: '#FAF8F5',
  },
};

export const themeMeta = (theme: ThemeId) => THEME_META[theme];

/* ------------------------------ storage -------------------------------- */

const K = {
  theme: 'sultiai-theme',
  mode: 'sultiai-theme-mode',
  accent: 'sultiai-accent-color',
  customs: 'sultiai-custom-themes',
  prefs: 'sultiai-appearance-preferences',
  legacyTheme: 'sultiai_theme_preference',
} as const;

const DEFAULT_PREFS: AppearancePrefs = {
  fontSize: 'medium',
  density: 'comfortable',
  reduceMotion: false,
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function migrateLegacyTheme(): { theme: ThemeId; customId: string | null } {
  try {
    const legacy = localStorage.getItem(K.legacyTheme);
    if (
      legacy === 'warm-paper' ||
      legacy === 'midnight-slate' ||
      legacy === 'forest-sage' ||
      legacy === 'high-contrast'
    ) {
      return { theme: legacy, customId: null };
    }
  } catch {
    /* ignore */
  }
  const saved = localStorage.getItem(K.theme);
  if (saved === 'custom') return { theme: 'custom', customId: null };
  if (saved && (PRESET_THEMES as string[]).includes(saved)) {
    return { theme: saved as PresetTheme, customId: null };
  }
  // Legacy light/dark/system mapping.
  try {
    const legacyMode = localStorage.getItem(K.legacyTheme);
    if (legacyMode === 'dark') return { theme: 'midnight-slate', customId: null };
  } catch {
    /* ignore */
  }
  return { theme: 'warm-paper', customId: null };
}

function readMode(): ThemeMode {
  try {
    const m = localStorage.getItem(K.mode);
    return m === 'light' || m === 'dark' || m === 'system' ? m : 'system';
  } catch {
    return 'system';
  }
}

function readAccent(): string {
  try {
    const a = localStorage.getItem(K.accent);
    return a && /^#[0-9a-fA-F]{6}$/.test(a) ? a.toUpperCase() : 'default';
  } catch {
    return 'default';
  }
}

function readCustoms(): CustomTheme[] {
  const list = readJSON<CustomTheme[]>(K.customs, []);
  return Array.isArray(list) ? list.filter((t) => t && t.id && t.name) : [];
}

function readPrefs(): AppearancePrefs {
  const p = readJSON<Partial<AppearancePrefs>>(K.prefs, {});
  return {
    fontSize: p.fontSize === 'small' || p.fontSize === 'large' ? p.fontSize : 'medium',
    density: p.density === 'compact' ? 'compact' : 'comfortable',
    reduceMotion: p.reduceMotion === true,
  };
}

/* ------------------------------ context --------------------------------- */

interface ThemeContextType {
  /** Active theme id — a preset or 'custom'. */
  theme: ThemeId;
  presetTheme: PresetTheme;
  activeCustomTheme: CustomTheme | null;
  customThemes: CustomTheme[];
  mode: ThemeMode;
  /** Resolved dark appearance (mode dark/system-dark OR inherently dark theme). */
  isDark: boolean;
  accent: string; // 'default' or #RRGGBB
  prefs: AppearancePrefs;

  setPresetTheme: (t: PresetTheme) => void;
  selectCustomTheme: (id: string | null) => void;
  saveCustomTheme: (t: Omit<CustomTheme, 'id' | 'dark'>) => CustomTheme;
  updateCustomTheme: (id: string, t: Omit<CustomTheme, 'id' | 'dark'>) => void;
  deleteCustomTheme: (id: string) => void;
  setMode: (m: ThemeMode) => void;
  setAccent: (a: string) => void;
  setPrefs: (p: Partial<AppearancePrefs>) => void;
  /** Live-preview unsaved custom colors; pass null to restore active theme. */
  previewCustomTheme: (draft: Omit<CustomTheme, 'id' | 'dark'> | null) => void;
  resetAppearance: () => void;

  /* Legacy API kept for older call sites. */
  themeMode: 'light' | 'dark';
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [{ theme, customId: initialCustomId }] = useState(() => migrateLegacyTheme());
  const [presetTheme, setPresetThemeState] = useState<PresetTheme>(
    theme === 'custom' ? 'warm-paper' : (theme as PresetTheme)
  );
  const [activeCustomId, setActiveCustomId] = useState<string | null>(
    theme === 'custom' ? initialCustomId : null
  );
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>(readCustoms);
  const [mode, setModeState] = useState<ThemeMode>(readMode);
  const [accent, setAccentState] = useState<string>(readAccent);
  const [prefs, setPrefsState] = useState<AppearancePrefs>(readPrefs);
  const [systemDark, setSystemDark] = useState<boolean>(() => {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  /** Bumped to force the apply-effect to re-run (e.g. after preview cancel). */
  const [nonce, setNonce] = useState(0);

  const customThemesRef = useRef(customThemes);
  customThemesRef.current = customThemes;

  const activeCustomTheme = useMemo(
    () => (activeCustomId ? (customThemes.find((t) => t.id === activeCustomId) ?? null) : null),
    [activeCustomId, customThemes]
  );

  const modeDark = mode === 'dark' || (mode === 'system' && systemDark);

  /* Mode + preset are ONE source of truth: the resolved mode picks the
     light/dark variant of the preset, so light text vars can never be
     active over dark surfaces (or vice versa).
       - dark mode  + light preset  -> midnight-slate
       - light mode + midnight-slate -> warm-paper
       - forest-sage follows the mode the same way; high-contrast and
         custom themes carry their own darkness and are left untouched. */
  const isLightPreset = presetTheme === 'warm-paper' || presetTheme === 'forest-sage';
  const syncedPreset: PresetTheme =
    modeDark && isLightPreset
      ? 'midnight-slate'
      : !modeDark && presetTheme === 'midnight-slate'
        ? 'warm-paper'
        : presetTheme;

  const effectiveTheme: ThemeId = activeCustomTheme ? 'custom' : syncedPreset;

  const themeIsDark =
    effectiveTheme === 'custom' ? !!activeCustomTheme?.dark : DARK_PRESETS.has(syncedPreset);
  const isDark = themeIsDark;

  /* Apply everything to <html>. */
  useEffect(() => {
    const root = document.documentElement;

    root.setAttribute('data-theme', effectiveTheme);
    root.classList.toggle('dark', isDark);
    document.body?.classList.toggle('dark', isDark);

    if (accent === 'default') {
      root.style.removeProperty('--accent-user');
      root.style.removeProperty('--accent-fg-user');
    } else {
      root.style.setProperty('--accent-user', accent);
      // WCAG-based foreground for anything rendered on the accent color.
      root.style.setProperty('--accent-fg-user', pickReadableText(accent));
    }

    if (effectiveTheme === 'custom' && activeCustomTheme) {
      const t = activeCustomTheme;
      root.style.setProperty('--ct-bg', t.background);
      root.style.setProperty('--ct-surface', t.surface);
      root.style.setProperty('--ct-elevated', t.surface);
      root.style.setProperty('--ct-accent', t.accent);
      root.style.setProperty('--ct-text', t.text);
      root.style.setProperty('--ct-border', t.border);
      root.style.setProperty('--ct-on-accent', pickReadableText(t.accent));
      root.style.setProperty('--ct-scheme', t.dark ? 'dark' : 'light');
    } else {
      [
        '--ct-bg',
        '--ct-surface',
        '--ct-elevated',
        '--ct-accent',
        '--ct-text',
        '--ct-border',
        '--ct-on-accent',
        '--ct-scheme',
      ].forEach((p) => root.style.removeProperty(p));
    }

    if (prefs.fontSize === 'medium') root.removeAttribute('data-text');
    else root.setAttribute('data-text', prefs.fontSize);
    root.setAttribute('data-density', prefs.density);
    if (prefs.reduceMotion) root.setAttribute('data-motion', 'reduce');
    else root.removeAttribute('data-motion');

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      const bg =
        effectiveTheme === 'custom' && activeCustomTheme
          ? activeCustomTheme.background
          : THEME_META[effectiveTheme].themeColor;
      themeColor.setAttribute('content', bg);
    }

    try {
      localStorage.setItem(K.theme, effectiveTheme === 'custom' ? 'custom' : presetTheme);
      if (effectiveTheme === 'custom' && activeCustomId) {
        localStorage.setItem(`${K.theme}:custom-id`, activeCustomId);
      } else {
        localStorage.removeItem(`${K.theme}:custom-id`);
      }
      localStorage.setItem(K.mode, mode);
      localStorage.setItem(K.accent, accent);
      localStorage.setItem(K.customs, JSON.stringify(customThemes));
      localStorage.setItem(K.prefs, JSON.stringify(prefs));
    } catch {
      /* storage unavailable */
    }
  }, [
    effectiveTheme,
    presetTheme,
    activeCustomId,
    activeCustomTheme,
    isDark,
    mode,
    accent,
    customThemes,
    prefs,
    nonce,
  ]);

  /* Restore which custom theme was active (stored separately). */
  useEffect(() => {
    try {
      const id = localStorage.getItem(`${K.theme}:custom-id`);
      if (id && customThemesRef.current.some((t) => t.id === id)) setActiveCustomId(id);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Track OS color-scheme for system mode. */
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq?.removeEventListener?.('change', onChange);
    } catch {
      return undefined;
    }
  }, []);

  const setPresetTheme = useCallback((t: PresetTheme) => {
    setPresetThemeState(t);
    setActiveCustomId(null);
    // Keep mode synchronized with the picked palette's nature.
    setModeState(DARK_PRESETS.has(t) ? 'dark' : 'light');
  }, []);

  const selectCustomTheme = useCallback((id: string | null) => {
    setActiveCustomId(id);
    if (id) {
      const t = customThemesRef.current.find((c) => c.id === id);
      setPresetThemeState('warm-paper'); // underlying preset irrelevant while custom is active
      setModeState(t?.dark ? 'dark' : 'light');
    }
  }, []);

  const saveCustomTheme = useCallback((t: Omit<CustomTheme, 'id' | 'dark'>): CustomTheme => {
    // Guarantee readability: auto-adjust text if it fails WCAG AA on
    // either the background or the surface.
    const fixed = autoFixTextColor(t);
    const theme: CustomTheme = {
      ...t,
      text: fixed.text,
      id: `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      dark: isDarkColor(t.background),
    };
    setCustomThemes((prev) => [...prev, theme]);
    setActiveCustomId(theme.id);
    return theme;
  }, []);

  const updateCustomTheme = useCallback((id: string, t: Omit<CustomTheme, 'id' | 'dark'>) => {
    setCustomThemes((prev) =>
      prev.map((existing) =>
        existing.id === id
          ? { ...existing, ...t, text: autoFixTextColor(t).text, dark: isDarkColor(t.background) }
          : existing
      )
    );
  }, []);

  const deleteCustomTheme = useCallback((id: string) => {
    setCustomThemes((prev) => prev.filter((t) => t.id !== id));
    setActiveCustomId((prev) => (prev === id ? null : prev));
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    // Mode only drives preset palettes — leave custom themes so the switch
    // is never a silent no-op.
    setActiveCustomId(null);
  }, []);
  const setAccent = useCallback((a: string) => setAccentState(a), []);

  const setPrefs = useCallback((p: Partial<AppearancePrefs>) => {
    setPrefsState((prev) => ({ ...prev, ...p }));
  }, []);

  /** Temporarily apply unsaved custom colors for live preview. */
  const previewCustomTheme = useCallback((draft: Omit<CustomTheme, 'id' | 'dark'> | null) => {
    const root = document.documentElement;
    if (!draft) {
      // Force the apply-effect to restore the active theme completely
      // (data-theme, .dark class, --ct-* vars, accent, prefs).
      setNonce((n) => n + 1);
      return;
    }
    root.setAttribute('data-theme', 'custom');
    root.style.setProperty('--ct-bg', draft.background);
    root.style.setProperty('--ct-surface', draft.surface);
    root.style.setProperty('--ct-elevated', draft.surface);
    root.style.setProperty('--ct-accent', draft.accent);
    root.style.setProperty('--ct-text', draft.text);
    root.style.setProperty('--ct-border', draft.border);
    root.style.setProperty('--ct-on-accent', pickReadableText(draft.accent));
    const dark = isDarkColor(draft.background);
    root.style.setProperty('--ct-scheme', dark ? 'dark' : 'light');
    // Reflect the previewed palette's darkness in dark: variants too.
    root.classList.toggle('dark', dark);
    document.body?.classList.toggle('dark', dark);
  }, []);

  const resetAppearance = useCallback(() => {
    // Force a clean Light + Warm Paper state regardless of OS preference —
    // 'system' mode on a dark OS would otherwise resolve to Midnight Slate.
    setPresetThemeState('warm-paper');
    setActiveCustomId(null);
    setModeState('light');
    setAccentState('default');
    setPrefsState(DEFAULT_PREFS);
    // Bump the nonce so the apply-effect re-runs even when every state value
    // already equals the default — this also tears down any live custom-theme
    // preview (data-theme='custom', --ct-* vars, .dark class).
    setNonce((n) => n + 1);
    try {
      localStorage.removeItem(K.theme);
      localStorage.removeItem(`${K.theme}:custom-id`);
      localStorage.removeItem(K.mode);
      localStorage.removeItem(K.accent);
      localStorage.removeItem(K.customs);
      localStorage.removeItem(K.prefs);
      localStorage.removeItem(K.legacyTheme);
    } catch {
      /* ignore */
    }
  }, []);

  /* Legacy compatibility API */
  const themeMode: 'light' | 'dark' = isDark ? 'dark' : 'light';
  const setThemeMode = useCallback((m: ThemeMode) => {
    if (m === 'dark') {
      setModeState('dark');
      setPresetThemeState('midnight-slate');
      setActiveCustomId(null);
    } else if (m === 'light') {
      setModeState('light');
      setPresetThemeState('warm-paper');
      setActiveCustomId(null);
    } else {
      setModeState('system');
    }
  }, []);
  const toggleTheme = useCallback(() => {
    if (isDark) {
      setModeState('light');
      setPresetThemeState('warm-paper');
      setActiveCustomId(null);
    } else {
      setModeState('dark');
      setPresetThemeState('midnight-slate');
      setActiveCustomId(null);
    }
  }, [isDark]);

  const value = useMemo<ThemeContextType>(
    () => ({
      theme: effectiveTheme,
      presetTheme,
      activeCustomTheme,
      customThemes,
      mode,
      isDark,
      accent,
      prefs,
      setPresetTheme,
      selectCustomTheme,
      saveCustomTheme,
      updateCustomTheme,
      deleteCustomTheme,
      setMode,
      setAccent,
      setPrefs,
      previewCustomTheme,
      resetAppearance,
      themeMode,
      setThemeMode,
      toggleTheme,
    }),
    [
      effectiveTheme,
      presetTheme,
      activeCustomTheme,
      customThemes,
      mode,
      isDark,
      accent,
      prefs,
      setPresetTheme,
      selectCustomTheme,
      saveCustomTheme,
      updateCustomTheme,
      deleteCustomTheme,
      setMode,
      setAccent,
      setPrefs,
      previewCustomTheme,
      resetAppearance,
      themeMode,
      setThemeMode,
      toggleTheme,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
