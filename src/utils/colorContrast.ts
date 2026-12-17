/* ==========================================================================
   WCAG color contrast utilities
   Used by the theme engine to guarantee readable foreground/background
   pairings for presets, accent overrides, and user-built custom themes.
   ========================================================================== */

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3)
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function normalizeHex(input: string): string | null {
  const rgb = hexToRgb(input);
  if (!rgb) return null;
  return (
    '#' +
    rgb
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** WCAG 2.x relative luminance (0 = black, 1 = white). */
export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 1;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colors (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export const DARK_TEXT = '#0F172A';
export const LIGHT_TEXT = '#FFFFFF';

/** Pick the more readable of dark/light text for a background (WCAG-based). */
export function pickReadableText(background: string): string {
  const dark = contrastRatio(DARK_TEXT, background);
  const light = contrastRatio(LIGHT_TEXT, background);
  return dark >= light ? DARK_TEXT : LIGHT_TEXT;
}

/** Best achievable contrast for text on `bg` using dark or light text. */
export function bestTextContrast(bg: string): number {
  return Math.max(contrastRatio(DARK_TEXT, bg), contrastRatio(LIGHT_TEXT, bg));
}

/** True when bg is dark enough that light text is the readable choice. */
export function isDarkBackground(hex: string): boolean {
  return relativeLuminance(hex) < 0.42;
}

export interface ContrastIssue {
  /** Which pairing failed. */
  pair: 'text-background' | 'text-surface' | 'accent-foreground';
  ratio: number;
  required: number;
}

/**
 * Validate a custom theme's readability.
 * Returns issues for pairings below `minRatio` (default WCAG AA 4.5).
 */
export function checkThemeContrast(
  theme: { background: string; surface: string; text: string; accent: string },
  minRatio = 4.5
): ContrastIssue[] {
  const issues: ContrastIssue[] = [];
  const bgText = contrastRatio(theme.text, theme.background);
  if (bgText < minRatio) {
    issues.push({ pair: 'text-background', ratio: bgText, required: minRatio });
  }
  const surfaceText = contrastRatio(theme.text, theme.surface);
  if (surfaceText < minRatio) {
    issues.push({ pair: 'text-surface', ratio: surfaceText, required: minRatio });
  }
  const accentFg = contrastRatio(pickReadableText(theme.accent), theme.accent);
  if (accentFg < 3) {
    // Accent is mid-luminance; even best-choice text struggles — warn only.
    issues.push({ pair: 'accent-foreground', ratio: accentFg, required: 3 });
  }
  return issues;
}

/**
 * Auto-adjust a custom theme's text color so it reads on both the
 * background and the surface. Returns the corrected text hex.
 */
export function autoFixTextColor(theme: { background: string; surface: string; text: string }): {
  text: string;
  adjusted: boolean;
} {
  const candidates = [DARK_TEXT, LIGHT_TEXT, theme.text];
  let best = theme.text;
  let bestScore = Math.min(
    contrastRatio(theme.text, theme.background),
    contrastRatio(theme.text, theme.surface)
  );
  for (const c of candidates) {
    const score = Math.min(contrastRatio(c, theme.background), contrastRatio(c, theme.surface));
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return { text: best, adjusted: best !== theme.text };
}
