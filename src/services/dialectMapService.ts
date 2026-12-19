// Dialect Map client — privacy-safe reporting + stats fetch.
// Only coarse region/province names are sent; never coordinates.
import { authHeaders } from './tokenService';
import { normalizeDialectId } from '../data/dialectMapData';

export type DialectMapSource = 'profile' | 'chat' | 'voice' | 'translation';

export interface DialectRegionReport {
  detectedDialect: string;
  confidence: number;
  sourceType: DialectMapSource;
  region?: string;
  province?: string;
  city?: string;
}

export interface ProvinceDialectStats {
  region: string;
  total: number;
  dialects: Record<string, number>;
  sources: Record<string, number>;
}

export interface ProvinceBaseline {
  region: string;
  primary: string;
  secondary: string | null;
  greeting: string | null;
}

export interface DialectMapStats {
  totalReports: number;
  uncertainReports: number;
  provinces: Record<string, ProvinceDialectStats>;
  regions: Record<string, { total: number; dialects: Record<string, number> }>;
  dominantDialect: Record<string, string>;
  /** Reference dialects per province (PSA/linguistic baseline) — fallback
   *  when a province has no live reports. */
  baseline?: Record<string, ProvinceBaseline>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(path, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(await authHeaders()),
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Resolve coarse location: browser geolocation → nearest province centroid.
 *  Only the resulting province/region names are ever sent — coordinates stay
 *  on-device and are discarded. */
async function resolveCoarseLocation(): Promise<{ region: string; province: string } | null> {
  try {
    const pos = await new Promise<GeolocationPosition | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
        timeout: 6000,
        maximumAge: 300000,
      });
    });
    if (!pos) return null;
    const { latitude: lat, longitude: lng } = pos.coords;
    const centroids = (await import('../data/philippinesCentroids.json'))
      .default as unknown as Record<string, [number, number]>;
    let best: { name: string; d: number } | null = null;
    for (const [name, [clat, clng]] of Object.entries(centroids)) {
      const d = Math.hypot(
        (lat - clat) * 111,
        (lng - clng) * 111 * Math.cos((lat * Math.PI) / 180)
      );
      if (!best || d < best.d) best = { name, d };
    }
    // ~150 km radius sanity check — beyond that the fix is unreliable.
    if (!best || best.d > 150) return null;
    const province = best.name;
    // Region lookup from the vendored GeoJSON properties (lazy).
    const geo = (await import('../data/philippinesProvinces.json')).default as unknown as {
      features: { properties: { name: string; region: string } }[];
    };
    const region =
      geo.features.find((f) => f.properties.name === province)?.properties.region || '';
    return { region: region || 'Unsorted', province };
  } catch {
    return null;
  }
}

let pendingReport: Promise<void> | null = null;

/** Fire-and-forget dialect report. Dedupes identical reports within a session
 *  and never throws — map data is best-effort. */
export function reportDialectDetection(input: {
  dialect: string;
  confidence: number;
  sourceType: DialectMapSource;
}): void {
  const dialect = normalizeDialectId(input.dialect);
  if (dialect === 'uncertain' || !Number.isFinite(input.confidence)) return;
  const key = `${dialect}|${input.sourceType}`;
  try {
    const seen = JSON.parse(sessionStorage.getItem('sultiai_dialect_reports') || '[]') as string[];
    if (seen.includes(key)) return;
    seen.push(key);
    sessionStorage.setItem('sultiai_dialect_reports', JSON.stringify(seen.slice(-40)));
  } catch {
    /* sessionStorage unavailable — still report */
  }
  pendingReport = (async () => {
    const loc = await resolveCoarseLocation();
    await request('/api/dialect-map/report', {
      method: 'POST',
      body: JSON.stringify({
        detectedDialect: dialect,
        confidence: Math.min(1, Math.max(0, input.confidence)),
        sourceType: input.sourceType,
        region: loc?.region || 'Unsorted',
        province: loc?.province || 'Unsorted',
      }),
    });
  })().catch(() => undefined);
}

export async function fetchDialectMapStats(): Promise<DialectMapStats | null> {
  return request<DialectMapStats>('/api/dialect-map/stats');
}
