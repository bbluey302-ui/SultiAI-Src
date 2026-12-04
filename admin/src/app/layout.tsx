import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { cookies } from 'next/headers';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: {
    default: 'SultiAI Admin',
    template: '%s · SultiAI Admin',
  },
  description: 'Administration dashboard for the SultiAI platform.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0b0f14' },
    { media: '(prefers-color-scheme: light)', color: '#f6f8fa' },
  ],
};

const VALID_THEMES = new Set([
  'midnightTeal',
  'warmCyberSunset',
  'obsidianEmerald',
  'softAcademicLight',
]);
const LIGHT_THEMES = new Set(['softAcademicLight']);

/**
 * Applies the stored theme before first paint — server-side, with no script.
 *
 * The palette is defined in CSS on `[data-theme="..."]`. The theme id is
 * mirrored into a cookie by ThemeProvider.setTheme, so the server can stamp
 * the correct attribute into the initial HTML. This replaces the old inline
 * bootstrap script, which React 19 dev mode rejects inside components.
 */
async function serverTheme(): Promise<{ id: string; family: 'dark' | 'light' }> {
  try {
    const store = await cookies();
    const stored = store.get('sultiai_admin_theme')?.value;
    if (stored && VALID_THEMES.has(stored)) {
      return { id: stored, family: LIGHT_THEMES.has(stored) ? 'light' : 'dark' };
    }
  } catch {
    /* cookies() unavailable outside a request scope */
  }
  return { id: 'midnightTeal', family: 'dark' };
}

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const theme = await serverTheme();
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-theme={theme.id}
      data-theme-family={theme.family}
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="min-h-full antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
