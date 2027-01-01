import { NextResponse } from 'next/server';
import { swrFetch } from '@/lib/serverCache';
import type { LayerSourceMode, MaritimePort, MaritimeVessel } from '@/services/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAJOR_PORTS: MaritimePort[] = [
  { id: 'port-ist', name: 'Ambarlı / İstanbul', country: 'Türkiye', lat: 40.97, lng: 28.69, annualTeuM: 3.4 },
  { id: 'port-mer', name: 'Mersin Limanı', country: 'Türkiye', lat: 36.79, lng: 34.63, annualTeuM: 2.0 },
  { id: 'port-rot', name: 'Rotterdam', country: 'Hollanda', lat: 51.92, lng: 4.48, annualTeuM: 14.4 },
  { id: 'port-sin', name: 'Singapur', country: 'Singapur', lat: 1.26, lng: 103.82, annualTeuM: 39.0 },
  { id: 'port-sha', name: 'Şanghay', country: 'Çin', lat: 31.23, lng: 121.49, annualTeuM: 49.1 },
  { id: 'port-dxb', name: 'Jebel Ali', country: 'BAE', lat: 25.01, lng: 55.06, annualTeuM: 14.5 },
  { id: 'port-suez', name: 'Port Said (Süveyş)', country: 'Mısır', lat: 31.26, lng: 32.30, annualTeuM: 4.3 },
  { id: 'port-lax', name: 'Los Angeles', country: 'ABD', lat: 33.74, lng: -118.27, annualTeuM: 9.9 },
  { id: 'port-nyc', name: 'New York / NJ', country: 'ABD', lat: 40.67, lng: -74.05, annualTeuM: 8.5 },
  { id: 'port-san', name: 'Santos', country: 'Brezilya', lat: -23.96, lng: -46.31, annualTeuM: 4.9 },
  { id: 'port-bus', name: 'Busan', country: 'Güney Kore', lat: 35.10, lng: 129.04, annualTeuM: 22.8 },
  { id: 'port-dur', name: 'Durban', country: 'Güney Afrika', lat: -29.87, lng: 31.02, annualTeuM: 2.7 },
];

interface DigitrafficLocationFeature {
  mmsi?: number;
  geometry?: { coordinates?: [number, number] };
  properties?: {
    mmsi?: number;
    sog?: number;
    cog?: number;
    heading?: number;
    navStat?: number;
  };
}

interface DigitrafficVesselMeta {
  mmsi?: number;
  name?: string;
  destination?: string;
  shipType?: number;
  callSign?: string;
}

function classifyShipType(code?: number): MaritimeVessel['vesselType'] {
  if (typeof code !== 'number') return 'Kargo';
  if (code >= 80 && code <= 89) return code === 84 ? 'LNG' : 'Tanker';
  if (code >= 70 && code <= 79) return 'Konteyner';
  return 'Kargo';
}

function flagFromMmsi(mmsi: number): string {
  const mid = String(mmsi).slice(0, 3);
  const map: Record<string, string> = {
    '230': 'FI',
    '265': 'SE',
    '266': 'SE',
    '276': 'EE',
    '211': 'DE',
    '218': 'DE',
    '244': 'NL',
    '245': 'NL',
    '257': 'NO',
    '258': 'NO',
    '219': 'DK',
    '220': 'DK',
    '271': 'TR',
    '273': 'RU',
    '232': 'GB',
    '235': 'GB',
    '255': 'PT',
    '209': 'CY',
    '249': 'MT',
    '538': 'MH',
    '636': 'LR',
    '351': 'PA',
    '352': 'PA',
  };
  return map[mid] ?? 'INT';
}

interface MaritimeCachePayload {
  vessels: MaritimeVessel[];
  live: boolean;
}

const CACHE_KEY = 'maritime:digitraffic:v2';
const TTL_MS = 60_000;

async function fetchDigitrafficAis(): Promise<MaritimeCachePayload> {
  const fromMs = Date.now() - 10 * 60_000;
  const headers = {
    Accept: 'application/json',
    'Accept-Encoding': 'gzip',
    'Digitraffic-User': 'HerSeyIstatistik/1.0',
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7500);
  try {
    const [locRes, vesRes] = await Promise.all([
      fetch(`https://meri.digitraffic.fi/api/ais/v1/locations?from=${fromMs}`, {
        headers,
        signal: ctrl.signal,
        cache: 'no-store',
      }),
      fetch('https://meri.digitraffic.fi/api/ais/v1/vessels', {
        headers,
        signal: ctrl.signal,
        cache: 'no-store',
      }).catch(() => null),
    ]);

    if (!locRes.ok) throw new Error(`Digitraffic HTTP ${locRes.status}`);
    const locJson = (await locRes.json()) as { features?: DigitrafficLocationFeature[] };
    const metaList = vesRes && vesRes.ok
      ? ((await vesRes.json()) as DigitrafficVesselMeta[])
      : [];

    const metaByMmsi = new Map<number, DigitrafficVesselMeta>();
    for (const m of metaList) {
      if (typeof m.mmsi === 'number') metaByMmsi.set(m.mmsi, m);
    }

    const vessels: MaritimeVessel[] = [];
    for (const f of locJson.features ?? []) {
      const coords = f.geometry?.coordinates;
      const props = f.properties;
      const mmsi = props?.mmsi ?? f.mmsi;
      if (!coords || typeof mmsi !== 'number') continue;
      const [lng, lat] = coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const sog = typeof props?.sog === 'number' ? props.sog : 0;
      if (sog < 0.5) continue; // Keep actively underway vessels

      const meta = metaByMmsi.get(mmsi);
      const heading =
        typeof props?.heading === 'number' && props.heading >= 0 && props.heading <= 360
          ? props.heading
          : typeof props?.cog === 'number'
          ? props.cog
          : 0;

      vessels.push({
        id: `ais-${mmsi}`,
        name: meta?.name?.trim() || `MMSI ${mmsi}`,
        vesselType: classifyShipType(meta?.shipType),
        lat: Number(lat.toFixed(4)),
        lng: Number(lng.toFixed(4)),
        headingDeg: Math.round(heading) % 360,
        speedKnots: Number(sog.toFixed(1)),
        originPort: 'Baltık / Kuzey Avrupa AIS',
        destPort: meta?.destination?.trim() || 'Seyir Halinde',
        flag: flagFromMmsi(mmsi),
      });

      if (vessels.length >= 80) break;
    }

    return { vessels, live: vessels.length > 0 };
  } catch {
    return { vessels: [], live: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const result = await swrFetch<MaritimeCachePayload>(
    CACHE_KEY,
    TTL_MS,
    fetchDigitrafficAis,
    10 * 60_000
  );

  const hasLive = result.data.live && result.data.vessels.length > 0;
  const source: LayerSourceMode = hasLive
    ? result.fromCache
      ? 'cache'
      : 'live'
    : 'fallback';
  const status = hasLive ? (result.fromCache ? 'CACHED' : 'LIVE') : 'UNAVAILABLE';

  return NextResponse.json(
    {
      source,
      status,
      sourceName: 'Fintraffic Digitraffic Marine AIS (CC 4.0)',
      updatedAt: result.cachedAt,
      vessels: result.data.vessels,
      ports: MAJOR_PORTS,
    },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=180' } }
  );
}
