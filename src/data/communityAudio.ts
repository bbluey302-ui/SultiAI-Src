/**
 * Pre-rendered community phrase audio. Seed posts ship static ElevenLabs
 * clips so playback is identical on every device and does not depend on
 * runtime TTS keys, voice provisioning, or browser speech engines.
 * Keyed by the exact `content_bisaya` text stored in
 * `learner_community_posts`.
 */
export const COMMUNITY_AUDIO: Record<string, string> = {
  'Lugar lang, palihog!': '/audio/community/lugar-lang-palihog.mp3',
  'Maayong buntag, Ate. Tagpila ang mangga?':
    '/audio/community/maayong-buntag-ate-tagpila-mangga.mp3',
  'Maayong buntag sa inyong tanan!':
    '/audio/community/maayong-buntag-inyong-tanan.mp3',
};

export function communityAudioUrl(contentBisaya: string): string | null {
  return COMMUNITY_AUDIO[contentBisaya.trim()] ?? null;
}
