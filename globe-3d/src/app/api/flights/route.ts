import { NextResponse } from 'next/server';
import { cachedJsonResponse } from '@/lib/serverCache';
import { getAdsbProviderSpec, type AdsbProviderId } from '@/lib/adsbProviders';
import { classifyFlightCallsign } from '@/lib/flightClassifier';
import { cacheGet, cacheGetStale, cacheSet, getPubSubStatus, publishChannel } from '@/lib/redisPubSub';
import type { FlightTrack, LayerSourceMode } from '@/services/types';

export const dynamic = 'force-dynamic';

const GLOBAL_CACHE_KEY = 'opensky:global:all:v3';
const GLOBAL_CACHE_TTL_MS = 50_000; // 50s shared server/Redis cache
const OAUTH_CACHE_KEY = 'opensky:oauth:token:v1';
const OAUTH_CACHE_TTL_MS = 25 * 60_000;
const MAX_GLOBAL_FLIGHTS = 10_500;
const FLIGHTS_PUBSUB_CHANNEL = 'flights:global';

interface OpenSkyResponse {
  states?: Array<Array<string | number | boolean | null>>;
}

interface AdsbAircraftRecord {
  hex?: string;
  flight?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | 'ground';
  alt_geom?: number;
  gs?: number; // knots
  track?: number;
  r?: string;
}

interface AdsbJsonResponse {
  ac?: AdsbAircraftRecord[];
}

interface CachedGlobalPayload {
  items: FlightTrack[];
  provider: AdsbProviderId | 'fallback';
  statusNote: string;
}

const MAJOR_CORRIDORS: Array<[string, number, number, string, number, number, string[]]> = [
  ['IST', 41.27, 28.75, 'LHR', 51.47, -0.45, ['THY', 'BAW']],
  ['IST', 41.27, 28.75, 'JFK', 40.64, -73.78, ['THY', 'DAL']],
  ['IST', 41.27, 28.75, 'DXB', 25.25, 55.36, ['THY', 'UAE']],
  ['IST', 41.27, 28.75, 'FRA', 50.04, 8.56, ['THY', 'DLH', 'PGT']],
  ['IST', 41.27, 28.75, 'SIN', 1.36, 103.99, ['THY', 'SIA']],
  ['LHR', 51.47, -0.45, 'JFK', 40.64, -73.78, ['BAW', 'AAL', 'VIR', 'UAL']],
  ['CDG', 49.01, 2.55, 'ATL', 33.64, -84.43, ['AFR', 'DAL']],
  ['FRA', 50.04, 8.56, 'ORD', 41.98, -87.9, ['DLH', 'UAL', 'FDX']],
  ['AMS', 52.31, 4.76, 'LAX', 33.94, -118.41, ['KLM', 'DAL']],
  ['MAD', 40.47, -3.57, 'GRU', -23.43, -46.47, ['IBE', 'TAM']],
  ['LHR', 51.47, -0.45, 'DXB', 25.25, 55.36, ['BAW', 'UAE']],
  ['DXB', 25.25, 55.36, 'SYD', -33.95, 151.18, ['UAE', 'QFA']],
  ['DXB', 25.25, 55.36, 'BOM', 19.09, 72.87, ['UAE', 'AIC', 'IGO']],
  ['DOH', 25.27, 51.61, 'NRT', 35.76, 140.39, ['QTR', 'JAL']],
  ['HND', 35.55, 139.78, 'LAX', 33.94, -118.41, ['ANA', 'JAL', 'UAL', 'UPS']],
  ['ICN', 37.46, 126.44, 'SFO', 37.62, -122.38, ['KAL', 'AAR', 'UAL']],
  ['PEK', 40.08, 116.58, 'FRA', 50.04, 8.56, ['CCA', 'DLH']],
  ['PVG', 31.14, 121.81, 'SIN', 1.36, 103.99, ['CES', 'SIA', 'GTI']],
  ['HKG', 22.31, 113.92, 'SYD', -33.95, 151.18, ['CPA', 'QFA']],
  ['DEL', 28.56, 77.1, 'LHR', 51.47, -0.45, ['AIC', 'BAW']],
  ['JFK', 40.64, -73.78, 'LAX', 33.94, -118.41, ['AAL', 'DAL', 'UAL', 'JBU', 'FDX']],
  ['ORD', 41.98, -87.9, 'MIA', 25.79, -80.29, ['AAL', 'UAL', 'UPS']],
  ['DFW', 32.9, -97.04, 'SEA', 47.45, -122.31, ['AAL', 'ASA']],
  ['YYZ', 43.68, -79.63, 'YVR', 49.19, -123.18, ['ACA', 'WJA']],
  ['MEX', 19.44, -99.07, 'BOG', 4.7, -74.15, ['AMX', 'AVA']],
  ['GRU', -23.43, -46.47, 'EZE', -34.82, -58.54, ['TAM', 'ARG']],
  ['JNB', -26.14, 28.24, 'LHR', 51.47, -0.45, ['BAW', 'VIR', 'SAA']],
  ['CAI', 30.12, 31.41, 'RUH', 24.96, 46.7, ['MSR', 'SVA']],
  ['ADD', 8.98, 38.8, 'DXB', 25.25, 55.36, ['ETH', 'UAE']],
  ['SYD', -33.95, 151.18, 'AKL', -37.01, 174.79, ['QFA', 'ANZ']],
  ['FRA', 50.04, 8.56, 'FCO', 41.8, 12.24, ['DLH', 'ITY', 'RYR']],
  ['LHR', 51.47, -0.45, 'BCN', 41.3, 2.08, ['BAW', 'VLG', 'EZY']],
  ['SAW', 40.9, 29.31, 'AYT', 36.9, 30.8, ['PGT', 'THY', 'SXS']],
  ['ESB', 40.13, 32.99, 'ADB', 38.29, 27.16, ['THY', 'PGT']],
  ['MEM', 35.04, -89.98, 'ANC', 61.17, -150.0, ['FDX', 'UPS', 'GTI']],
  ['SDF', 38.17, -85.74, 'CGN', 50.87, 7.14, ['UPS', 'FDX', 'BOX']],
];

function computeHeading(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180;
  const dLng = (lng2 - lng1) * toRad;
  const y = Math.sin(dLng) * Math.cos(lat2 * toRad);
  const x =
    Math.cos(lat1 * toRad) * Math.sin(lat2 * toRad) -
    Math.sin(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function generateGlobalCorridorFlights(targetCount = 720): FlightTrack[] {
  const nowSec = Date.now() / 1000;
  const out: FlightTrack[] = [];

  for (let i = 0; i < targetCount; i++) {
    const corr = MAJOR_CORRIDORS[i % MAJOR_CORRIDORS.length]!;
    const [orig, oLat, oLng, dest, dLat, dLng, prefixes] = corr;
    const reverse = i % 2 === 1;
    const sLat = reverse ? dLat : oLat;
    const sLng = reverse ? dLng : oLng;
    const eLat = reverse ? oLat : dLat;
    const eLng = reverse ? oLng : dLng;

    const cycleSec = 7200 + (i % 19) * 310;
    const t = ((nowSec / cycleSec) + ((i * 0.6180339887) % 1)) % 1;
    const lateral = (((i * 37) % 11) - 5) * 0.32;

    const lat = Math.max(-78, Math.min(78, sLat + (eLat - sLat) * t + lateral));
    const lng = ((((sLng + (eLng - sLng) * t + lateral * 1.4 + 180) % 360) + 360) % 360) - 180;
    const headingDeg = computeHeading(sLat, sLng, eLat, eLng);

    let callsign: string;
    if (i % 29 === 0) {
      callsign = `RCH${100 + (i % 899)}`;
    } else if (i % 37 === 0) {
      callsign = `PHI${10 + (i % 89)}`;
    } else if (i % 17 === 0) {
      callsign = `N${100 + (i % 890)}SL`;
    } else {
      const pfx = prefixes[i % prefixes.length]!;
      callsign = `${pfx}${101 + ((i * 7) % 890)}`;
    }

    const category = classifyFlightCallsign(callsign);
    const hex = (0x4b0000 + i * 17).toString(16).padStart(6, '0');
    const velocityMs =
      category === 'helicopter' ? 68 : category === 'private' ? 185 : 225 + (i % 45);
    const altitudeM =
      category === 'helicopter'
        ? 1200 + (i % 900)
        : category === 'private'
        ? 6800 + (i % 3200)
        : 9400 + (i % 2800);

    out.push({
      id: hex,
      icao24: hex,
      callsign,
      category,
      origin: reverse ? dest : orig,
      destination: reverse ? orig : dest,
      originLat: sLat,
      originLng: sLng,
      destLat: eLat,
      destLng: eLng,
      lat,
      lng,
      altitudeM,
      velocityMs,
      headingDeg,
      country: category === 'military' ? 'Uluslararası' : 'Küresel Koridor',
      simulated: true,
    });
  }

  return out;
}

async function getOpenSkyBearerToken(): Promise<string | null> {
  const clientId = process.env.OPENSKY_CLIENT_ID;
  const clientSecret = process.env.OPENSKY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  const cached = await cacheGet<string>(OAUTH_CACHE_KEY);
  if (cached) return cached.data;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    });
    const res = await fetch(
      'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: ctrl.signal,
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: string };
    if (json.access_token) {
      await cacheSet(OAUTH_CACHE_KEY, json.access_token, OAUTH_CACHE_TTL_MS);
      return json.access_token;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRegionalAdsbProvider(
  url: string,
  providerLabel: string,
  extraHeaders?: Record<string, string>
): Promise<FlightTrack[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', ...extraHeaders },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as AdsbJsonResponse;
    const list = raw.ac ?? [];
    if (list.length === 0) return null;

    const out: FlightTrack[] = [];
    for (const a of list) {
      if (typeof a.lat !== 'number' || typeof a.lon !== 'number') continue;
      if (a.alt_baro === 'ground') continue;
      const hex = String(a.hex ?? '').trim().toLowerCase();
      if (!hex) continue;
      const callsign = String(a.flight ?? a.r ?? hex).trim().toUpperCase() || hex.toUpperCase();
      const altFt =
        typeof a.alt_baro === 'number'
          ? a.alt_baro
          : typeof a.alt_geom === 'number'
          ? a.alt_geom
          : 30000;
      out.push({
        id: hex,
        icao24: hex,
        callsign,
        category: classifyFlightCallsign(callsign),
        origin: 'ADS-B',
        destination: 'CANLI',
        originLat: a.lat,
        originLng: a.lon,
        destLat: a.lat,
        destLng: a.lon,
        lat: a.lat,
        lng: a.lon,
        altitudeM: Math.max(0, Math.round(altFt * 0.3048)),
        velocityMs: typeof a.gs === 'number' ? Number((a.gs * 0.514444).toFixed(1)) : 230,
        headingDeg: typeof a.track === 'number' ? a.track : 0,
        country: providerLabel,
        simulated: false,
      });
    }
    return out.length > 0 ? out : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRegionalProviders(
  lat: number,
  lng: number,
  distNm = 250
): Promise<{ items: FlightTrack[]; provider: AdsbProviderId } | null> {
  const clampedDist = Math.max(50, Math.min(250, Math.round(distNm)));
  const rLat = lat.toFixed(2);
  const rLng = lng.toFixed(2);

  const providers: Array<{
    id: AdsbProviderId;
    url: string;
    label: string;
    headers?: Record<string, string>;
  }> = [];

  if (process.env.AVIOADSB_API_KEY) {
    providers.push({
      id: 'avio_adsb',
      url: `https://api.avioadsb.com/v2/point/${rLat}/${rLng}/${clampedDist}`,
      label: 'AvioADSB Canlı',
      headers: { 'x-api-key': process.env.AVIOADSB_API_KEY },
    });
  }

  providers.push(
    {
      id: 'adsb_lol',
      url: `https://api.adsb.lol/v2/lat/${rLat}/lon/${rLng}/dist/${clampedDist}`,
      label: 'adsb.lol Canlı',
    },
    {
      id: 'adsb_fi',
      url: `https://opendata.adsb.fi/api/v2/lat/${rLat}/lon/${rLng}/dist/${clampedDist}`,
      label: 'adsb.fi Canlı',
    },
    {
      id: 'airplanes_live',
      url: `https://api.airplanes.live/v2/point/${rLat}/${rLng}/${clampedDist}`,
      label: 'airplanes.live Canlı',
    }
  );

  if (process.env.ADSBX_API_KEY) {
    providers.push({
      id: 'adsbx',
      url: `https://adsbexchange-com1.p.rapidapi.com/v2/lat/${rLat}/lon/${rLng}/dist/${clampedDist}/`,
      label: 'ADS-B Exchange Canlı',
      headers: {
        'x-rapidapi-key': process.env.ADSBX_API_KEY,
        'x-rapidapi-host': 'adsbexchange-com1.p.rapidapi.com',
      },
    });
  }

  for (const p of providers) {
    const items = await fetchRegionalAdsbProvider(p.url, p.label, p.headers);
    if (items && items.length > 0) return { items, provider: p.id };
  }
  return null;
}

async function fetchOpenSkyGlobal(): Promise<{ status: number; items: FlightTrack[] | null }> {
  const token = await getOpenSkyBearerToken();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch('https://opensky-network.org/api/states/all', {
      signal: ctrl.signal,
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return { status: res.status, items: null };

    const raw = (await res.json()) as OpenSkyResponse;
    const states = raw.states ?? [];
    const out: FlightTrack[] = [];

    for (let i = 0; i < states.length && out.length < MAX_GLOBAL_FLIGHTS; i++) {
      const s = states[i]!;
      const lng = s[5];
      const lat = s[6];
      const onGround = s[8];
      if (typeof lng !== 'number' || typeof lat !== 'number' || onGround === true) continue;

      const hex = String(s[0] ?? '').trim().toLowerCase();
      if (!hex) continue;
      const callsign = String(s[1] ?? '').trim().toUpperCase() || hex.toUpperCase();
      const country = String(s[2] ?? 'Bilinmiyor');

      out.push({
        id: hex,
        icao24: hex,
        callsign,
        category: classifyFlightCallsign(callsign),
        origin: country,
        destination: 'CANLI',
        originLat: lat,
        originLng: lng,
        destLat: lat,
        destLng: lng,
        lat,
        lng,
        altitudeM: typeof s[7] === 'number' ? Math.max(0, Math.round(s[7])) : 10000,
        velocityMs: typeof s[9] === 'number' ? Number(s[9].toFixed(1)) : 230,
        headingDeg: typeof s[10] === 'number' ? Number(s[10].toFixed(1)) : 0,
        country,
        simulated: false,
      });
    }

    return { status: 200, items: out.length >= 20 ? out : null };
  } catch {
    return { status: 0, items: null };
  } finally {
    clearTimeout(timer);
  }
}

interface GlobalRefreshResult {
  source: LayerSourceMode;
  provider: string;
  providerName: string;
  statusNote: string;
  updatedAt: number;
  items: FlightTrack[];
}

const GLOBAL_STALE_MS = 5 * 60_000;
const REG_STALE_MS = 2 * 60_000;

let globalRefreshPromise: Promise<GlobalRefreshResult> | null = null;
const regionalRefreshes = new Map<string, Promise<{ items: FlightTrack[]; provider: AdsbProviderId } | null>>();

function kickRegionalRefresh(
  lat: number,
  lng: number,
  dist: number
): Promise<{ items: FlightTrack[]; provider: AdsbProviderId } | null> {
  const key = `${lat.toFixed(2)}:${lng.toFixed(2)}:${dist}`;
  let p = regionalRefreshes.get(key);
  if (!p) {
    p = fetchRegionalProviders(lat, lng, dist).finally(() => {
      regionalRefreshes.delete(key);
    });
    regionalRefreshes.set(key, p);
    // Persist into shared cache when the refresh resolves with data
    void p.then((regional) => {
      if (regional && regional.items.length > 0) {
        void cacheSet(`adsbreg:${key}`, regional, 25_000);
      }
    });
  }
  return p;
}

async function refreshGlobalFlights(): Promise<GlobalRefreshResult> {
  // 3) Primary Global Feed: OpenSky Network (/api/states/all)
  const openSky = await fetchOpenSkyGlobal();
  if (openSky.items) {
    const payload: CachedGlobalPayload = {
      items: openSky.items,
      provider: 'opensky',
      statusNote: 'OpenSky Network küresel canlı ADS-B akışı',
    };
    await cacheSet(GLOBAL_CACHE_KEY, payload, GLOBAL_CACHE_TTL_MS);
    publishChannel(FLIGHTS_PUBSUB_CHANNEL, {
      source: 'live' as LayerSourceMode,
      provider: 'opensky',
      updatedAt: Date.now(),
      items: openSky.items,
    });
    return {
      source: 'live',
      provider: 'opensky',
      providerName: getAdsbProviderSpec('opensky').name,
      statusNote: payload.statusNote,
      updatedAt: Date.now(),
      items: openSky.items,
    };
  }

  // 4) Backup when OpenSky is 429 / unreachable: multi-region open ADS-B aggregation
  const hubs: Array<[number, number]> = [
    [49.0, 10.0],
    [39.5, -96.0],
    [40.0, 32.0],
    [35.5, 139.0],
  ];
  const adsbBatches = await Promise.all(hubs.map(([hLat, hLng]) => fetchRegionalProviders(hLat, hLng, 250)));
  const mergedMap = new Map<string, FlightTrack>();
  let activeProvider: AdsbProviderId = 'adsb_lol';
  for (const batch of adsbBatches) {
    if (!batch) continue;
    activeProvider = batch.provider;
    for (const f of batch.items) {
      mergedMap.set(f.id, f);
    }
  }

  if (mergedMap.size >= 40) {
    const adsbItems = Array.from(mergedMap.values());
    const payload: CachedGlobalPayload = {
      items: adsbItems,
      provider: activeProvider,
      statusNote: `OpenSky kota/erişim yedeği: ${getAdsbProviderSpec(activeProvider).name} çoklu bölge canlı birleşimi`,
    };
    await cacheSet(GLOBAL_CACHE_KEY, payload, 35_000);
    publishChannel(FLIGHTS_PUBSUB_CHANNEL, {
      source: 'live' as LayerSourceMode,
      provider: activeProvider,
      updatedAt: Date.now(),
      items: adsbItems,
    });
    return {
      source: 'live',
      provider: activeProvider,
      providerName: getAdsbProviderSpec(activeProvider).name,
      statusNote: payload.statusNote,
      updatedAt: Date.now(),
      items: adsbItems,
    };
  }

  // 5) Final Fallback: transparently labeled (never disguised as live).
  //    Cached briefly so repeated requests stay fast and SWR stale-serve works.
  const fallbackItems = generateGlobalCorridorFlights(720);
  const note =
    openSky.status === 429
      ? 'OpenSky hız sınırı (429) ve bölgesel ADS-B erişilemedi — etiketli yedek koridor verisi'
      : 'Harici ADS-B sağlayıcılarına erişilemedi — etiketli yedek koridor verisi';
  const fallbackPayload: CachedGlobalPayload = {
    items: fallbackItems,
    provider: 'fallback',
    statusNote: note,
  };
  await cacheSet(GLOBAL_CACHE_KEY, fallbackPayload, 20_000);
  return {
    source: 'fallback',
    provider: 'fallback',
    providerName: 'Yedek Koridor Modeli',
    statusNote: note,
    updatedAt: Date.now(),
    items: fallbackItems,
  };
}

function kickGlobalRefresh(): Promise<GlobalRefreshResult> {
  if (!globalRefreshPromise) {
    globalRefreshPromise = refreshGlobalFlights().finally(() => {
      globalRefreshPromise = null;
    });
  }
  return globalRefreshPromise;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const distParam = Number(searchParams.get('dist') ?? '250');
  const pubsub = getPubSubStatus();

  // 1) Regional zoom query (AvioADSB -> adsb.lol -> adsb.fi -> airplanes.live -> ADS-B Exchange)
  if (latParam !== null && lngParam !== null) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return NextResponse.json({ error: 'Geçersiz bölge koordinatları' }, { status: 400 });
    }
    const regDist = Math.max(50, Math.min(250, Math.round(Number.isFinite(distParam) ? distParam : 250)));
    const regKey = `adsbreg:${lat.toFixed(2)}:${lng.toFixed(2)}:${regDist}`;
    const regCached = await cacheGet<{ items: FlightTrack[]; provider: AdsbProviderId }>(regKey);
    if (regCached) {
      return cachedJsonResponse(`flights:reg:${regCached.storedAt}`, {
        source: 'cache' as LayerSourceMode,
        provider: regCached.data.provider,
        providerName: getAdsbProviderSpec(regCached.data.provider).name,
        cacheBackend: pubsub.backend,
        statusNote: 'Bölgesel ADS-B önbellek verisi',
        updatedAt: regCached.storedAt,
        items: regCached.data.items,
      });
    }
    // SWR: serve stale regional snapshot instantly, refresh in background
    const regStale = await cacheGetStale<{ items: FlightTrack[]; provider: AdsbProviderId }>(regKey, REG_STALE_MS);
    if (regStale) {
      void kickRegionalRefresh(lat, lng, regDist);
      return cachedJsonResponse(`flights:regs:${regStale.storedAt}`, {
        source: 'cache' as LayerSourceMode,
        provider: regStale.data.provider,
        providerName: getAdsbProviderSpec(regStale.data.provider).name,
        cacheBackend: pubsub.backend,
        statusNote: 'Bölgesel ADS-B bayat veri — arka planda yenileniyor',
        updatedAt: regStale.storedAt,
        items: regStale.data.items,
      });
    }
    const regional = await kickRegionalRefresh(lat, lng, regDist);
    if (regional && regional.items.length > 0) {
      return NextResponse.json({
        source: 'live' as LayerSourceMode,
        provider: regional.provider,
        providerName: getAdsbProviderSpec(regional.provider).name,
        cacheBackend: pubsub.backend,
        statusNote: `${getAdsbProviderSpec(regional.provider).name} canlı bölgesel ADS-B akışı`,
        updatedAt: Date.now(),
        items: regional.items,
      });
    }
  }

  // 2) Shared global cache (Redis REST or in-memory pub/sub) — SWR on miss
  const cached = await cacheGet<CachedGlobalPayload>(GLOBAL_CACHE_KEY);
  if (cached) {
    return cachedJsonResponse(`flights:glob:${cached.storedAt}`, {
      source: 'cache' as LayerSourceMode,
      provider: cached.data.provider,
      providerName:
        cached.data.provider === 'fallback'
          ? 'Koridor Yedek Modeli'
          : getAdsbProviderSpec(cached.data.provider).name,
      cacheBackend: pubsub.backend,
      statusNote: cached.data.statusNote,
      updatedAt: cached.storedAt,
      items: cached.data.items,
    });
  }

  const stale = await cacheGetStale<CachedGlobalPayload>(GLOBAL_CACHE_KEY, GLOBAL_STALE_MS);
  if (stale) {
    void kickGlobalRefresh();
    return cachedJsonResponse(`flights:globs:${stale.storedAt}`, {
      source: 'cache' as LayerSourceMode,
      provider: stale.data.provider,
      providerName:
        stale.data.provider === 'fallback'
          ? 'Koridor Yedek Modeli'
          : getAdsbProviderSpec(stale.data.provider).name,
      cacheBackend: pubsub.backend,
      statusNote: `${stale.data.statusNote} (bayat — arka planda yenileniyor)`,
      updatedAt: stale.storedAt,
      items: stale.data.items,
    });
  }

  const result = await kickGlobalRefresh();
  return NextResponse.json({
    ...result,
    cacheBackend: pubsub.backend,
  });
}
