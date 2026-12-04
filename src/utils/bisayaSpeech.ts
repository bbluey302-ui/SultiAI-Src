/**
 * Cebuano/Bisaya → TTS-friendly respelling shared by the client Web Speech
 * fallback and the server-side ElevenLabs path, so both engines articulate
 * Philippine languages with native Davao/Mindanao phonetics:
 * five pure vowels (ah, eh, ee, oh, oo), hard t/d/r, and the "ng" of "sing".
 *
 * - Standalone "ng" is respelled "nang": it is the correct Filipino
 *   pronunciation and prevents en-* voices from spelling it "en-gee".
 * - Common Bisaya function words get light syllable hyphens so voices chunk
 *   them naturally instead of garbling vowel clusters. Hyphens are ignored by
 *   engines that don't need them.
 */
export const BISAYA_PRONUNCIATION: Record<string, string> = {
  'maayong': 'mah-ah-yong',
  'maayo': 'mah-ah-yo',
  'buntag': 'boon-tahg',
  'hapon': 'hah-pon',
  'gabii': 'gah-bee',
  'kanunay': 'kah-noo-nigh',
  'kini': 'kee-nee',
  'kana': 'kah-nah',
  'kaniya': 'kah-nee-yah',
  'kanimo': 'kah-nee-mo',
  'silang': 'see-lang',
  'sila': 'see-lah',
  'kami': 'kah-mee',
  'amo': 'ah-mo',
  'inyoha': 'een-yo-ha',
  'inyong': 'een-yong',
  'inyo': 'een-yo',
  'imong': 'ee-mong',
  'atong': 'ah-tong',
  'among': 'ah-mong',
  'akong': 'ah-kong',
  'ilang': 'ee-lang',
  'ila': 'ee-lah',
  'ko': 'koh',
  'mo': 'moh',
  'ta': 'tah',
  'ni': 'nee',
  'si': 'see',
  'sa': 'sah',
  'ang': 'ahng',
  'ate': 'ah-teh',
  'kuya': 'koo-yah',
  'ng': 'nang',
  'ug': 'oog',
  'basi': 'bah-see',
  'dili': 'dee-lee',
  'oo': 'oh-oh',
  'hinu': 'hee-noo',
  'hinoo': 'hee-noh',
  'kayo': 'kah-yo',
  'kamo': 'kah-mo',
  'kamusta': 'kah-moos-tah',
  'salamat': 'sah-lah-maht',
  'palihog': 'pah-lee-hog',
  'tagpila': 'tahg-pee-lah',
  'tanan': 'tah-nahn',
  'kumusta': 'koo-moos-tah',
  'pwede': 'pweh-deh',
  'husto': 'hoo-stoh',
  'grabe': 'gra-beh',
  'lami': 'lah-mee',
  'kataw': 'kah-taw',
  'babaye': 'bah-bah-yeh',
  'lalaki': 'lah-lah-kee',
  'lugar': 'loo-gahr',
  'sugod': 'soo-god',
  'pag-abot': 'pag-a-bot',
  'adau': 'a-dow',
  'bawalyon': 'ba-wa-lyon',
  'munggo': 'moong-go',
  'saging': 'sah-geeng',
  'kaon': 'kah-ohn',
  'inuman': 'ee-noo-mahn',
  'tubig': 'too-big',
  'kan-on': 'kah-nohn',
  'mangga': 'mahng-gah',
  'pula': 'poo-la',
  'asul': 'a-sool',
  'lantaw': 'lan-taw',
  'basahon': 'ba-sa-hon',
  'eskwela': 'es-kweh-la',
  'pargo': 'par-go',
  'pares': 'pa-res',
  'sinangag': 'see-na-ngag',
  'binignit': 'bee-big-neet',
  'lechon': 'le-chon',
  'puso': 'poo-so',
  'bulalo': 'boo-la-lo',
  'tinapa': 'tee-na-pa',
  'kape': 'kah-peh',
  'tsokolate': 'tso-ko-la-teh',
  'buko': 'boo-ko',
  'niyog': 'nee-yog',
  'laya': 'la-ya',
  'ama': 'a-ma',
  'iloy': 'ee-loy',
  'ilaha': 'ee-la-ha',
  'tatay': 'ta-tay',
  'nanay': 'na-nay',
  'panguyab': 'pan-goo-yab',
  'hinay': 'hee-nay',
  'paspas': 'pas-pas',
  'dalian-dalian': 'da-lee-an da-lee-an',
  'ayaw': 'ah-yaw',
  'pwera': 'pweh-ra',
  'tugpaila': 'toog-pay-la',
};

const PHILIPPINE_SPEECH_LANGUAGES = new Set([
  'cebuano',
  'bisaya',
  'filipino',
  'tagalog',
  'fil',
  'tl',
]);

export function isPhilippineSpeechLanguage(language: string): boolean {
  return PHILIPPINE_SPEECH_LANGUAGES.has(language.toLowerCase());
}

export function normalizeBisayaForSpeech(text: string, language: string): string {
  if (!isPhilippineSpeechLanguage(language)) return text;
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/([,.!?;:])(?=\S)/g, '$1 ')
    .split(/(\s+)/)
    .map((token) => {
      if (!token.trim()) return token;
      const key = token.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
      const mapped = BISAYA_PRONUNCIATION[key];
      if (!mapped || mapped === key) return token;
      const lead = token.match(/^[^a-zA-Z]+/)?.[0] ?? '';
      const trail = token.match(/[^a-zA-Z]+$/)?.[0] ?? '';
      return `${lead}${mapped}${trail}`;
    })
    .join('')
    .trim();
}
