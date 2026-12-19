// Philippine dialect catalog for the Dialect Map.
// Colors are used for choropleth fills and filter pills; greetings are
// static sample phrases shown in the region detail card.

export interface PhilippineDialect {
  id: string;
  label: string;
  color: string;
  /** Provinces/regions where this dialect is commonly spoken (display hints). */
  areas: string;
  greetings: string[];
}

export const PHILIPPINE_DIALECTS: PhilippineDialect[] = [
  {
    id: 'cebuano',
    label: 'Cebuano / Bisaya',
    color: '#0ea5e9',
    areas: 'Visayas & Mindanao',
    greetings: ['Kumusta ka?', 'Maayong buntag!', 'Salamat saamong pagtan-aw.'],
  },
  {
    id: 'tagalog',
    label: 'Tagalog',
    color: '#f59e0b',
    areas: 'Luzon & Metro Manila',
    greetings: ['Kumusta ka?', 'Magandang umaga!', 'Salamat sa panonood.'],
  },
  {
    id: 'hiligaynon',
    label: 'Hiligaynon',
    color: '#10b981',
    areas: 'Western Visayas',
    greetings: ['Kumusta ka?', 'Maayong aga!', 'Salamat sa pagbisita.'],
  },
  {
    id: 'ilocano',
    label: 'Ilocano',
    color: '#8b5cf6',
    areas: 'Ilocos & Cordillera',
    greetings: ['Kumusta ka?', 'Naimbag a bigat!', 'Agyamanak.'],
  },
  {
    id: 'bicolano',
    label: 'Bicolano',
    color: '#ef4444',
    areas: 'Bicol Region',
    greetings: ['Kumusta ka?', 'Marhay na aga!', 'Salamat sa pagparabulong.'],
  },
  {
    id: 'waray',
    label: 'Waray',
    color: '#ec4899',
    areas: 'Eastern Visayas',
    greetings: ['Kumusta?', 'Maayong aga!', 'Salamat ha imo nga pagbisita.'],
  },
  {
    id: 'kapampangan',
    label: 'Kapampangan',
    color: '#f97316',
    areas: 'Central Luzon',
    greetings: ['Kumusta ka?', 'Mayap a aldo!', 'Salamat ku.'],
  },
  {
    id: 'pangasinan',
    label: 'Pangasinan',
    color: '#14b8a6',
    areas: 'Pangasinan & La Union',
    greetings: ['Kumusta?', 'Inaaraw da!', 'Salamat.'],
  },
  {
    id: 'maranao',
    label: 'Maranao',
    color: '#6366f1',
    areas: 'Lanao del Sur',
    greetings: ['Kumusta?', 'Maayong aga!', 'Salamat sa inandem.'],
  },
  {
    id: 'tausug',
    label: 'Tausug',
    color: '#d946ef',
    areas: 'Sulu & Tawi-Tawi',
    greetings: ['Kumusta?', 'Maayong aga!', 'Salamat sa pagbisita.'],
  },
  {
    id: 'maguindanaon',
    label: 'Maguindanaon',
    color: '#84cc16',
    areas: 'Maguindanao & Cotabato',
    greetings: ['Kumusta?', 'Maayong aga!', 'Salamat sa inandem.'],
  },
  {
    id: 'chavacano',
    label: 'Chavacano',
    color: '#06b6d4',
    areas: 'Zamboanga Peninsula',
    greetings: ['Kumusta?', 'Buen dias!', 'Gracias por visik.'],
  },
  {
    id: 'english',
    label: 'English',
    color: '#64748b',
    areas: 'Nationwide',
    greetings: ['Hello!', 'Good morning!', 'Thank you!'],
  },
  {
    id: 'filipino',
    label: 'Filipino (Taglish)',
    color: '#a855f7',
    areas: 'Nationwide',
    greetings: ['Kumusta!', 'Magandang umaga!', 'Salamat!'],
  },
];

export const UNCERTAIN_DIALECT_ID = 'uncertain';
export const UNCERTAIN_LABEL = 'Uncertain / Mixed';

export const DIALECT_COLOR_MAP: Record<string, string> = Object.fromEntries(
  PHILIPPINE_DIALECTS.map((d) => [d.id, d.color])
);
DIALECT_COLOR_MAP[UNCERTAIN_DIALECT_ID] = '#94a3b8';

export function dialectColor(dialectId: string | null | undefined): string {
  return DIALECT_COLOR_MAP[dialectId || ''] || '#94a3b8';
}

/** Contrasting text color for rendering on top of a dialect color. */
export function dialectInk(dialectId: string | null | undefined): string {
  const hex = dialectColor(dialectId).replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.62 ? '#1c1917' : '#ffffff';
}

export function dialectLabel(dialectId: string | null | undefined): string {
  if (!dialectId || dialectId === UNCERTAIN_DIALECT_ID) return UNCERTAIN_LABEL;
  return PHILIPPINE_DIALECTS.find((d) => d.id === dialectId)?.label || dialectId;
}

export function dialectGreetings(dialectId: string | null | undefined): string[] {
  return PHILIPPINE_DIALECTS.find((d) => d.id === dialectId)?.greetings ?? [];
}

/** Maps app-internal dialect/language strings to catalog ids. */
export function normalizeDialectId(raw: string | null | undefined): string {
  const v = (raw || '').toLowerCase().replace(/[\s_-]+/g, '');
  if (!v) return UNCERTAIN_DIALECT_ID;
  if (
    v.includes('cebuano') ||
    v.includes('bisaya') ||
    v.includes('boholano') ||
    v.includes('davao')
  )
    return 'cebuano';
  if (v.includes('tagalog') || v.includes('taglish')) return 'tagalog';
  if (v.includes('hiligaynon') || v.includes('ilonggo')) return 'hiligaynon';
  if (v.includes('ilocano') || v.includes('iloko')) return 'ilocano';
  if (v.includes('bicol')) return 'bicolano';
  if (v.includes('waray') || v.includes('samar')) return 'waray';
  if (v.includes('kapampangan') || v.includes('pampanga')) return 'kapampangan';
  if (v.includes('pangasinan') || v.includes('pangasinese')) return 'pangasinan';
  if (v.includes('maranao')) return 'maranao';
  if (v.includes('tausug') || v.includes('sulu')) return 'tausug';
  if (v.includes('maguindanaon') || v.includes('maguindanao')) return 'maguindanaon';
  if (v.includes('chavacano') || v.includes('zamboangue')) return 'chavacano';
  if (v.includes('english')) return 'english';
  if (v.includes('filipino')) return 'filipino';
  return UNCERTAIN_DIALECT_ID;
}
