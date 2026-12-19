// Dialect Map aggregation endpoints.
// Privacy-safe: only coarse region/province/city names + dialect + confidence
// are stored — never coordinates or addresses. Rows below the confidence
// threshold are bucketed as "Uncertain / Mixed" at read time.
import { supabaseServer } from './supabaseServer';

// Structural request/response types — avoids pulling a second copy of
// @types/express from server/node_modules into the root typecheck.
interface DialectReq {
  body?: Record<string, unknown>;
}
interface DialectRes {
  status(code: number): DialectRes;
  json(body: unknown): unknown;
}

export const CONFIDENCE_THRESHOLD = 0.65;
// Stored/returned as the catalog id so the client can map it to a color/label.
export const UNCERTAIN_DIALECT = 'uncertain';
const MAX_REGION_LEN = 80;
const VALID_SOURCES = new Set(['profile', 'chat', 'voice', 'translation']);
// Philippine dialects only (plus English/Filipino which are legitimate
// detection outputs). Anything else is rejected or bucketed as uncertain.
const VALID_DIALECTS = new Set([
  'cebuano',
  'tagalog',
  'hiligaynon',
  'ilocano',
  'bicolano',
  'waray',
  'kapampangan',
  'pangasinan',
  'maranao',
  'tausug',
  'maguindanaon',
  'chavacano',
  'english',
  'filipino',
  'uncertain',
]);

function clean(value: unknown, max = MAX_REGION_LEN): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, max);
}

function normalizeDialect(raw: string): string {
  const v = raw.toLowerCase().replace(/[\s_-]+/g, '');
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
  if (v.includes('waray')) return 'waray';
  if (v.includes('kapampangan') || v.includes('pampanga')) return 'kapampangan';
  if (v.includes('pangasinan') || v.includes('pangasinese')) return 'pangasinan';
  if (v.includes('maranao')) return 'maranao';
  if (v.includes('tausug') || v.includes('sulu')) return 'tausug';
  if (v.includes('maguindanaon') || v.includes('maguindanao')) return 'maguindanaon';
  if (v.includes('chavacano') || v.includes('zamboangue')) return 'chavacano';
  if (v.includes('english')) return 'english';
  if (v.includes('filipino')) return 'filipino';
  return 'uncertain';
}

export async function reportDialectRegion(req: DialectReq, res: DialectRes) {
  try {
    if (!supabaseServer) return res.status(503).json({ error: 'Storage unavailable.' });
    const body = req.body || {};
    const sourceType = clean(body.sourceType, 20);
    if (!VALID_SOURCES.has(sourceType)) {
      return res.status(400).json({ error: 'Invalid source_type.' });
    }
    const confidence = Number(body.confidence);
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      return res.status(400).json({ error: 'confidence must be 0..1.' });
    }
    const detectedDialect = normalizeDialect(clean(body.detectedDialect ?? body.dialect, 60));
    if (!VALID_DIALECTS.has(detectedDialect)) {
      return res.status(400).json({ error: 'Unsupported dialect.' });
    }
    const { error } = await supabaseServer.from('dialect_region_reports').insert({
      region: clean(body.region) || 'Unsorted',
      province: clean(body.province) || 'Unsorted',
      city: clean(body.city, 80) || null,
      detected_dialect: detectedDialect,
      confidence: Math.round(confidence * 1000) / 1000,
      source_type: sourceType,
    });
    if (error) throw error;
    return res.json({ ok: true });
  } catch (err: any) {
    console.error('[dialect-map] report failed:', err?.message || err);
    return res.status(500).json({ error: 'Could not save dialect report.' });
  }
}

export async function getDialectMapStats(_req: DialectReq, res: DialectRes) {
  try {
    if (!supabaseServer) return res.status(503).json({ error: 'Storage unavailable.' });
    const { data, error } = await supabaseServer
      .from('dialect_region_reports')
      .select('region, province, detected_dialect, confidence, source_type')
      .limit(50000);
    if (error) throw error;

    // Layer-2 baseline: reference dialects per province (PSA/linguistic
    // geography). Missing table or rows degrade gracefully to {}.
    const baseline: Record<
      string,
      { region: string; primary: string; secondary: string | null; greeting: string | null }
    > = {};
    const { data: baselineRows } = await supabaseServer
      .from('ph_province_dialects')
      .select('province, region, primary_dialect, secondary_dialect, sample_greeting')
      .limit(500);
    for (const row of baselineRows || []) {
      const province = String(row.province || '').trim();
      if (!province) continue;
      baseline[province] = {
        region: String(row.region || ''),
        primary: normalizeDialect(String(row.primary_dialect || '')),
        secondary: row.secondary_dialect ? normalizeDialect(String(row.secondary_dialect)) : null,
        greeting: row.sample_greeting ? String(row.sample_greeting) : null,
      };
    }

    interface ProvinceAgg {
      region: string;
      total: number;
      dialects: Record<string, number>;
      sources: Record<string, number>;
    }
    const provinces: Record<string, ProvinceAgg> = {};
    const regions: Record<string, { total: number; dialects: Record<string, number> }> = {};
    let uncertain = 0;
    let total = 0;

    for (const row of data || []) {
      total += 1;
      const conf = Number(row.confidence) || 0;
      // Rows may store display names ('Cebuano/Bisaya') — normalize to catalog ids.
      const raw = String(row.detected_dialect || '');
      const normalized =
        raw.toLowerCase().includes('uncertain') || raw.toLowerCase().includes('mixed')
          ? UNCERTAIN_DIALECT
          : normalizeDialect(raw);
      const dialect = conf < CONFIDENCE_THRESHOLD ? UNCERTAIN_DIALECT : normalized;
      if (dialect === UNCERTAIN_DIALECT) uncertain += 1;
      const province = String(row.province || 'Unsorted');
      const region = String(row.region || 'Unsorted');
      const src = String(row.source_type || 'chat');

      const p = (provinces[province] ||= { region, total: 0, dialects: {}, sources: {} });
      p.total += 1;
      p.dialects[dialect] = (p.dialects[dialect] || 0) + 1;
      p.sources[src] = (p.sources[src] || 0) + 1;

      const r = (regions[region] ||= { total: 0, dialects: {} });
      r.total += 1;
      r.dialects[dialect] = (r.dialects[dialect] || 0) + 1;
    }

    // Dominant dialect per province (highest count, tie → higher confidence order stable)
    const dominant: Record<string, string> = {};
    for (const [prov, agg] of Object.entries(provinces)) {
      dominant[prov] =
        Object.entries(agg.dialects).sort((a, b) => b[1] - a[1])[0]?.[0] || UNCERTAIN_DIALECT;
    }

    return res.json({
      totalReports: total,
      uncertainReports: uncertain,
      provinces,
      regions,
      dominantDialect: dominant,
      baseline,
    });
  } catch (err: any) {
    console.error('[dialect-map] stats failed:', err?.message || err);
    return res.status(500).json({ error: 'Could not load dialect map stats.' });
  }
}
