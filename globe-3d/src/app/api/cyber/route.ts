import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';
import type { CyberThreatArc, LayerSourceMode } from '@/services/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface FeodoEntry {
  ip_address?: string;
  port?: number;
  status?: string;
  as_number?: number;
  as_name?: string;
  country?: string;
  first_seen?: string;
  last_online?: string;
  malware?: string;
}

interface IodaAlert {
  datasource?: string;
  entity?: { code?: string; name?: string; type?: string };
  time?: number;
  level?: string;
  value?: number;
  historyValue?: number;
}

const ISO2_CENTROIDS: Record<string, { nameTr: string; lat: number; lng: number }> = {
  US: { nameTr: 'ABD', lat: 38.9, lng: -77.0 },
  DE: { nameTr: 'Almanya', lat: 50.1, lng: 8.7 },
  NL: { nameTr: 'Hollanda', lat: 52.37, lng: 4.9 },
  GB: { nameTr: 'Birleşik Krallık', lat: 51.5, lng: -0.1 },
  FR: { nameTr: 'Fransa', lat: 48.86, lng: 2.35 },
  RU: { nameTr: 'Rusya', lat: 55.7, lng: 37.6 },
  CN: { nameTr: 'Çin', lat: 31.2, lng: 121.5 },
  TR: { nameTr: 'Türkiye', lat: 41.0, lng: 29.0 },
  SG: { nameTr: 'Singapur', lat: 1.3, lng: 103.8 },
  BR: { nameTr: 'Brezilya', lat: -23.5, lng: -46.6 },
  JP: { nameTr: 'Japonya', lat: 35.7, lng: 139.7 },
  IN: { nameTr: 'Hindistan', lat: 19.1, lng: 72.9 },
  UA: { nameTr: 'Ukrayna', lat: 50.45, lng: 30.52 },
  PL: { nameTr: 'Polonya', lat: 52.23, lng: 21.01 },
  CA: { nameTr: 'Kanada', lat: 45.42, lng: -75.7 },
  AU: { nameTr: 'Avustralya', lat: -33.87, lng: 151.21 },
  KR: { nameTr: 'Güney Kore', lat: 37.57, lng: 126.98 },
  IT: { nameTr: 'İtalya', lat: 41.9, lng: 12.5 },
  ES: { nameTr: 'İspanya', lat: 40.42, lng: -3.7 },
  SE: { nameTr: 'İsveç', lat: 59.33, lng: 18.07 },
  FI: { nameTr: 'Finlandiya', lat: 60.17, lng: 24.94 },
  CH: { nameTr: 'İsviçre', lat: 47.37, lng: 8.54 },
  HK: { nameTr: 'Hong Kong', lat: 22.32, lng: 114.17 },
  ID: { nameTr: 'Endonezya', lat: -6.2, lng: 106.85 },
  VN: { nameTr: 'Vietnam', lat: 21.03, lng: 105.85 },
  MX: { nameTr: 'Meksika', lat: 19.43, lng: -99.13 },
  ZA: { nameTr: 'Güney Afrika', lat: -26.2, lng: 28.05 },
  IR: { nameTr: 'İran', lat: 35.69, lng: 51.39 },
  BG: { nameTr: 'Bulgaristan', lat: 42.7, lng: 23.32 },
  RO: { nameTr: 'Romanya', lat: 44.43, lng: 26.1 },
};

const EXCHANGE_TARGETS = [
  { country: 'Frankfurt (DE-CIX)', lat: 50.11, lng: 8.68 },
  { country: 'Amsterdam (AMS-IX)', lat: 52.37, lng: 4.89 },
  { country: 'Ashburn (US-East)', lat: 39.04, lng: -77.49 },
  { country: 'Londra (LINX)', lat: 51.51, lng: -0.13 },
  { country: 'Singapur (SGIX)', lat: 1.35, lng: 103.82 },
];

interface CyberCachePayload {
  items: CyberThreatArc[];
  live: boolean;
}

const CACHE_KEY = 'cyber:feodo-ioda:v2';
const TTL_MS = 5 * 60_000;

async function fetchLiveCyberIntel(): Promise<CyberCachePayload> {
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - 48 * 3600;

  const [feodoRaw, iodaRaw] = await Promise.all([
    fetchJsonWithTimeout<FeodoEntry[]>(
      'https://feodotracker.abuse.ch/downloads/ipblocklist.json',
      6000
    ).catch(() => null),
    fetchJsonWithTimeout<{ data?: IodaAlert[] }>(
      `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts?from=${fromSec}&until=${nowSec}&limit=20`,
      6000
    ).catch(() => null),
  ]);

  const items: CyberThreatArc[] = [];

  if (Array.isArray(feodoRaw)) {
    for (let i = 0; i < Math.min(feodoRaw.length, 14); i++) {
      const e = feodoRaw[i]!;
      const iso2 = (e.country ?? '').toUpperCase();
      const src = ISO2_CENTROIDS[iso2];
      if (!src) continue;
      const dst = EXCHANGE_TARGETS[i % EXCHANGE_TARGETS.length]!;
      const isOnline = e.status === 'online';
      const ts = e.last_online ? Date.parse(e.last_online) || Date.now() : Date.now();

      items.push({
        id: `feodo-${e.ip_address ?? i}-${e.port ?? 0}`,
        attackType: e.malware ? 'DDoS L3/L4' : 'HTTP L7',
        sourceCountry: `${src.nameTr} (${e.malware ?? 'Botnet C2'})`,
        targetCountry: dst.country,
        startLat: src.lat,
        startLng: src.lng,
        endLat: dst.lat,
        endLng: dst.lng,
        gbps: isOnline ? 320 : 120,
        severity: isOnline ? 'critical' : 'medium',
        timestamp: ts,
      });
    }
  }

  const iodaAlerts = Array.isArray(iodaRaw?.data) ? iodaRaw!.data : [];
  for (let i = 0; i < Math.min(iodaAlerts.length, 10); i++) {
    const a = iodaAlerts[i]!;
    if (a.level !== 'critical' && a.level !== 'warning') continue;
    const code = (a.entity?.code ?? '').toUpperCase();
    const geo = ISO2_CENTROIDS[code] ?? EXCHANGE_TARGETS[i % EXCHANGE_TARGETS.length]!;
    const anchor = EXCHANGE_TARGETS[(i + 2) % EXCHANGE_TARGETS.length]!;
    const dropRatio =
      typeof a.historyValue === 'number' && a.historyValue > 0 && typeof a.value === 'number'
        ? Math.max(0, Math.round((1 - a.value / a.historyValue) * 100))
        : 25;

    items.push({
      id: `ioda-${a.datasource ?? 'net'}-${code || i}-${a.time ?? nowSec}`,
      attackType: a.datasource === 'bgp' ? 'BGP Anomali' : 'Kesinti',
      sourceCountry: a.entity?.name ?? code ?? 'IODA Uyarısı',
      targetCountry: anchor.country,
      startLat: geo.lat,
      startLng: geo.lng,
      endLat: anchor.lat,
      endLng: anchor.lng,
      gbps: Math.max(40, dropRatio * 8),
      severity: a.level === 'critical' ? 'critical' : 'high',
      timestamp: typeof a.time === 'number' ? a.time * 1000 : Date.now(),
    });
  }

  return { items: items.slice(0, 24), live: items.length > 0 };
}

export async function GET() {
  const result = await swrFetch<CyberCachePayload>(
    CACHE_KEY,
    TTL_MS,
    fetchLiveCyberIntel,
    30 * 60_000
  );

  const hasLive = result.data.live && result.data.items.length > 0;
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
      sourceName: 'abuse.ch Feodo Tracker (CC0) + IODA Outage Alerts',
      updatedAt: result.cachedAt,
      items: result.data.items,
    },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
  );
}
