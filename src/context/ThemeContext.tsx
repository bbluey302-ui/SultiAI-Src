import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppTheme = 'warm-paper' | 'midnight-slate' | 'forest-sage' | 'high-contrast';

/** Legacy modes from the previous light/dark/system selector. */
export type ThemeMode = 'light' | 'dark' | 'system';

export const APP_THEMES: AppTheme[] = [
  'warm-paper',
  'midnight-slate',
  'forest-sage',
  'high-contrast',
];

const DARK_THEMES = new Set<AppTheme>(['midnight-slate', 'high-contrast']);

const THEME_META: Record<AppTheme, { label: string; description: string; themeColor: string }> = {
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
};

export const themeMeta = (theme: AppTheme) => THEME_META[theme];

function migrateLegacyTheme(saved: string | null): AppTheme {
  switch (saved) {
    case 'dark':
      return 'midnight-slate';
    case 'forest-sage':
    case 'high-contrast':
    case 'midnight-slate':
    case 'warm-paper':
      return saved;
    default:
      // 'light', 'system', missing, or unknown -> default light theme
      return 'warm-paper';
  }
}

interface ThemeContextType {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  isDark: boolean;
  /** Legacy API kept for older call sites. */
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = 'sultiai_theme_preference';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    try {
      return migrateLegacyTheme(localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      return 'warm-paper';
    }
  });

  const [isDark, setIsDark] = useState<boolean>(DARK_THEMES.has(theme));

  // Apply data-theme + .dark class to <html>. The same logic runs in an
  // inline <head> script (index.html) so there is no flash before hydration.
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    const dark = DARK_THEMES.has(theme);
    setIsDark(dark);
    root.classList.toggle('dark', dark);
    document.body.classList.toggle('dark', dark);

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', THEME_META[theme].themeColor);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setTheme = (next: AppTheme) => setThemeState(next);

  // Legacy light/dark/system mapping for compatibility.
  const setThemeMode = (mode: ThemeMode) => {
    if (mode === 'dark') setThemeState('midnight-slate');
    else if (mode === 'light') setThemeState('warm-paper');
    else setThemeState('warm-paper'); // 'system' resolves to default light
  };

  const themeMode: ThemeMode = isDark ? 'dark' : 'light';

  const toggleTheme = () => {
    setThemeState(isDark ? 'warm-paper' : 'midnight-slate');
  };

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme, isDark, themeMode, setThemeMode, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
