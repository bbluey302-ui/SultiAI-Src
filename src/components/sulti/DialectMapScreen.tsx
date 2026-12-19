import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleMarker,
  GeoJSON,
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowLeft,
  Bus,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Globe,
  Landmark,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  PhoneCall,
  Search,
  Store,
  Tag,
  UtensilsCrossed,
  Volume2,
  X,
} from 'lucide-react';
import provincesGeo from '../../data/philippinesProvinces.json';
import centroids from '../../data/philippinesCentroids.json';
import {
  PH_SEARCH_CATALOG,
  type PhSearchEntry,
  type PhSearchKind,
} from '../../data/phSearchCatalog';
import {
  PHILIPPINE_DIALECTS,
  UNCERTAIN_DIALECT_ID,
  UNCERTAIN_LABEL,
  dialectColor,
  dialectInk,
  dialectGreetings,
  dialectLabel,
} from '../../data/dialectMapData';
import {
  fetchDialectMapStats,
  type DialectMapStats,
  type ProvinceBaseline,
  type ProvinceDialectStats,
} from '../../services/dialectMapService';
import { speakBisaya } from '../../utils/audio';

// Strictly lock the viewport to the Philippines.
// Tight archipelago bounds — Batanes (~21.6N) to Tawi-Tawi (~4.4N),
// Palawan west (~117E) to eastern Mindanao (~127E).
const PH_BOUNDS = L.latLngBounds([4.35, 116.9], [21.6, 127.2]);
const PH_CENTER: [number, number] = [12.5, 122.5];
const WORLD_BOUNDS = L.latLngBounds([-85, -180], [85, 180]);

// No-key basemap providers, tried in order. CARTO basemaps now require an
// API key, so the primary is plain OSM and OSM France is the fallback.
const TILE_URLS = [
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
];

/** Seeded key cities — pins are colored by the dominant reported dialect of
 *  their province (first matching stats key wins; `keys` covers naming
 *  variants like 'Metro Manila' vs 'Manila'). Falls back to the region's
 *  expected dialect when no reports exist yet. */
const SEED_CITIES: {
  name: string;
  lat: number;
  lng: number;
  keys: string[];
  expectedDialect: string;
}[] = [
  {
    name: 'Davao City',
    lat: 7.07,
    lng: 125.61,
    keys: ['Davao', 'Davao del Sur', 'Davao City'],
    expectedDialect: 'cebuano',
  },
  { name: 'Cebu City', lat: 10.32, lng: 123.9, keys: ['Cebu'], expectedDialect: 'cebuano' },
  {
    name: 'Manila',
    lat: 14.6,
    lng: 120.98,
    keys: ['Metro Manila', 'Manila'],
    expectedDialect: 'tagalog',
  },
  {
    name: 'Quezon City',
    lat: 14.68,
    lng: 121.04,
    keys: ['Quezon City', 'Metro Manila'],
    expectedDialect: 'tagalog',
  },
  { name: 'Iloilo City', lat: 10.72, lng: 122.56, keys: ['Iloilo'], expectedDialect: 'hiligaynon' },
  { name: 'Laoag', lat: 18.2, lng: 120.59, keys: ['Ilocos Norte'], expectedDialect: 'ilocano' },
  { name: 'Legazpi', lat: 13.14, lng: 123.73, keys: ['Albay'], expectedDialect: 'bicolano' },
  {
    name: 'Tacloban',
    lat: 11.24,
    lng: 125.0,
    keys: ['Leyte', 'Tacloban'],
    expectedDialect: 'waray',
  },
  {
    name: 'San Fernando',
    lat: 16.62,
    lng: 120.32,
    keys: ['Pampanga'],
    expectedDialect: 'kapampangan',
  },
];

/** Resolve which stats province key a seed city maps to (prefers keys that
 *  actually have reported data). */
function cityStatsKey(
  city: (typeof SEED_CITIES)[number],
  provinces: Record<string, ProvinceDialectStats>
) {
  return city.keys.find((k) => provinces[k]?.total) || city.keys[0];
}

const CENTROIDS = centroids as unknown as Record<string, [number, number]>;
const MAX_MATCH_KM = 150;

/** Nearest PH province centroid to a lat/lng — stays on-device, the raw
 *  coordinates are never sent anywhere. Prefers candidates that resolve to a
 *  province with reported dialect data; falls back to the closest centroid.
 *  Returns null when beyond tracked coverage. */
function nearestProvince(
  lat: number,
  lng: number,
  provinces: Record<string, ProvinceDialectStats>
): { name: string; region: string; km: number; statsKey: string } | null {
  const candidates = Object.entries(CENTROIDS)
    .map(([name, [clat, clng]]) => ({
      name,
      km: Math.hypot((lat - clat) * 111, (lng - clng) * 111 * Math.cos((lat * Math.PI) / 180)),
    }))
    .filter((c) => c.km <= MAX_MATCH_KM)
    .sort((a, b) => a.km - b.km);
  if (candidates.length === 0) return null;

  const pick =
    candidates.find((c) => provinces[statsKeyFor(c.name, provinces)]?.total) || candidates[0];
  const statsKey = statsKeyFor(pick.name, provinces);
  const region =
    (
      geoJsonData.features.find((f) => f.properties?.name === pick.name)?.properties as
        ProvinceFeatureProps | undefined
    )?.region ||
    provinces[statsKey]?.region ||
    '';
  return { name: pick.name, region, km: pick.km, statsKey };
}

/** Map a GeoJSON province name to the key used in the stats aggregation
 *  (report province names can differ, e.g. 'Metro Manila' vs 'Manila'). */
function statsKeyFor(geoName: string, provinces: Record<string, ProvinceDialectStats>): string {
  if (provinces[geoName]?.total) return geoName;
  for (const city of SEED_CITIES) {
    if (city.keys.includes(geoName)) {
      const hit = city.keys.find((k) => provinces[k]?.total);
      if (hit) return hit;
    }
  }
  const lower = geoName.toLowerCase();
  const fuzzy = Object.keys(provinces).find(
    (k) =>
      k.toLowerCase() === lower ||
      k.toLowerCase().includes(lower) ||
      lower.includes(k.toLowerCase())
  );
  return fuzzy || geoName;
}

/** Normalize a place name for matching baseline rows: trim, lowercase,
 *  collapse whitespace. */
function normalizePlaceName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Friendly aliases for province keys that don't literally match a baseline
 *  row (e.g. the Manila marker uses the 'Metro Manila' stats key). */
const PROVINCE_ALIASES: Record<string, string> = {
  'metro manila': 'manila',
  'national capital region': 'manila',
  ncr: 'manila',
};

/** Case-insensitive, trimmed lookup into the ph_province_dialects baseline. */
function findBaselineEntry(
  place: string | null | undefined,
  baseline: Record<string, ProvinceBaseline>
): ProvinceBaseline | null {
  if (!place) return null;
  const wanted = normalizePlaceName(place);
  if (!wanted) return null;
  const rows = Object.entries(baseline);
  const exact = rows.find(([name]) => normalizePlaceName(name) === wanted);
  if (exact) return exact[1];
  const aliased = PROVINCE_ALIASES[wanted];
  if (aliased) {
    const aliasHit = rows.find(([name]) => normalizePlaceName(name) === aliased);
    if (aliasHit) return aliasHit[1];
  }
  const withoutCity = wanted.replace(/\s+city$/, '');
  if (withoutCity !== wanted) {
    const stripHit = rows.find(([name]) => normalizePlaceName(name) === withoutCity);
    if (stripHit) return stripHit[1];
  }
  return null;
}

/** GeoJSON region label for a province name, used when baseline data omits it. */
function geoRegionFor(place: string | null | undefined): string {
  if (!place) return '';
  const wanted = normalizePlaceName(place);
  const feature = geoJsonData.features.find(
    (f) => normalizePlaceName(String(f.properties?.name || '')) === wanted
  );
  return String((feature?.properties as ProvinceFeatureProps | undefined)?.region || '');
}

interface Props {
  onBack?: () => void;
  onPracticeDialect?: (dialectId: string) => void;
}

interface ProvinceFeatureProps {
  name: string;
  region: string;
}

const geoJsonData = provincesGeo as unknown as GeoJSON.FeatureCollection;

/** Read a theme CSS variable at render time — Leaflet applies path colors
 *  via SVG attributes where var() doesn't resolve, so resolve to real colors. */
function cssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** Modern pulsing map marker (Leaflet divIcon) — dialect-colored dot with a
 *  soft ping ring, optional report-count badge, and a selection ring. */
function cityMarkerIcon(opts: {
  color: string;
  ink: string;
  count: number;
  selected: boolean;
  dimmed: boolean;
}): L.DivIcon {
  const { color, ink, count, selected, dimmed } = opts;
  const badge =
    count > 0
      ? `<span class="absolute -top-1 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-white px-0.5 text-[8px] font-bold leading-none shadow" style="background:${color};color:${ink}">${count > 9 ? '9+' : count}</span>`
      : '';
  const ring = selected
    ? `<span class="absolute inline-flex h-9 w-9 rounded-full border-2" style="border-color:${color};opacity:.6"></span>`
    : '';
  return L.divIcon({
    className: '',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div class="relative flex h-[34px] w-[34px] items-center justify-center" style="opacity:${dimmed ? 0.35 : 1}">
      ${ring}
      <span class="absolute inline-flex h-[26px] w-[26px] animate-ping rounded-full" style="background:${color};opacity:.3"></span>
      <span class="relative flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-white shadow-md" style="background:${color};color:${ink}"></span>
      ${badge}
    </div>`,
  });
}

type MapScope = 'ph' | 'global';

/** Applies the active view scope: PH locks bounds/zoom to the country,
 *  Global unlocks and zooms out to the world. */
function MapScopeController({ scope }: { scope: MapScope }) {
  const map = useMap();
  useEffect(() => {
    if (scope === 'ph') {
      map.setMinZoom(5);
      map.setMaxBounds(PH_BOUNDS.pad(0.15));
      map.flyToBounds(PH_BOUNDS, { padding: [8, 8] });
    } else {
      map.setMinZoom(2);
      map.setMaxBounds(WORLD_BOUNDS);
      map.flyTo([20, 0], 2);
    }
  }, [map, scope]);
  return null;
}

/** Exposes the Leaflet map instance to the parent for Locate Me. */
function MapBridge({ onReady }: { onReady: (m: L.Map) => void }) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
  }, [map, onReady]);
  return null;
}

const KIND_ICON: Record<PhSearchKind, typeof MapPin> = {
  place: MapPin,
  region: MapPin,
  landmark: Landmark,
  alias: Tag,
  msme: Store,
  gov: Landmark,
  dialect: Tag,
  food: UtensilsCrossed,
  festival: CalendarDays,
  transit: Bus,
  emergency: PhoneCall,
};

const KIND_LABEL: Record<PhSearchKind, string> = {
  place: 'Place',
  region: 'Region',
  landmark: 'Landmark',
  alias: 'Local name',
  msme: 'Shop / MSME',
  gov: 'Government',
  dialect: 'Dialect',
  food: 'Food',
  festival: 'Festival',
  transit: 'Commute',
  emergency: 'Emergency',
};

export const DialectMapScreen: React.FC<Props> = ({ onBack, onPracticeDialect }) => {
  const [stats, setStats] = useState<DialectMapStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tileIndex, setTileIndex] = useState(0);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [scope, setScope] = useState<MapScope>('ph');
  const [userMarker, setUserMarker] = useState<{ lat: number; lng: number } | null>(null);
  const [locateMsg, setLocateMsg] = useState<string | null>(null);
  const [outsidePh, setOutsidePh] = useState(false);
  const [mapObj, setMapObj] = useState<L.Map | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [osmHits, setOsmHits] = useState<PhSearchEntry[]>([]);
  const [osmLoading, setOsmLoading] = useState(false);

  // Privacy-safe locate: coordinates stay on-device, used only to pan the
  // map — nothing is sent or stored.
  const handleLocate = () => {
    if (!navigator.geolocation) {
      setLocateMsg('Location is not supported on this device.');
      return;
    }
    // Geolocation requires a secure context (https:// or localhost).
    if (!window.isSecureContext) {
      setLocateMsg('Location needs HTTPS or localhost — open via https:// or http://localhost.');
      return;
    }
    setLocateMsg('Locating…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setUserMarker({ lat: latitude, lng: longitude });
        // Match to the nearest tracked PH province and open its detail card.
        const match = nearestProvince(latitude, longitude, provinces);
        if (match) {
          setSelected(match.statsKey);
          setOutsidePh(false);
          const target = CENTROIDS[match.name];
          if (target && mapObj) {
            // Frame both the user fix and the matched province centroid.
            mapObj.flyToBounds(
              L.latLngBounds(
                [Math.min(latitude, target[0]) - 0.3, Math.min(longitude, target[1]) - 0.5],
                [Math.max(latitude, target[0]) + 0.3, Math.max(longitude, target[1]) + 0.5]
              ),
              { padding: [30, 30] }
            );
          }
          setLocateMsg(`Matched: ${match.name}${match.region ? ` · ${match.region}` : ''}`);
        } else {
          setSelected(null);
          setOutsidePh(true);
          setLocateMsg('Outside tracked PH regions.');
          mapObj?.flyTo([latitude, longitude], Math.max(mapObj.getZoom(), 4));
        }
        window.setTimeout(() => setUserMarker(null), 15000);
      },
      (err) => {
        const detail =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied — click the lock/tune icon in the address bar, set Location to Allow, then retry.'
            : err.code === err.POSITION_UNAVAILABLE
              ? 'Location unavailable — check that GPS/location services are on.'
              : 'Location timed out — try again.';
        setLocateMsg(detail);
        console.warn('[dialect-map] geolocation error', err.code, err.message);
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false }
    );
  };

  useEffect(() => {
    let alive = true;
    fetchDialectMapStats().then((s) => {
      if (!alive) return;
      setStats(s);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const dominant = stats?.dominantDialect || {};
  const provinces = stats?.provinces || {};
  const baseline = stats?.baseline || {};

  // Dialects actually present in the data drive the filter pills.
  const presentDialects = useMemo(() => {
    const set = new Set<string>();
    for (const agg of Object.values(provinces)) {
      for (const d of Object.keys(agg.dialects)) set.add(d);
    }
    return [...set].sort();
  }, [provinces]);

  // Report count per dialect (for pill badges) and total for "All".
  const dialectTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const agg of Object.values(provinces)) {
      for (const [d, n] of Object.entries(agg.dialects)) {
        totals[d] = (totals[d] || 0) + n;
      }
    }
    return totals;
  }, [provinces]);

  // Selecting a dialect pill zooms to the provinces where it's dominant-ish
  // and opens the highest-report match as a preview card.
  const handleFilterSelect = (id: string | null) => {
    const next = filter === id ? null : id;
    setFilter(next);
    if (!next || !mapObj) return;
    const pts: [number, number][] = [];
    let bestKey: string | null = null;
    let bestCount = -1;
    for (const [geoName, c] of Object.entries(CENTROIDS)) {
      const key = statsKeyFor(geoName, provinces);
      const agg = provinces[key];
      if (!agg?.total || !agg.dialects[next]) continue;
      pts.push(c);
      if (agg.dialects[next] > bestCount) {
        bestCount = agg.dialects[next];
        bestKey = key;
      }
    }
    if (pts.length === 0) return;
    if (pts.length === 1) {
      mapObj.flyTo(pts[0], 7);
    } else {
      mapObj.flyToBounds(L.latLngBounds(pts), { padding: [40, 40] });
    }
    if (bestKey) setSelected(bestKey);
  };

  // ---- Philippines-focused search ------------------------------------------
  // Local catalog + province/region names from centroids; Nominatim is only
  // consulted on explicit submit when local results are empty.
  const regionByProvince = useMemo(() => {
    const map: Record<string, string> = {};
    for (const f of geoJsonData.features) {
      const p = f.properties as ProvinceFeatureProps | undefined;
      if (p?.name && p.region) map[p.name] = p.region;
    }
    return map;
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [] as PhSearchEntry[];
    const terms = q.split(/\s+/).filter(Boolean);
    const scored: { entry: PhSearchEntry; score: number }[] = [];

    for (const entry of PH_SEARCH_CATALOG) {
      const hay = [entry.name, ...(entry.keywords || []), entry.hint || ''].join(' ').toLowerCase();
      let score = 0;
      if (entry.name.toLowerCase() === q) score += 10;
      else if (entry.name.toLowerCase().startsWith(q)) score += 6;
      else if (entry.name.toLowerCase().includes(q)) score += 4;
      if (terms.every((t) => hay.includes(t))) score += 2;
      else if (hay.includes(q)) score += 1;
      if (score > 0) scored.push({ entry, score });
    }

    // Province / region matches from the centroids dataset.
    for (const [name, [lat, lng]] of Object.entries(CENTROIDS)) {
      const region = regionByProvince[name] || '';
      const hay = `${name} ${region}`.toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
      scored.push({
        entry: {
          id: `province:${name}`,
          name: region ? `${name} (${region})` : name,
          kind: 'place',
          lat,
          lng,
          province: name,
          hint: 'Province / region',
        },
        score: 5,
      });
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((s) => s.entry);
  }, [query, regionByProvince]);

  const handleSearchSelect = (entry: PhSearchEntry) => {
    setQuery('');
    setOsmHits([]);
    if (entry.dialectId) setFilter(entry.dialectId);
    // Resolve the province for the detail card: explicit field first, then
    // nearest centroid (stays on-device; nothing is sent anywhere).
    const prov =
      entry.province ||
      (entry.kind === 'place' && entry.id.startsWith('province:')
        ? entry.id.slice('province:'.length)
        : null) ||
      nearestProvince(entry.lat, entry.lng, provinces)?.name;
    if (prov) setSelected(statsKeyFor(prov, provinces));
    setOutsidePh(false);
    const zoom = entry.id.startsWith('province:') ? 7 : 11;
    mapObj?.flyTo([entry.lat, entry.lng], zoom);
  };

  // Optional OSM Nominatim fallback — only on explicit submit, PH-bounded.
  const handleSearchSubmit = async () => {
    const q = query.trim();
    if (q.length < 3 || searchResults.length > 0 || osmLoading) return;
    setOsmLoading(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ph&limit=5&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      const data = (await res.json()) as {
        lat: string;
        lon: string;
        display_name: string;
      }[];
      setOsmHits(
        (data || []).map((d, i) => {
          const lat = parseFloat(d.lat);
          const lng = parseFloat(d.lon);
          const near = nearestProvince(lat, lng, provinces);
          return {
            id: `osm:${i}:${d.display_name}`,
            name: d.display_name.split(',').slice(0, 2).join(',').trim(),
            kind: 'place' as PhSearchKind,
            lat,
            lng,
            province: near?.name,
            hint: 'OpenStreetMap result',
          };
        })
      );
    } catch {
      setOsmHits([]);
    } finally {
      setOsmLoading(false);
    }
  };

  // While the search panel is open, rows 2-3 hide so results stay readable.
  const searchPanelOpen =
    searchResults.length > 0 || osmHits.length > 0 || (query.trim().length >= 3 && !osmLoading);

  // Pills row scroll affordance — chevrons + edge fades track scroll position.
  const pillsScrollRef = useRef<HTMLDivElement | null>(null);
  const [pillsScroll, setPillsScroll] = useState({ left: false, right: false });
  const updatePillsScroll = () => {
    const el = pillsScrollRef.current;
    if (!el) return;
    setPillsScroll({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  };
  useEffect(() => {
    updatePillsScroll();
    window.addEventListener('resize', updatePillsScroll);
    return () => window.removeEventListener('resize', updatePillsScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentDialects.length, loading]);
  const scrollPills = (dir: -1 | 1) =>
    pillsScrollRef.current?.scrollBy({ left: dir * 160, behavior: 'smooth' });

  const selectedAgg: ProvinceDialectStats | null = selected ? provinces[selected] || null : null;
  const selectedCity = selected
    ? SEED_CITIES.find((c) => cityStatsKey(c, provinces) === selected)
    : undefined;
  const fallbackDialect = selectedCity?.expectedDialect || null;
  // Layer-2 baseline lookup from ph_province_dialects: case-insensitive and
  // trimmed, with a city-name fallback (e.g. Manila marker → 'Manila' row).
  const baselineEntry =
    findBaselineEntry(selected, baseline) ?? findBaselineEntry(selectedCity?.name, baseline);
  const liveReports = selectedAgg?.total ?? 0;
  const hasLiveReports = liveReports > 0;
  const selectedRegion =
    (hasLiveReports ? selectedAgg?.region : '') ||
    baselineEntry?.region ||
    selectedAgg?.region ||
    geoRegionFor(selected) ||
    'Philippines';
  const topDialects = selectedAgg
    ? Object.entries(selectedAgg.dialects)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
    : [];
  const baselineGreeting =
    baselineEntry?.greeting ||
    (baselineEntry && baselineEntry.primary !== UNCERTAIN_DIALECT_ID
      ? dialectGreetings(baselineEntry.primary)[0]
      : '') ||
    '';
  const baselinePrimary =
    baselineEntry && baselineEntry.primary !== UNCERTAIN_DIALECT_ID ? baselineEntry.primary : null;
  const practiceDialect =
    topDialects.length > 0 && topDialects[0][0] !== UNCERTAIN_DIALECT_ID
      ? topDialects[0][0]
      : (baselinePrimary ?? fallbackDialect);

  const styleFor = (feature?: GeoJSON.Feature) => {
    const props = feature?.properties as ProvinceFeatureProps | undefined;
    const name = props?.name || '';
    const dom = name ? dominant[name] || null : null;
    const dimmed = Boolean(filter && dom !== filter);
    const hasData = Boolean(dom && dom !== UNCERTAIN_DIALECT_ID);
    const isSelected = name !== '' && selected === name;
    // Land/stroke colors resolved from theme tokens — SVG attributes can't
    // use var(), so cssVar() reads the computed value.
    return {
      fillColor: dom ? dialectColor(dom) : cssVar('--map-land', '#F3EDDF'),
      fillOpacity: dimmed ? 0.06 : hasData ? 0.62 : 0.92,
      color: cssVar('--map-land-stroke', cssVar('--border', '#8A7B5C')),
      weight: isSelected ? 2.6 : 1.4,
      opacity: dimmed ? 0.45 : 1,
    };
  };

  const onEachFeature = (feature: GeoJSON.Feature, layer: L.Layer) => {
    const props = feature.properties as ProvinceFeatureProps | null;
    const name = props?.name || 'Unknown';
    layer.on({
      click: () => {
        setOutsidePh(false);
        setSelected((cur) => (cur === name ? null : name));
      },
      mouseover: (e) => {
        const target = e.target as L.Path;
        target.setStyle({ weight: 2, fillOpacity: 0.7 });
      },
      mouseout: (e) => {
        const target = e.target as L.Path;
        target.setStyle(styleFor(feature));
      },
    });
  };

  return (
    <div
      className="dialect-map-canvas relative h-full w-full overflow-hidden"
      style={{ background: 'var(--map-ocean, var(--surface))' }}
    >
      {/* Floating top overlay — single column: search, pills, scope+count.
          pointer-events-none on the column, auto on each row. */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-[1000] flex flex-col gap-2">
        {/* Row 1 — back button + full-width search pill */}
        <div className="pointer-events-auto flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Back"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition-transform active:scale-95"
              style={{
                background: 'color-mix(in srgb, var(--surface) 85%, transparent)',
                borderColor: 'color-mix(in srgb, var(--border) 70%, transparent)',
                color: 'var(--text-primary)',
              }}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <div className="relative min-w-0 flex-1">
            <div
              className="flex items-center gap-2 rounded-full border px-3.5 py-2.5 shadow-lg backdrop-blur-md transition-all duration-200"
              style={{
                borderColor: 'color-mix(in srgb, var(--border) 70%, transparent)',
                background: 'color-mix(in srgb, var(--surface) 85%, transparent)',
              }}
            >
              {osmLoading ? (
                <Loader2
                  className="h-4 w-4 shrink-0 animate-spin"
                  style={{ color: 'var(--text-secondary)' }}
                />
              ) : (
                <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
              )}
              <input
                value={query}
                onChange={(ev) => {
                  setQuery(ev.target.value);
                  setOsmHits([]);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') void handleSearchSubmit();
                  if (ev.key === 'Escape') {
                    setQuery('');
                    setOsmHits([]);
                  }
                }}
                placeholder="Search places, dialects, food, offices…"
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {query && (
                <button
                  onClick={() => {
                    setQuery('');
                    setOsmHits([]);
                  }}
                  aria-label="Clear search"
                  className="shrink-0 rounded-full p-0.5 transition-colors hover:opacity-70"
                >
                  <X className="h-3.5 w-3.5" style={{ color: 'var(--text-secondary)' }} />
                </button>
              )}
            </div>

            {/* Results dropdown — opaque card above everything while open */}
            {searchPanelOpen && (
              <div
                className="absolute inset-x-0 top-full z-[1200] mt-1.5 max-h-72 overflow-y-auto rounded-2xl border shadow-xl"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                {[...searchResults, ...osmHits].map((entry) => {
                  const Icon = KIND_ICON[entry.kind] || MapPin;
                  return (
                    <button
                      key={entry.id}
                      onClick={() => handleSearchSelect(entry)}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:opacity-80"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                        style={{
                          background: 'var(--surface-elevated, var(--border))',
                          color: 'var(--accent, #0F5C4C)',
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className="block truncate text-sm font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {entry.name}
                        </span>
                        <span
                          className="block truncate text-[11px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {KIND_LABEL[entry.kind]}
                          {entry.hint ? ` · ${entry.hint}` : ''}
                        </span>
                      </span>
                      {entry.dialectId && (
                        <span
                          className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            background: dialectColor(entry.dialectId) + '22',
                            color: dialectColor(entry.dialectId),
                          }}
                        >
                          {dialectLabel(entry.dialectId)}
                        </span>
                      )}
                    </button>
                  );
                })}
                {searchResults.length === 0 && osmHits.length === 0 && query.trim().length >= 3 && (
                  <div className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {osmLoading
                      ? 'Searching OpenStreetMap…'
                      : 'No local matches — press Enter to search OpenStreetMap.'}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Row 2 — dialect filter pills; hidden while search results show */}
        {!searchPanelOpen && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Left scroll chevron — flex sibling, never covers pills */}
            <button
              type="button"
              aria-label="Scroll filters left"
              disabled={!pillsScroll.left}
              onClick={() => scrollPills(-1)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition-all duration-200 active:scale-90 disabled:opacity-30"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="relative min-w-0 flex-1">
              <div
                ref={pillsScrollRef}
                onScroll={updatePillsScroll}
                className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto scroll-smooth px-0.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:snap-start"
              >
                {filter !== null && (
                  <button
                    onClick={() => handleFilterSelect(null)}
                    className="flex shrink-0 items-center gap-1 rounded-full border border-dashed px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur-md transition-all duration-200"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--border) 70%, transparent)',
                      background: 'var(--surface)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <X className="h-3 w-3" />
                    {dialectLabel(filter)}
                  </button>
                )}
                {presentDialects.map((id) => (
                  <button
                    key={id}
                    onClick={() => handleFilterSelect(id)}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur-md transition-all duration-200"
                    style={{
                      borderColor: filter === id ? dialectColor(id) : 'var(--border)',
                      background: filter === id ? dialectColor(id) : 'var(--surface)',
                      color: filter === id ? dialectInk(id) : 'var(--text-primary)',
                      boxShadow:
                        filter === id
                          ? `0 2px 8px ${dialectColor(id)}66`
                          : '0 1px 3px rgba(15, 23, 42, 0.12)',
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: dialectColor(id) }}
                    />
                    {dialectLabel(id)}
                    {dialectTotals[id] != null && (
                      <span
                        className="rounded-full px-1.5 text-[10px] font-bold"
                        style={{
                          background:
                            filter === id
                              ? 'rgba(0,0,0,0.15)'
                              : 'var(--surface-elevated, var(--border))',
                          color: filter === id ? dialectInk(id) : 'var(--text-secondary)',
                        }}
                      >
                        {dialectTotals[id]}
                      </span>
                    )}
                  </button>
                ))}
                {presentDialects.length === 0 && !loading && (
                  <span className="py-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    No dialect reports yet — use Chat, Voice, or Translator to contribute.
                  </span>
                )}
              </div>
              {/* Edge fades — clipped pills signal more items off-screen */}
              {pillsScroll.left && (
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 w-6"
                  style={{
                    background:
                      'linear-gradient(to right, var(--map-ocean, var(--surface)), transparent)',
                  }}
                />
              )}
              {pillsScroll.right && (
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 w-6"
                  style={{
                    background:
                      'linear-gradient(to left, var(--map-ocean, var(--surface)), transparent)',
                  }}
                />
              )}
            </div>

            {/* Right scroll chevron — flex sibling, never covers pills */}
            <button
              type="button"
              aria-label="Scroll filters right"
              disabled={!pillsScroll.right}
              onClick={() => scrollPills(1)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition-all duration-200 active:scale-90 disabled:opacity-30"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Row 3 — centered scope toggle; hidden while search shows */}
        {!searchPanelOpen && (
          <div className="pointer-events-auto flex items-center justify-center">
            <div
              className="flex items-center rounded-full border p-0.5 shadow-lg backdrop-blur-md"
              style={{
                borderColor: 'color-mix(in srgb, var(--border) 70%, transparent)',
                background: 'color-mix(in srgb, var(--surface) 88%, transparent)',
              }}
              role="tablist"
              aria-label="Map scope"
            >
              {(
                [
                  { id: 'ph', label: 'Philippines', icon: MapIcon },
                  { id: 'global', label: 'Global', icon: Globe },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={scope === id}
                  onClick={() => setScope(id)}
                  className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200"
                  style={{
                    background: scope === id ? 'var(--accent, #0F5C4C)' : 'transparent',
                    color:
                      scope === id ? 'var(--accent-foreground, #ffffff)' : 'var(--text-secondary)',
                    boxShadow: scope === id ? '0 1px 4px rgba(15, 92, 76, 0.35)' : 'none',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Map — full-bleed canvas */}
      <div className="absolute inset-0">
        <div
          className="relative h-full w-full overflow-hidden"
          style={{ background: 'var(--map-ocean, var(--surface))' }}
        >
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--accent)' }} />
              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Loading map…
              </span>
            </div>
          ) : (
            <MapContainer
              center={PH_CENTER}
              zoom={5}
              minZoom={2}
              maxZoom={11}
              maxBoundsViscosity={1.0}
              zoomControl={true}
              attributionControl={scope === 'global'}
              className="h-full w-full"
              style={{
                background: scope === 'ph' ? 'var(--map-ocean, var(--surface))' : 'var(--surface)',
              }}
            >
              <MapScopeController scope={scope} />
              <MapBridge onReady={setMapObj} />
              {scope === 'global' && (
                <TileLayer
                  url={TILE_URLS[tileIndex]}
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  eventHandlers={{
                    tileerror: () => {
                      setTileIndex((i) => {
                        if (i + 1 < TILE_URLS.length) return i + 1;
                        setTilesFailed(true);
                        return i;
                      });
                    },
                  }}
                />
              )}
              <GeoJSON
                key={JSON.stringify(dominant)}
                data={geoJsonData}
                style={styleFor}
                onEachFeature={onEachFeature}
              />
              {SEED_CITIES.map((city) => {
                const key = cityStatsKey(city, provinces);
                const dom = dominant[key];
                const dialect = dom && dom !== UNCERTAIN_DIALECT_ID ? dom : city.expectedDialect;
                const hasReports = Boolean(provinces[key]?.total);
                const isSelected = selected === key;
                const dimmed = Boolean(filter && dialect !== filter);
                return (
                  <Marker
                    key={city.name}
                    position={[city.lat, city.lng]}
                    icon={cityMarkerIcon({
                      color: dialectColor(dialect),
                      ink: dialectInk(dialect),
                      count: provinces[key]?.total ?? 0,
                      selected: isSelected,
                      dimmed,
                    })}
                    eventHandlers={{
                      click: () => {
                        setOutsidePh(false);
                        setSelected((cur) => (cur === key ? null : key));
                      },
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -14]}>
                      <span className="font-semibold">{city.name}</span>
                      <br />
                      {dialectLabel(dialect)}
                      {hasReports ? ` · ${provinces[key]?.total} reports` : ' · expected dialect'}
                    </Tooltip>
                  </Marker>
                );
              })}
              {userMarker && (
                <CircleMarker
                  center={[userMarker.lat, userMarker.lng]}
                  radius={8}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 2,
                    fillColor: '#2563eb',
                    fillOpacity: 0.95,
                  }}
                >
                  <Tooltip permanent direction="top" offset={[0, -8]}>
                    You are here (approx.)
                  </Tooltip>
                </CircleMarker>
              )}
            </MapContainer>
          )}
          {tilesFailed && !loading && (
            <div
              className="pointer-events-none absolute inset-x-4 top-40 rounded-xl border px-3 py-2 text-center text-xs"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              Map tiles unavailable — check your connection. Dialect data below still works.
            </div>
          )}
        </div>

        {/* Legend — collapsible so it never crowds the map or Locate Me */}
        <div className="absolute bottom-4 left-3 z-[400] max-w-[calc(100%-7.5rem)]">
          {!legendOpen ? (
            <button
              type="button"
              onClick={() => setLegendOpen(true)}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-sm transition-all duration-200 active:scale-95"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="flex -space-x-1">
                {PHILIPPINE_DIALECTS.filter((d) => presentDialects.includes(d.id))
                  .slice(0, 4)
                  .map((d) => (
                    <span
                      key={d.id}
                      className="h-2.5 w-2.5 rounded-full border border-white"
                      style={{ background: d.color }}
                    />
                  ))}
              </span>
              Legend
              <ChevronDown className="h-3 w-3" style={{ color: 'var(--text-secondary)' }} />
            </button>
          ) : (
            <div
              className="rounded-xl border px-3 py-2 shadow-md"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="mb-1 flex items-center justify-between gap-3">
                <p
                  className="text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Dominant dialect
                </p>
                <button
                  type="button"
                  onClick={() => setLegendOpen(false)}
                  aria-label="Collapse legend"
                  className="rounded-full p-0.5 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {PHILIPPINE_DIALECTS.filter((d) => presentDialects.includes(d.id)).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      handleFilterSelect(d.id);
                      setLegendOpen(false);
                    }}
                    className="flex items-center gap-1 text-[10px] transition-opacity hover:opacity-70"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
                    {d.label}
                    {dialectTotals[d.id] != null && (
                      <span style={{ color: 'var(--text-secondary)' }}>
                        ({dialectTotals[d.id]})
                      </span>
                    )}
                  </button>
                ))}
                {presentDialects.length === 0 && (
                  <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                    {UNCERTAIN_LABEL}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Locate Me — privacy-safe: coordinates never leave the device */}
        <button
          type="button"
          onClick={handleLocate}
          aria-label="Locate me on the map"
          className="absolute bottom-4 right-4 z-[500] flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold shadow-md transition-transform active:scale-95"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text-primary)',
          }}
        >
          <Crosshair className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          Locate Me
        </button>

        {locateMsg && (
          <div
            className="absolute left-1/2 top-40 z-[500] w-max max-w-[80%] -translate-x-1/2 rounded-2xl border px-3 py-1.5 text-center text-[11px] shadow-md leading-snug backdrop-blur-md"
            style={{
              background: 'color-mix(in srgb, var(--surface) 88%, transparent)',
              borderColor: 'var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            {locateMsg}
          </div>
        )}
      </div>

      {/* Outside-PH note card — floating bottom sheet over the map */}
      {outsidePh && !selected && (
        <div
          className="absolute inset-x-3 bottom-16 z-[600] max-h-[45dvh] overflow-y-auto rounded-2xl border p-4 shadow-lg backdrop-blur-md"
          style={{
            background: 'color-mix(in srgb, var(--surface) 92%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Outside tracked PH regions
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Your approximate location is outside the Philippines coverage area.
              </p>
            </div>
            <button
              onClick={() => setOutsidePh(false)}
              className="text-xs font-medium"
              style={{ color: 'var(--accent)' }}
            >
              Close
            </button>
          </div>
          <button
            onClick={() => {
              setScope('global');
              setOutsidePh(false);
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-opacity active:opacity-80"
            style={{ background: 'var(--accent)', color: 'var(--accent-foreground)' }}
          >
            <Globe className="h-4 w-4" />
            Switch to Global view
          </button>
        </div>
      )}

      {/* Province detail card — floating bottom sheet over the map */}
      {selected && (
        <div
          className="absolute inset-x-3 bottom-16 z-[600] max-h-[45dvh] overflow-y-auto rounded-2xl border p-3 shadow-xl backdrop-blur-md"
          style={{
            background: 'color-mix(in srgb, var(--surface) 94%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2
                className="flex items-center gap-1.5 text-sm font-bold leading-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    background:
                      hasLiveReports && topDialects[0]?.[0] !== UNCERTAIN_DIALECT_ID
                        ? dialectColor(topDialects[0][0])
                        : baselinePrimary
                          ? dialectColor(baselinePrimary)
                          : fallbackDialect
                            ? dialectColor(fallbackDialect)
                            : 'var(--border)',
                  }}
                />
                <span className="truncate">{selectedCity?.name ?? selected}</span>
              </h2>
              <p
                className="mt-0.5 flex items-center gap-1 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {selectedRegion}
                  {hasLiveReports ? ` · ${liveReports} report${liveReports === 1 ? '' : 's'}` : ''}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="shrink-0 text-xs font-medium"
              style={{ color: 'var(--accent)' }}
            >
              Close
            </button>
          </div>

          {hasLiveReports ? (
            <div className="mt-2 space-y-2">
              {topDialects.map(([dialect, count]) => {
                const pct = selectedAgg ? Math.round((count / selectedAgg.total) * 100) : 0;
                const greetings = dialectGreetings(
                  dialect === UNCERTAIN_DIALECT_ID ? null : dialect
                );
                return (
                  <div key={dialect}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {dialectLabel(dialect)}
                      </span>
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {pct}% · {count}
                      </span>
                    </div>
                    <div
                      className="mt-1 h-1.5 overflow-hidden rounded-full"
                      style={{ background: 'var(--border)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: dialectColor(dialect) }}
                      />
                    </div>
                    {greetings.length > 0 && dialect === topDialects[0][0] && (
                      <div className="mt-2 space-y-1">
                        {greetings.slice(0, 3).map((g) => (
                          <button
                            key={g}
                            onClick={() => void speakBisaya(g)}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors"
                            style={{ background: 'var(--surface-elevated, var(--surface))' }}
                          >
                            <Volume2
                              className="h-3.5 w-3.5 shrink-0"
                              style={{ color: 'var(--accent)' }}
                            />
                            <span style={{ color: 'var(--text-primary)' }}>{g}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : baselineEntry ? (
            <div className="mt-2 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: dialectColor(baselineEntry.primary) }}
                />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dialectLabel(baselineEntry.primary)}
                </span>
                {baselineEntry.secondary &&
                  baselineEntry.secondary !== UNCERTAIN_DIALECT_ID &&
                  baselineEntry.secondary !== baselineEntry.primary && (
                    <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      · also {dialectLabel(baselineEntry.secondary)}
                    </span>
                  )}
                <span
                  className="ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none"
                  style={{
                    background: 'var(--accent-tint, var(--surface-elevated, var(--surface)))',
                    borderColor: 'color-mix(in srgb, var(--accent) 24%, var(--border))',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Baseline dialect (Reference)
                </span>
              </div>
              {baselineGreeting && (
                <button
                  type="button"
                  onClick={() => void speakBisaya(baselineGreeting)}
                  aria-label={`Play sample greeting: ${baselineGreeting}`}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors active:opacity-80"
                  style={{ background: 'var(--surface-elevated, var(--surface))' }}
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="min-w-0 truncate" style={{ color: 'var(--text-primary)' }}>
                    “{baselineGreeting}”
                  </span>
                </button>
              )}
              <p className="text-[11px] leading-none" style={{ color: 'var(--text-secondary)' }}>
                0 community reports yet
              </p>
            </div>
          ) : fallbackDialect ? (
            <div className="mt-2 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: dialectColor(fallbackDialect) }}
                />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dialectLabel(fallbackDialect)}
                </span>
                <span
                  className="ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none"
                  style={{
                    background: 'var(--accent-tint, var(--surface-elevated, var(--surface)))',
                    borderColor: 'color-mix(in srgb, var(--accent) 24%, var(--border))',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Expected dialect
                </span>
              </div>
              {dialectGreetings(fallbackDialect)[0] && (
                <button
                  type="button"
                  onClick={() => void speakBisaya(dialectGreetings(fallbackDialect)[0])}
                  aria-label={`Play sample greeting: ${dialectGreetings(fallbackDialect)[0]}`}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors active:opacity-80"
                  style={{ background: 'var(--surface-elevated, var(--surface))' }}
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="min-w-0 truncate" style={{ color: 'var(--text-primary)' }}>
                    “{dialectGreetings(fallbackDialect)[0]}”
                  </span>
                </button>
              )}
              <p className="text-[11px] leading-none" style={{ color: 'var(--text-secondary)' }}>
                0 community reports yet
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              No dialect data for this area yet.
            </p>
          )}

          {practiceDialect && onPracticeDialect && (
            <button
              type="button"
              onClick={() => onPracticeDialect(practiceDialect)}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-opacity active:opacity-80"
              style={{ background: 'var(--accent)', color: 'var(--accent-foreground)' }}
            >
              <MessageSquare className="h-4 w-4" />
              Practice {dialectLabel(practiceDialect)} with Sulti AI
            </button>
          )}
        </div>
      )}
    </div>
  );
};
