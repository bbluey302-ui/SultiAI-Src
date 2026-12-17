// Centralized voice & character-tone configuration for every speaker button in
// the app (Home greeting, Expression of the Day, Community posts, translator
// playback, lessons, chat phonetics, etc.). Profiles either map to a SultiAI
// coach/agent (server resolves the ElevenLabs voice per language with its own
// fallback chain) or pin an explicit premade ElevenLabs voice id.
import type { AiCoachId } from '../types/aiHub';

export interface SultiVoiceProfile {
  id: string;
  label: string;
  description: string;
  /** Coach/agent used for key selection, fallback chain, and character tone. */
  agentId: AiCoachId;
  /** Explicit premade ElevenLabs voice id; omitted for character tones. */
  voiceId?: string;
  tone: 'warm' | 'bright' | 'calm' | 'energetic' | 'neutral';
}

const VOICE_STORAGE_KEY = 'sultiai_voice_profile';

/** SultiAI character voice tones — each maps to a coach agent. */
const CHARACTER_TONES: SultiVoiceProfile[] = [
  {
    id: 'tone:jen',
    label: 'Sulti AI Kevin',
    description: 'Warm, encouraging coach voice',
    agentId: 'jen',
    tone: 'warm',
  },
  {
    id: 'tone:mika',
    label: 'Sulti AI Mika',
    description: 'Bright, energetic practice partner',
    agentId: 'mika',
    tone: 'energetic',
  },
  {
    id: 'tone:adam',
    label: 'Sulti AI Adam',
    description: 'Confident, clear narration',
    agentId: 'adam',
    tone: 'neutral',
  },
  {
    id: 'tone:gentech',
    label: 'Sulti AI Gentech',
    description: 'Calm, precise guide',
    agentId: 'gentech',
    tone: 'calm',
  },
  {
    id: 'tone:kevin',
    label: 'Sulti AI Kris',
    description: 'Casual, friendly tone',
    agentId: 'kevin',
    tone: 'warm',
  },
];

/** Additional premade ElevenLabs voices (all already in the server's
 * free-tier-safe fallback pool, so they resolve reliably). */
const EXTRA_VOICES: SultiVoiceProfile[] = [
  {
    id: 'voice:bella',
    label: 'Bella',
    description: 'Soft, gentle female voice',
    agentId: 'jen',
    voiceId: 'pFZP5JQG7iQjIQuC4Bku',
    tone: 'calm',
  },
  {
    id: 'voice:daniel',
    label: 'Daniel',
    description: 'Steady, neutral male voice',
    agentId: 'adam',
    voiceId: 'onwK4e9ZLuTAKqWW03F9',
    tone: 'neutral',
  },
  {
    id: 'voice:george',
    label: 'George',
    description: 'Warm, mature male voice',
    agentId: 'kevin',
    voiceId: 'JBFqnCBsd6RMkjVDRZzb',
    tone: 'warm',
  },
];

export const SULTI_VOICE_PROFILES: SultiVoiceProfile[] = [...CHARACTER_TONES, ...EXTRA_VOICES];

const DEFAULT_PROFILE_ID = 'tone:jen';

export function getVoiceProfileById(id: string | null | undefined): SultiVoiceProfile {
  return SULTI_VOICE_PROFILES.find((p) => p.id === id) || SULTI_VOICE_PROFILES[0];
}

export function getActiveVoiceProfile(): SultiVoiceProfile {
  try {
    const saved = localStorage.getItem(VOICE_STORAGE_KEY);
    if (saved) return getVoiceProfileById(saved);
  } catch {
    // ignore storage errors (private mode, SSR)
  }
  return getVoiceProfileById(DEFAULT_PROFILE_ID);
}

export function setActiveVoiceProfile(id: string): SultiVoiceProfile {
  const profile = getVoiceProfileById(id);
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, profile.id);
  } catch {
    // ignore
  }
  return profile;
}

/** TTS request params for the active profile. When a caller explicitly passes
 * an agentId (e.g. a coach-bound voice session) the profile is bypassed. */
export function activeVoiceTtsParams(): { agentId: AiCoachId; voiceId?: string } {
  const profile = getActiveVoiceProfile();
  return { agentId: profile.agentId, voiceId: profile.voiceId };
}

/** Params for previewing a specific profile regardless of the active one. */
export function voiceProfileTtsParams(profile: SultiVoiceProfile): {
  agentId: AiCoachId;
  voiceId?: string;
} {
  return { agentId: profile.agentId, voiceId: profile.voiceId };
}
