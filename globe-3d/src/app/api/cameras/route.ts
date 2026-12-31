import { NextResponse } from 'next/server';
import { CURATED_CITY_CAMERAS, registerServerCameras } from '@/lib/cameraCatalog';
import { getCached, setCached } from '@/lib/serverCache';
import type { LayerSourceMode, LiveWebcamItem } from '@/services/types';

export const dynamic = 'force-dynamic';

const CACHE_KEY = 'cameras:global:real:v3';
const CACHE_TTL_MS = 15 * 60_000; // 15 min
const WINDY_CACHE_KEY = 'cameras:windy:v3';
const WINDY_CACHE_TTL_MS = 7 * 60_000; // ~7 min (Windy tokens expire at 10m)

async function fetchJsonSafe<T>(
  url: string,
  timeoutMs = 4500,
  headers?: Record<string, string>
): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', ...headers },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url: string, timeoutMs = 4500): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 1) Norway — Statens vegvesen (HLS + still fallback)
async function fetchNorwayVegvesen(): Promise<LiveWebcamItem[]> {
  interface VegFeature {
    id?: string;
    geometry?: { coordinates?: [number, number] };
    properties?: {
      kameraId?: string | number;
      stedsnavn?: string;
      vegnummer?: string;
      kommune?: string;
    };
  }
  const data = await fetchJsonSafe<{ features?: VegFeature[] }>(
    'https://ogckart-sn1.atlas.vegvesen.no/ogc/features/v1/collections/datex_3_1:CctvSimple/items?limit=16&f=json'
  );
  if (!data?.features) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const f of data.features) {
    const coords = f.geometry?.coordinates;
    const camId = String(f.properties?.kameraId ?? f.id ?? '').trim();
    if (!coords || coords.length < 2 || !camId) continue;
    const city = f.properties?.kommune?.trim() || 'Norveç';
    const title = f.properties?.stedsnavn?.trim() || `${city} Karayolu`;
    out.push({
      id: `no-veg-${camId}`,
      title: `${city} — ${title}`,
      countryCode: 'NO',
      countryName: 'Norveç',
      country: 'Norveç',
      city,
      lat: Number(coords[1]),
      lng: Number(coords[0]),
      streamType: 'hls',
      streamUrl: `https://kamera.vegvesen.no/public/${encodeURIComponent(camId)}/manifest.m3u8`,
      previewUrl: `https://kamera.atlas.vegvesen.no/api/images/${encodeURIComponent(camId)}`,
      sourceUrl: 'https://www.vegvesen.no/trafikk/',
      category: 'traffic',
      provider: 'Statens vegvesen',
      attribution: 'Statens vegvesen (NLOD)',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 2) USA Delaware — DelDOT HTTPS HLS
async function fetchUsDeldot(): Promise<LiveWebcamItem[]> {
  interface DelCam {
    id?: string;
    title?: string;
    county?: string;
    lat?: number;
    lon?: number;
    urls?: { m3u8?: string; jpg?: string };
  }
  const data = await fetchJsonSafe<{ videoCameras?: DelCam[] }>(
    'https://tmc.deldot.gov/json/videocamera.json'
  );
  if (!data?.videoCameras) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const c of data.videoCameras) {
    if (out.length >= 10) break;
    const hls = c.urls?.m3u8;
    if (!hls || typeof c.lat !== 'number' || typeof c.lon !== 'number') continue;
    const city = c.county ? `${c.county}, DE` : 'Delaware';
    out.push({
      id: `us-del-${c.id ?? out.length}`,
      title: c.title || `Delaware Trafik #${out.length + 1}`,
      countryCode: 'US',
      countryName: 'ABD',
      country: 'ABD',
      city,
      lat: c.lat,
      lng: c.lon,
      streamType: 'hls',
      streamUrl: hls.replace(/^http:\/\//i, 'https://'),
      previewUrl: (c.urls?.jpg ?? '').replace(/^http:\/\//i, 'https://'),
      sourceUrl: 'https://deldot.gov/map/',
      category: 'traffic',
      provider: 'DelDOT',
      attribution: 'Delaware Department of Transportation',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 3) UK London — TfL JamCams (Still image via proxy)
async function fetchUkTflJamCams(): Promise<LiveWebcamItem[]> {
  interface TflPlace {
    id?: string;
    commonName?: string;
    lat?: number;
    lon?: number;
    additionalProperties?: Array<{ key?: string; value?: string }>;
  }
  const data = await fetchJsonSafe<TflPlace[]>('https://api.tfl.gov.uk/Place/Type/JamCam', 5000);
  if (!Array.isArray(data)) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const p of data) {
    if (out.length >= 14) break;
    if (typeof p.lat !== 'number' || typeof p.lon !== 'number' || !p.id) continue;
    const imgUrl = p.additionalProperties?.find((a) => a.key === 'imageUrl')?.value;
    if (!imgUrl) continue;
    out.push({
      id: `gb-tfl-${p.id.replace(/[^a-zA-Z0-9_-]/g, '')}`,
      title: p.commonName || 'Londra JamCam',
      countryCode: 'GB',
      countryName: 'Birleşik Krallık',
      country: 'Birleşik Krallık',
      city: 'Londra',
      lat: p.lat,
      lng: p.lon,
      streamType: 'still',
      streamUrl: imgUrl,
      previewUrl: imgUrl,
      sourceUrl: 'https://tfl.gov.uk/traffic/status/',
      category: 'traffic',
      provider: 'TfL JamCams',
      attribution: 'Powered by TfL Open Data',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 4) Finland — Fintraffic Weathercams
async function fetchFinlandFintraffic(): Promise<LiveWebcamItem[]> {
  interface FinFeature {
    id?: string;
    geometry?: { coordinates?: [number, number] };
    properties?: {
      id?: string;
      name?: string;
      municipality?: string;
      presets?: Array<{ id?: string; imageUrl?: string }>;
    };
  }
  const data = await fetchJsonSafe<{ features?: FinFeature[] }>(
    'https://tie.digitraffic.fi/api/weathercam/v1/stations',
    5000,
    { 'Digitraffic-User': 'HerSeyIstatistik/1.0' }
  );
  if (!data?.features) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const f of data.features) {
    if (out.length >= 12) break;
    const coords = f.geometry?.coordinates;
    const sid = f.properties?.id ?? f.id;
    const preset = f.properties?.presets?.[0];
    if (!coords || coords.length < 2 || !sid || !preset?.id) continue;
    const imgUrl =
      preset.imageUrl || `https://weathercam.digitraffic.fi/${encodeURIComponent(preset.id)}.jpg`;
    const city = f.properties?.municipality || 'Helsinki';
    out.push({
      id: `fi-ft-${sid}`,
      title: `${city} — ${f.properties?.name || 'Kelikamera'}`,
      countryCode: 'FI',
      countryName: 'Finlandiya',
      country: 'Finlandiya',
      city,
      lat: Number(coords[1]),
      lng: Number(coords[0]),
      streamType: 'still',
      streamUrl: imgUrl,
      previewUrl: imgUrl,
      sourceUrl: 'https://www.digitraffic.fi/',
      category: 'weather',
      provider: 'Fintraffic Weathercams',
      attribution: 'Fintraffic / Digitraffic (CC BY 4.0)',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 5) Canada — Open Calgary (Socrata) & DriveBC
async function fetchCanadaCameras(): Promise<LiveWebcamItem[]> {
  interface CalgaryCam {
    camera_url?: { url?: string; description?: string };
    camera_location?: string;
    point?: { coordinates?: [number, number] };
  }
  const out: LiveWebcamItem[] = [];
  const nowIso = new Date().toISOString();

  const calgary = await fetchJsonSafe<CalgaryCam[]>(
    'https://data.calgary.ca/resource/k7p9-kppz.json?$limit=8'
  );
  if (Array.isArray(calgary)) {
    calgary.forEach((c, idx) => {
      const coords = c.point?.coordinates;
      const url = c.camera_url?.url;
      if (!coords || coords.length < 2 || !url) return;
      out.push({
        id: `ca-yyc-${idx}`,
        title: c.camera_location || c.camera_url?.description || `Calgary Kamera #${idx + 1}`,
        countryCode: 'CA',
        countryName: 'Kanada',
        country: 'Kanada',
        city: 'Calgary',
        lat: Number(coords[1]),
        lng: Number(coords[0]),
        streamType: 'still',
        streamUrl: url,
        previewUrl: url,
        sourceUrl: 'https://data.calgary.ca/',
        category: 'traffic',
        provider: 'Open Calgary',
        attribution: 'City of Calgary Open Data',
        status: 'LIVE',
        lastVerified: nowIso,
      });
    });
  }

  interface DriveBcCam {
    id?: number;
    name?: string;
    location?: { coordinates?: [number, number] };
    links?: { imageDisplay?: string };
  }
  const bc = await fetchJsonSafe<DriveBcCam[]>('https://drivebc.ca/api/webcams/?format=json', 4500);
  if (Array.isArray(bc)) {
    for (const c of bc) {
      if (out.length >= 14) break;
      const coords = c.location?.coordinates;
      const img = c.links?.imageDisplay;
      if (!coords || coords.length < 2 || !img || !c.id) continue;
      out.push({
        id: `ca-bc-${c.id}`,
        title: c.name || `British Columbia #${c.id}`,
        countryCode: 'CA',
        countryName: 'Kanada',
        country: 'Kanada',
        city: 'Vancouver / BC',
        lat: Number(coords[1]),
        lng: Number(coords[0]),
        streamType: 'still',
        streamUrl: img,
        previewUrl: img,
        sourceUrl: 'https://drivebc.ca/',
        category: 'traffic',
        provider: 'DriveBC',
        attribution: 'Province of British Columbia',
        status: 'LIVE',
        lastVerified: nowIso,
      });
    }
  }
  return out;
}

// 6) Australia — Live Traffic NSW (Sydney)
async function fetchAustraliaNsw(): Promise<LiveWebcamItem[]> {
  interface NswFeature {
    id?: string;
    geometry?: { coordinates?: [number, number] };
    properties?: { title?: string; region?: string; href?: string };
  }
  const data = await fetchJsonSafe<{ features?: NswFeature[] }>(
    'https://data.livetraffic.com/cameras/traffic-cam.json'
  );
  if (!data?.features) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const f of data.features) {
    if (out.length >= 10) break;
    const coords = f.geometry?.coordinates;
    const href = f.properties?.href;
    if (!coords || coords.length < 2 || !href) continue;
    const city = f.properties?.region?.includes('SYD') ? 'Sidney' : f.properties?.region || 'Sidney';
    out.push({
      id: `au-nsw-${String(f.id ?? out.length).replace(/[^a-zA-Z0-9_-]/g, '')}`,
      title: f.properties?.title || 'Sidney Trafik Kamerası',
      countryCode: 'AU',
      countryName: 'Avustralya',
      country: 'Avustralya',
      city,
      lat: Number(coords[1]),
      lng: Number(coords[0]),
      streamType: 'still',
      streamUrl: href,
      previewUrl: href,
      sourceUrl: 'https://www.livetraffic.com/',
      category: 'traffic',
      provider: 'Live Traffic NSW',
      attribution: 'Transport for NSW Open Data',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 7) Spain — Servei Català de Trànsit (XML)
async function fetchSpainCatalunya(): Promise<LiveWebcamItem[]> {
  const xml = await fetchTextSafe('https://www.gencat.cat/transit/opendata/cameres.xml');
  if (!xml) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  const blocks = xml.match(/<camera[\s\S]*?<\/camera>/gi) ?? [];
  for (let i = 0; i < blocks.length && out.length < 8; i++) {
    const b = blocks[i]!;
    const pick = (tag: string) => {
      const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(b);
      return m ? m[1]!.replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
    };
    const lat = Number(pick('latitud') || pick('lat'));
    const lng = Number(pick('longitud') || pick('lon'));
    const img = pick('url') || pick('imatge');
    const title = pick('descripcio') || pick('nom') || `Barselona Trafik #${i + 1}`;
    const city = pick('municipi') || 'Barselona';
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !img.startsWith('http')) continue;
    out.push({
      id: `es-sct-${i}`,
      title,
      countryCode: 'ES',
      countryName: 'İspanya',
      country: 'İspanya',
      city,
      lat,
      lng,
      streamType: 'still',
      streamUrl: img,
      previewUrl: img,
      sourceUrl: 'https://transit.gencat.cat/',
      category: 'traffic',
      provider: 'Servei Català de Trànsit',
      attribution: 'Generalitat de Catalunya Open Data',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 8) USA Nature/Rivers — USGS HIVIS
async function fetchUsgsHivis(): Promise<LiveWebcamItem[]> {
  interface UsgsCam {
    camId?: string;
    camName?: string;
    state?: string;
    lat?: number;
    lng?: number;
    smallImg?: string;
    largeImg?: string;
  }
  const data = await fetchJsonSafe<UsgsCam[]>(
    'https://api.waterdata.usgs.gov/nims/v0/cameras?limit=10'
  );
  if (!Array.isArray(data)) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const c of data) {
    if (out.length >= 8) break;
    const img = c.largeImg || c.smallImg;
    if (!img || typeof c.lat !== 'number' || typeof c.lng !== 'number' || !c.camId) continue;
    out.push({
      id: `us-usgs-${c.camId}`,
      title: c.camName || 'USGS Nehir & Doğa Kamerası',
      countryCode: 'US',
      countryName: 'ABD',
      country: 'ABD',
      city: c.state ? `${c.state} (Doğa)` : 'ABD Doğa',
      lat: c.lat,
      lng: c.lng,
      streamType: 'still',
      streamUrl: img,
      previewUrl: img,
      sourceUrl: 'https://apps.usgs.gov/hivis/',
      category: 'nature',
      provider: 'USGS HIVIS',
      attribution: 'U.S. Geological Survey (Public Domain)',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  return out;
}

// 9) Optional Windy Webcams v3 (7-minute token-safe cache)
async function fetchOptionalWindy(): Promise<LiveWebcamItem[]> {
  const key = process.env.WINDY_API_KEY || process.env.WINDY_WEBCAMS_API_KEY;
  if (!key) return [];

  const cached = getCached<LiveWebcamItem[]>(WINDY_CACHE_KEY);
  if (cached) return cached.data;

  interface WindyRes {
    webcams?: Array<{
      webcamId?: number;
      title?: string;
      location?: { city?: string; country?: string; country_code?: string; latitude?: number; longitude?: number };
      images?: { current?: { preview?: string } };
      urls?: { detail?: string };
    }>;
  }
  const raw = await fetchJsonSafe<WindyRes>(
    'https://api.windy.com/webcams/api/v3/webcams?limit=12&include=location,images,urls',
    5000,
    { 'x-windy-api-key': key }
  );
  if (!raw?.webcams) return [];
  const nowIso = new Date().toISOString();
  const out: LiveWebcamItem[] = [];
  for (const w of raw.webcams) {
    const lat = w.location?.latitude;
    const lng = w.location?.longitude;
    const img = w.images?.current?.preview;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !img || !w.webcamId) continue;
    const cName = w.location?.country || 'Dünya';
    out.push({
      id: `windy-${w.webcamId}`,
      title: w.title || 'Windy Canlı Kamera',
      countryCode: (w.location?.country_code || 'XX').toUpperCase(),
      countryName: cName,
      country: cName,
      city: w.location?.city || cName,
      lat,
      lng,
      streamType: 'still',
      streamUrl: img,
      previewUrl: img,
      sourceUrl: w.urls?.detail || 'https://www.windy.com/',
      category: 'weather',
      provider: 'Windy Webcams v3',
      attribution: 'Windy.com Webcams API v3',
      status: 'LIVE',
      lastVerified: nowIso,
    });
  }
  if (out.length > 0) setCached(WINDY_CACHE_KEY, out, WINDY_CACHE_TTL_MS);
  return out;
}

export async function GET() {
  const cached = getCached<{
    source: LayerSourceMode;
    updatedAt: number;
    countryCounts: Record<string, number>;
    items: LiveWebcamItem[];
  }>(CACHE_KEY);

  if (cached) {
    registerServerCameras(cached.data.items);
    return NextResponse.json({
      ...cached.data,
      source: 'cache' as LayerSourceMode,
    });
  }

  const results = await Promise.allSettled([
    fetchNorwayVegvesen(),
    fetchUsDeldot(),
    fetchUkTflJamCams(),
    fetchFinlandFintraffic(),
    fetchCanadaCameras(),
    fetchAustraliaNsw(),
    fetchSpainCatalunya(),
    fetchUsgsHivis(),
    fetchOptionalWindy(),
  ]);

  const liveFetched: LiveWebcamItem[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value.length > 0) {
      liveFetched.push(...r.value);
    }
  }

  // Merge live API feeds with curated verified real city/square/coastal cameras
  const deduped = new Map<string, LiveWebcamItem>();
  for (const c of [...CURATED_CITY_CAMERAS, ...liveFetched]) {
    deduped.set(c.id, c);
  }
  const items = Array.from(deduped.values());
  registerServerCameras(items);

  const countryCounts: Record<string, number> = {};
  for (const c of items) {
    countryCounts[c.countryName] = (countryCounts[c.countryName] ?? 0) + 1;
  }

  const source: LayerSourceMode = liveFetched.length > 0 ? 'live' : 'fallback';
  const payload = {
    source,
    updatedAt: Date.now(),
    countryCounts,
    items,
  };

  setCached(CACHE_KEY, payload, CACHE_TTL_MS);
  return NextResponse.json(payload);
}
