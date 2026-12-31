import { NextResponse } from 'next/server';
import referenceRaw from '@/data/connectivity-4g-5g.json';
import { swrFetch } from '@/lib/serverCache';
import type {
  ConnectivityCountryStat,
  ConnectivityPayload,
  LayerSourceMode,
} from '@/services/types';

export const dynamic = 'force-dynamic';

const CACHE_KEY = 'connectivity:4g5g:v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const REFERENCE_COUNTRIES = referenceRaw as ConnectivityCountryStat[];

interface CloudflareRadarSpeedSummary {
  success?: boolean;
  result?: {
    summary_0?: {
      bandwidthDownload?: string | number;
      bandwidthUpload?: string | number;
      latencyIdle?: string | number;
      jitterIdle?: string | number;
    };
  };
}

function computeQualityScore(dlMbps: number, latencyMs: number, jitterMs: number): number {
  const dlScore = Math.min(60, (dlMbps / 220) * 60);
  const latScore = Math.max(0, 28 - Math.max(0, latencyMs - 15) * 0.6);
  const jitScore = Math.max(0, 12 - Math.max(0, jitterMs - 3) * 0.9);
  return Math.round(Math.max(10, Math.min(100, dlScore + latScore + jitScore)));
}

async function fetchCloudflareRadarForCountry(
  base: ConnectivityCountryStat,
  token: string
): Promise<ConnectivityCountryStat | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const url = `https://api.cloudflare.com/client/v4/radar/quality/speed/summary?location=${encodeURIComponent(base.iso2)}&dateRange=7d`;
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as CloudflareRadarSpeedSummary;
    const s = raw.result?.summary_0;
    if (!raw.success || !s) return null;

    const dl = Number(s.bandwidthDownload);
    const ul = Number(s.bandwidthUpload);
    const lat = Number(s.latencyIdle);
    const jit = Number(s.jitterIdle);
    if (!Number.isFinite(dl) || dl <= 0) return null;

    const dlMbps = Number(dl.toFixed(1));
    const ulMbps = Number.isFinite(ul) ? Number(ul.toFixed(1)) : base.uploadMbps;
    const latencyMs = Number.isFinite(lat) ? Math.round(lat) : base.latencyMs;
    const jitterMs = Number.isFinite(jit) ? Number(jit.toFixed(1)) : base.jitterMs;

    return {
      ...base,
      downloadMbps: dlMbps,
      uploadMbps: ulMbps,
      latencyMs,
      jitterMs,
      qualityScore: computeQualityScore(dlMbps, latencyMs, jitterMs),
      updatedAt: new Date().toISOString(),
      sourceName: 'Cloudflare Radar Internet Quality',
      source: 'live',
      sourceNote: 'Cloudflare Radar 7 günlük canlı bant genişliği, RTT ve jitter özeti.',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchConnectivityPayload(): Promise<ConnectivityPayload> {
  const token = process.env.CLOUDFLARE_RADAR_TOKEN;
  if (token) {
    const results = await Promise.all(
      REFERENCE_COUNTRIES.slice(0, 12).map((c) => fetchCloudflareRadarForCountry(c, token))
    );
    const liveCount = results.filter(Boolean).length;
    if (liveCount > 0) {
      const merged = REFERENCE_COUNTRIES.map((c, idx) => results[idx] ?? c);
      return {
        source: 'live',
        sourceName: 'Cloudflare Radar Internet Quality',
        updatedAt: Date.now(),
        statusNote: `${liveCount} ülke Cloudflare Radar canlı hız/gecikme verisiyle güncellendi.`,
        countries: merged,
      };
    }
  }

  return {
    source: 'fallback',
    sourceName: 'Yerel 4.5G/5G Referans Veri Seti (connectivity-4g-5g.json)',
    updatedAt: Date.now(),
    statusNote:
      'CLOUDFLARE_RADAR_TOKEN tanımlı değil; yerel 4.5G/5G referans/önbellek katmanı kullanılıyor.',
    countries: REFERENCE_COUNTRIES,
  };
}

export async function GET() {
  const result = await swrFetch<ConnectivityPayload>(
    CACHE_KEY,
    CACHE_TTL_MS,
    fetchConnectivityPayload,
    12 * 60 * 60_000
  );
  return NextResponse.json(
    {
      ...result.data,
      source:
        result.fromCache && result.data.source === 'live'
          ? ('cache' as LayerSourceMode)
          : result.data.source,
    },
    { headers: { 'Cache-Control': `public, s-maxage=${CACHE_TTL_MS / 1000}, stale-while-revalidate=3600` } }
  );
}
