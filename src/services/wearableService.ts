import { authHeaders } from './tokenService';

import { OrbAccent } from '../components/wearable/SultiOrb';
import { WatchClockStyle, WatchTimeFormat } from '../components/wearable/WatchClock';
import type {
  WearableAccentId,
  WearableAvatarId,
  WearableClockId,
  WearableThemeId,
} from '../components/wearable/registry';

export type WatchTheme = WearableThemeId;
export type WearableTalkMode = 'talk_to_ai' | 'talk_and_translate';
export type WearableOrbMotion = 'full' | 'calm';

export interface WearableRecentTranslation {
  id: string;
  sourceText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  createdAt: string;
}

export interface WearablePreferences {
  watchTheme: WatchTheme;
  defaultMode: WearableTalkMode;
  sourceLanguage: string;
  targetLanguage: string;
  preferredVoice: string;
  orbAccent?: OrbAccent | WearableAccentId;
  avatar?: WearableAvatarId;
  autoTheme?: boolean;
  autoClockInterval?: 15 | 30 | 60;
  clockStyle?: WatchClockStyle | WearableClockId;
  timeFormat?: WatchTimeFormat;
  voicePlayback?: boolean;
  responseLength?: 'short' | 'balanced';
  showDate?: boolean;
  showGreeting?: boolean;
  timezone?: string;
  orbMotion?: WearableOrbMotion;
  quickPhrases?: string[];
  recentTranslations?: WearableRecentTranslation[];
  updatedAt?: string;
}

export const DEFAULT_WEARABLE_PREFERENCES: WearablePreferences = {
  watchTheme: 'system',
  defaultMode: 'talk_to_ai',
  sourceLanguage: 'english',
  targetLanguage: 'cebuano',
  preferredVoice: 'adam',
  orbAccent: 'turquoise',
  avatar: 'orb',
  autoTheme: false,
  autoClockInterval: 30,
  clockStyle: 'digital',
  timeFormat: '12h',
  voicePlayback: true,
  responseLength: 'short',
  showDate: false,
  showGreeting: true,
  timezone: 'Asia/Manila',
  orbMotion: 'full',
  quickPhrases: ['Maayong buntag!', 'Palihog tabang.', 'Tagpila ni?'],
  recentTranslations: [],
};

export const WEARABLE_TIMEZONES = [
  { id: 'Asia/Manila', label: 'Asia/Manila (PHT)' },
  { id: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { id: 'Asia/Singapore', label: 'Asia/Singapore (SGT)' },
  { id: 'Australia/Sydney', label: 'Australia/Sydney (AEST)' },
  { id: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { id: 'America/New_York', label: 'America/New_York (ET)' },
  { id: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)' },
  { id: 'UTC', label: 'UTC' },
] as const;

const LOCAL_SETTINGS_KEY = 'sulti.wearable.settings';
const MAX_QUICK_PHRASES = 6;
const MAX_RECENT_TRANSLATIONS = 5;

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function normalizeRecentTranslations(value: unknown): WearableRecentTranslation[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((raw): WearableRecentTranslation | null => {
      if (!raw || typeof raw !== 'object') return null;
      const item = raw as Partial<WearableRecentTranslation>;
      const sourceText = cleanText(item.sourceText, 180);
      const translatedText = cleanText(item.translatedText, 180);
      if (!sourceText || !translatedText) return null;
      return {
        id: cleanText(item.id, 80) || `tr_${Date.now().toString(36)}`,
        sourceText,
        translatedText,
        sourceLanguage: cleanText(item.sourceLanguage, 32) || 'auto',
        targetLanguage: cleanText(item.targetLanguage, 32) || 'cebuano',
        createdAt: cleanText(item.createdAt, 40) || new Date().toISOString(),
      };
    })
    .filter((item): item is WearableRecentTranslation => Boolean(item))
    .slice(0, MAX_RECENT_TRANSLATIONS);
}

function normalizeQuickPhrases(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_WEARABLE_PREFERENCES.quickPhrases!];
  const seen = new Set<string>();
  return value
    .map((phrase) => cleanText(phrase, 80))
    .filter((phrase) => {
      if (!phrase || seen.has(phrase.toLowerCase())) return false;
      seen.add(phrase.toLowerCase());
      return true;
    })
    .slice(0, MAX_QUICK_PHRASES);
}

function isValidTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function normalizeWearablePreferences(
  value: Partial<WearablePreferences> | null | undefined
): WearablePreferences {
  const input = value || {};
  const watchTheme = String(
    input.watchTheme || DEFAULT_WEARABLE_PREFERENCES.watchTheme
  ) as WatchTheme;
  const defaultMode = String(
    input.defaultMode || DEFAULT_WEARABLE_PREFERENCES.defaultMode
  ) as WearableTalkMode;
  const responseLength = input.responseLength === 'balanced' ? 'balanced' : 'short';
  const autoClockInterval =
    input.autoClockInterval === 15 || input.autoClockInterval === 60 ? input.autoClockInterval : 30;

  return {
    ...DEFAULT_WEARABLE_PREFERENCES,
    ...input,
    watchTheme,
    defaultMode: defaultMode === 'talk_and_translate' ? 'talk_and_translate' : 'talk_to_ai',
    sourceLanguage:
      cleanText(input.sourceLanguage, 32) || DEFAULT_WEARABLE_PREFERENCES.sourceLanguage,
    targetLanguage:
      cleanText(input.targetLanguage, 32) || DEFAULT_WEARABLE_PREFERENCES.targetLanguage,
    preferredVoice:
      cleanText(input.preferredVoice, 32) || DEFAULT_WEARABLE_PREFERENCES.preferredVoice,
    timeFormat: input.timeFormat === '24h' ? '24h' : '12h',
    voicePlayback: input.voicePlayback !== false,
    responseLength,
    showDate: Boolean(input.showDate),
    showGreeting: input.showGreeting !== false,
    timezone: isValidTimezone(input.timezone)
      ? input.timezone
      : DEFAULT_WEARABLE_PREFERENCES.timezone,
    orbMotion: input.orbMotion === 'calm' ? 'calm' : 'full',
    autoTheme: Boolean(input.autoTheme),
    autoClockInterval,
    quickPhrases: normalizeQuickPhrases(input.quickPhrases),
    recentTranslations: normalizeRecentTranslations(input.recentTranslations),
    updatedAt: cleanText(input.updatedAt, 40) || undefined,
  };
}

/**
 * Merge a server snapshot with the local cache without letting an older cached
 * preference blob overwrite a newer one. When timestamps are missing the server
 * snapshot wins because it is the authenticated source of truth.
 */
export function mergeWearablePreferences(
  server: Partial<WearablePreferences> | null | undefined,
  local: Partial<WearablePreferences> | null | undefined
): WearablePreferences {
  const serverUpdated = Date.parse(server?.updatedAt || '') || 0;
  const localUpdated = Date.parse(local?.updatedAt || '') || 0;
  if (local && localUpdated > serverUpdated) {
    return normalizeWearablePreferences({ ...server, ...local });
  }
  return normalizeWearablePreferences({ ...local, ...server });
}

export function isWearablePreferenceNewer(
  candidate: Pick<WearablePreferences, 'updatedAt'> | null | undefined,
  current: Pick<WearablePreferences, 'updatedAt'> | null | undefined
): boolean {
  const candidateUpdated = Date.parse(candidate?.updatedAt || '') || 0;
  const currentUpdated = Date.parse(current?.updatedAt || '') || 0;
  return candidateUpdated >= currentUpdated;
}

function writeLocalWearablePreferences(prefs: WearablePreferences): void {
  try {
    const normalized = normalizeWearablePreferences({
      ...prefs,
      updatedAt: prefs.updatedAt || new Date().toISOString(),
    });
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage failures (private mode / quota)
  }
}

export function broadcastWearablePreferences(prefs: WearablePreferences): void {
  const normalized = normalizeWearablePreferences({
    ...prefs,
    updatedAt: prefs.updatedAt || new Date().toISOString(),
  });
  writeLocalWearablePreferences(normalized);
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel('sulti-wearable');
      ch.postMessage(normalized);
      ch.close();
    } catch {
      // BroadcastChannel can be unavailable in hardened browsers.
    }
  }
}

export function loadLocalWearablePreferences(): Partial<WearablePreferences> {
  try {
    const raw = JSON.parse(
      localStorage.getItem(LOCAL_SETTINGS_KEY) || '{}'
    ) as Partial<WearablePreferences>;
    return normalizeWearablePreferences(raw);
  } catch {
    return {};
  }
}

export interface WearableDeviceRecord {
  id?: string;
  device_key: string;
  device_label: string;
  is_simulated: boolean;
  revoked_at: string | null;
  last_seen_at: string;
  created_at?: string;
}

const DEVICE_KEY_STORAGE = 'sultiai_wearable_device_key';

export function getOrCreateWearableDeviceKey(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY_STORAGE);
    if (existing) return existing;
    const generated = `watch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `watch_${Date.now().toString(36)}`;
  }
}

export async function fetchWearablePreferences(): Promise<WearablePreferences> {
  const res = await fetch('/api/sulti/wearable/preferences', {
    headers: { ...(await authHeaders()) },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to load wearable preferences');
  }
  const data = (await res.json()) as { preferences: Partial<WearablePreferences> };
  return normalizeWearablePreferences(data.preferences);
}

export async function saveWearablePreferences(
  prefs: Partial<WearablePreferences>
): Promise<WearablePreferences> {
  const res = await fetch('/api/sulti/wearable/preferences', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({
      ...normalizeWearablePreferences(prefs),
      updatedAt: undefined,
    }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to save wearable preferences');
  }
  const data = (await res.json()) as { preferences: Partial<WearablePreferences> };
  return normalizeWearablePreferences(data.preferences);
}

export async function fetchWearableDevices(): Promise<WearableDeviceRecord[]> {
  const res = await fetch('/api/sulti/wearable/devices', {
    headers: { ...(await authHeaders()) },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to load wearable devices');
  }
  const data = (await res.json()) as { devices: WearableDeviceRecord[] };
  return data.devices || [];
}

export async function registerWearableDevice(
  deviceKey: string,
  deviceLabel: string,
  isSimulated: boolean
): Promise<WearableDeviceRecord> {
  const res = await fetch('/api/sulti/wearable/devices', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({ deviceKey, deviceLabel, isSimulated }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to register wearable device');
  }
  const data = (await res.json()) as { device: WearableDeviceRecord };
  return data.device;
}

export async function revokeWearableDevice(deviceKey: string): Promise<void> {
  const res = await fetch(`/api/sulti/wearable/devices/${encodeURIComponent(deviceKey)}`, {
    method: 'DELETE',
    headers: { ...(await authHeaders()) },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Failed to revoke wearable device');
  }
}
