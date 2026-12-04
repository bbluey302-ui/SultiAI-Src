export type LanguageCategory = 'philippine' | 'worldwide';

export interface LanguageCatalogEntry {
  id: string;
  name: string;
  isoCode: string;
  category: LanguageCategory;
  aliases?: string[];
  translationSupported: boolean;
  sttSupported: boolean;
  sttLangCode?: string;
  ttsSupported: boolean;
  ttsLangCode?: string;
}

export const PHILIPPINE_LANGUAGES: LanguageCatalogEntry[] = [
  {
    id: 'english',
    name: 'English',
    isoCode: 'en',
    category: 'philippine',
    aliases: ['US', 'UK', 'Ingles'],
    translationSupported: true,
    sttSupported: true,
    sttLangCode: 'en-US',
    ttsSupported: true,
    ttsLangCode: 'en-US',
  },
  {
    id: 'cebuano',
    name: 'Cebuano / Bisaya',
    isoCode: 'ceb',
    category: 'philippine',
    aliases: ['Bisaya', 'Binisaya', 'Sinugboanon', 'Davao Bisaya'],
    translationSupported: true,
    sttSupported: true,
    sttLangCode: 'ceb-PH',
    ttsSupported: true,
    ttsLangCode: 'ceb-PH',
  },
  {
    id: 'filipino',
    name: 'Filipino / Tagalog',
    isoCode: 'fil',
    category: 'philippine',
    aliases: ['Tagalog', 'Pilipino'],
    translationSupported: true,
    sttSupported: true,
    sttLangCode: 'fil-PH',
    ttsSupported: true,
    ttsLangCode: 'fil-PH',
  },
  {
    id: 'hiligaynon',
    name: 'Hiligaynon / Ilonggo',
    isoCode: 'hil',
    category: 'philippine',
    aliases: ['Ilonggo', 'Hinilawod'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'ilocano',
    name: 'Ilocano',
    isoCode: 'ilo',
    category: 'philippine',
    aliases: ['Ilokano', 'Iloko'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'bikol',
    name: 'Bikol',
    isoCode: 'bik',
    category: 'philippine',
    aliases: ['Bicolano', 'Bikolano'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'waray',
    name: 'Waray',
    isoCode: 'war',
    category: 'philippine',
    aliases: ['Waray-Waray', 'Winaray'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'kapampangan',
    name: 'Kapampangan',
    isoCode: 'pam',
    category: 'philippine',
    aliases: ['Pampango'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'pangasinan',
    name: 'Pangasinan',
    isoCode: 'pag',
    category: 'philippine',
    aliases: ['Pangasinense'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'maranao',
    name: 'Maranao',
    isoCode: 'mrw',
    category: 'philippine',
    aliases: ['Meranaw', 'Maranaw'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'tausug',
    name: 'Tausug',
    isoCode: 'tsg',
    category: 'philippine',
    aliases: ['Bahasa Sug', 'Suluk'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
  {
    id: 'maguindanaon',
    name: 'Maguindanaon',
    isoCode: 'mdh',
    category: 'philippine',
    aliases: ['Maguindanao'],
    translationSupported: true,
    sttSupported: false,
    ttsSupported: false,
  },
];

export const WORLDWIDE_LANGUAGES: LanguageCatalogEntry[] = [
  { id: 'ja', name: 'Japanese', isoCode: 'ja', category: 'worldwide', aliases: ['Nihongo', '日本語'], translationSupported: true, sttSupported: true, sttLangCode: 'ja-JP', ttsSupported: true, ttsLangCode: 'ja-JP' },
  { id: 'ko', name: 'Korean', isoCode: 'ko', category: 'worldwide', aliases: ['Hangul', '한국어'], translationSupported: true, sttSupported: true, sttLangCode: 'ko-KR', ttsSupported: true, ttsLangCode: 'ko-KR' },
  { id: 'zh-CN', name: 'Chinese (Simplified)', isoCode: 'zh-CN', category: 'worldwide', aliases: ['Mandarin', '中文', '简体中文'], translationSupported: true, sttSupported: true, sttLangCode: 'zh-CN', ttsSupported: true, ttsLangCode: 'zh-CN' },
  { id: 'zh-TW', name: 'Chinese (Traditional)', isoCode: 'zh-TW', category: 'worldwide', aliases: ['Mandarin', 'Cantonese', '繁體中文'], translationSupported: true, sttSupported: true, sttLangCode: 'zh-TW', ttsSupported: true, ttsLangCode: 'zh-TW' },
  { id: 'ar', name: 'Arabic', isoCode: 'ar', category: 'worldwide', aliases: ['العربية'], translationSupported: true, sttSupported: true, sttLangCode: 'ar-SA', ttsSupported: true, ttsLangCode: 'ar-SA' },
  { id: 'es', name: 'Spanish', isoCode: 'es', category: 'worldwide', aliases: ['Español', 'Castellano'], translationSupported: true, sttSupported: true, sttLangCode: 'es-ES', ttsSupported: true, ttsLangCode: 'es-ES' },
  { id: 'fr', name: 'French', isoCode: 'fr', category: 'worldwide', aliases: ['Français'], translationSupported: true, sttSupported: true, sttLangCode: 'fr-FR', ttsSupported: true, ttsLangCode: 'fr-FR' },
  { id: 'de', name: 'German', isoCode: 'de', category: 'worldwide', aliases: ['Deutsch'], translationSupported: true, sttSupported: true, sttLangCode: 'de-DE', ttsSupported: true, ttsLangCode: 'de-DE' },
  { id: 'pt', name: 'Portuguese', isoCode: 'pt', category: 'worldwide', aliases: ['Português'], translationSupported: true, sttSupported: true, sttLangCode: 'pt-BR', ttsSupported: true, ttsLangCode: 'pt-BR' },
  { id: 'th', name: 'Thai', isoCode: 'th', category: 'worldwide', aliases: ['ภาษาไทย'], translationSupported: true, sttSupported: true, sttLangCode: 'th-TH', ttsSupported: true, ttsLangCode: 'th-TH' },
  { id: 'hi', name: 'Hindi', isoCode: 'hi', category: 'worldwide', aliases: ['हिन्दी'], translationSupported: true, sttSupported: true, sttLangCode: 'hi-IN', ttsSupported: true, ttsLangCode: 'hi-IN' },
  { id: 'ru', name: 'Russian', isoCode: 'ru', category: 'worldwide', aliases: ['Русский'], translationSupported: true, sttSupported: true, sttLangCode: 'ru-RU', ttsSupported: true, ttsLangCode: 'ru-RU' },
  { id: 'it', name: 'Italian', isoCode: 'it', category: 'worldwide', aliases: ['Italiano'], translationSupported: true, sttSupported: true, sttLangCode: 'it-IT', ttsSupported: true, ttsLangCode: 'it-IT' },
  { id: 'vi', name: 'Vietnamese', isoCode: 'vi', category: 'worldwide', aliases: ['Tiếng Việt'], translationSupported: true, sttSupported: true, sttLangCode: 'vi-VN', ttsSupported: true, ttsLangCode: 'vi-VN' },
  { id: 'id', name: 'Indonesian', isoCode: 'id', category: 'worldwide', aliases: ['Bahasa Indonesia'], translationSupported: true, sttSupported: true, sttLangCode: 'id-ID', ttsSupported: true, ttsLangCode: 'id-ID' },
  { id: 'ms', name: 'Malay', isoCode: 'ms', category: 'worldwide', aliases: ['Bahasa Melayu'], translationSupported: true, sttSupported: true, sttLangCode: 'ms-MY', ttsSupported: true, ttsLangCode: 'ms-MY' },
  { id: 'nl', name: 'Dutch', isoCode: 'nl', category: 'worldwide', aliases: ['Nederlands'], translationSupported: true, sttSupported: true, sttLangCode: 'nl-NL', ttsSupported: true, ttsLangCode: 'nl-NL' },
  { id: 'pl', name: 'Polish', isoCode: 'pl', category: 'worldwide', aliases: ['Polski'], translationSupported: true, sttSupported: true, sttLangCode: 'pl-PL', ttsSupported: true, ttsLangCode: 'pl-PL' },
  { id: 'tr', name: 'Turkish', isoCode: 'tr', category: 'worldwide', aliases: ['Türkçe'], translationSupported: true, sttSupported: true, sttLangCode: 'tr-TR', ttsSupported: true, ttsLangCode: 'tr-TR' },
  { id: 'sv', name: 'Swedish', isoCode: 'sv', category: 'worldwide', aliases: ['Svenska'], translationSupported: true, sttSupported: true, sttLangCode: 'sv-SE', ttsSupported: true, ttsLangCode: 'sv-SE' },
  { id: 'no', name: 'Norwegian', isoCode: 'no', category: 'worldwide', aliases: ['Norsk'], translationSupported: true, sttSupported: true, sttLangCode: 'nb-NO', ttsSupported: true, ttsLangCode: 'nb-NO' },
  { id: 'da', name: 'Danish', isoCode: 'da', category: 'worldwide', aliases: ['Dansk'], translationSupported: true, sttSupported: true, sttLangCode: 'da-DK', ttsSupported: true, ttsLangCode: 'da-DK' },
  { id: 'fi', name: 'Finnish', isoCode: 'fi', category: 'worldwide', aliases: ['Suomi'], translationSupported: true, sttSupported: true, sttLangCode: 'fi-FI', ttsSupported: true, ttsLangCode: 'fi-FI' },
  { id: 'el', name: 'Greek', isoCode: 'el', category: 'worldwide', aliases: ['Ελληνικά'], translationSupported: true, sttSupported: true, sttLangCode: 'el-GR', ttsSupported: true, ttsLangCode: 'el-GR' },
  { id: 'cs', name: 'Czech', isoCode: 'cs', category: 'worldwide', aliases: ['Čeština'], translationSupported: true, sttSupported: true, sttLangCode: 'cs-CZ', ttsSupported: true, ttsLangCode: 'cs-CZ' },
  { id: 'ro', name: 'Romanian', isoCode: 'ro', category: 'worldwide', aliases: ['Română'], translationSupported: true, sttSupported: true, sttLangCode: 'ro-RO', ttsSupported: true, ttsLangCode: 'ro-RO' },
  { id: 'hu', name: 'Hungarian', isoCode: 'hu', category: 'worldwide', aliases: ['Magyar'], translationSupported: true, sttSupported: true, sttLangCode: 'hu-HU', ttsSupported: true, ttsLangCode: 'hu-HU' },
  { id: 'uk', name: 'Ukrainian', isoCode: 'uk', category: 'worldwide', aliases: ['Українська'], translationSupported: true, sttSupported: true, sttLangCode: 'uk-UA', ttsSupported: true, ttsLangCode: 'uk-UA' },
  { id: 'he', name: 'Hebrew', isoCode: 'he', category: 'worldwide', aliases: ['עברית'], translationSupported: true, sttSupported: true, sttLangCode: 'he-IL', ttsSupported: true, ttsLangCode: 'he-IL' },
  { id: 'fa', name: 'Persian', isoCode: 'fa', category: 'worldwide', aliases: ['Farsi', 'فارسی'], translationSupported: true, sttSupported: true, sttLangCode: 'fa-IR', ttsSupported: false },
  { id: 'bn', name: 'Bengali', isoCode: 'bn', category: 'worldwide', aliases: ['Bangla', 'বাংলা'], translationSupported: true, sttSupported: true, sttLangCode: 'bn-BD', ttsSupported: false },
  { id: 'ur', name: 'Urdu', isoCode: 'ur', category: 'worldwide', aliases: ['اردو'], translationSupported: true, sttSupported: true, sttLangCode: 'ur-PK', ttsSupported: false },
  { id: 'ta', name: 'Tamil', isoCode: 'ta', category: 'worldwide', aliases: ['தமிழ்'], translationSupported: true, sttSupported: true, sttLangCode: 'ta-IN', ttsSupported: false },
  { id: 'sw', name: 'Swahili', isoCode: 'sw', category: 'worldwide', aliases: ['Kiswahili'], translationSupported: true, sttSupported: true, sttLangCode: 'sw-KE', ttsSupported: false },
];

export const ALL_LANGUAGES: LanguageCatalogEntry[] = [
  ...PHILIPPINE_LANGUAGES,
  ...WORLDWIDE_LANGUAGES,
];

const LANGUAGE_BY_ID = new Map<string, LanguageCatalogEntry>(
  ALL_LANGUAGES.map((lang) => [lang.id.toLowerCase(), lang])
);

export function getLanguageById(id: string): LanguageCatalogEntry | undefined {
  return LANGUAGE_BY_ID.get(id.trim().toLowerCase());
}

export function isLanguagePairSupported(sourceId: string, targetId: string): {
  supported: boolean;
  reason?: string;
} {
  const src = getLanguageById(sourceId);
  const tgt = getLanguageById(targetId);

  if (!src) {
    return { supported: false, reason: `Source language "${sourceId}" is not in the supported catalog.` };
  }
  if (!tgt) {
    return { supported: false, reason: `Target language "${targetId}" is not in the supported catalog.` };
  }
  if (!src.translationSupported) {
    return { supported: false, reason: `${src.name} is not currently supported for text translation.` };
  }
  if (!tgt.translationSupported) {
    return { supported: false, reason: `${tgt.name} is not currently supported for text translation.` };
  }
  return { supported: true };
}
