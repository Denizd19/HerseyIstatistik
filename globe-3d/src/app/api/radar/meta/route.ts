import { NextResponse } from 'next/server';
import {
  isValidRainViewerPath,
  RAINVIEWER_MAX_ZOOM,
  type RadarMetaStatus,
} from '@/lib/radarUtils';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface RainViewerRawResponse {
  host?: string;
  radar?: {
    past?: Array<{ time: number; path: string }>;
  };
}

export interface RadarFrameMeta {
  time: number;
  path: string;
}

export interface RadarMetaResponse {
  host: string;
  past: RadarFrameMeta[];
  source: 'RainViewer';
  maxZoom: number;
  status: RadarMetaStatus;
  updatedAt: number;
  fallbackCloudUrl: string;
  note: string;
}

const CACHE_KEY = 'radar:rainviewer:meta:v2';
const SWR_TTL_MS = 3 * 60_000; // 3-minute SWR cache (2-5 min window)

const NOAA_FALLBACK_CLOUD_URL =
  'https://nowcoast.noaa.gov/geoserver/observations/satellite/ows?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=global_longwave_imagery_mosaic&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/png&TRANSPARENT=TRUE';

export async function GET() {
  try {
    const result = await swrFetch<{ host: string; past: RadarFrameMeta[] }>(
      CACHE_KEY,
      SWR_TTL_MS,
      async () => {
        const raw = await fetchJsonWithTimeout<RainViewerRawResponse>(
          'https://api.rainviewer.com/public/weather-maps.json',
          5500
        );

        const rawHost =
          typeof raw.host === 'string' && raw.host.startsWith('https://')
            ? raw.host.replace(/\/+$/, '')
            : 'https://tilecache.rainviewer.com';

        // 2026 RainViewer free tier: strictly use radar.past (last 2 hours, 10-min observed frames).
        // Do NOT depend on removed nowcast or IR arrays.
        const past = Array.isArray(raw.radar?.past)
          ? raw.radar.past
              .filter(
                (f): f is RadarFrameMeta =>
                  typeof f?.time === 'number' &&
                  Number.isFinite(f.time) &&
                  typeof f?.path === 'string' &&
                  isValidRainViewerPath(f.path)
              )
              .sort((a, b) => a.time - b.time)
          : [];

        if (past.length === 0) {
          throw new Error('RainViewer returned empty radar.past frames');
        }

        return { host: rawHost, past };
      }
    );

    const status: RadarMetaStatus = result.fromCache ? 'CACHED' : 'LIVE';
    const body: RadarMetaResponse = {
      host: result.data.host,
      past: result.data.past,
      source: 'RainViewer',
      maxZoom: RAINVIEWER_MAX_ZOOM,
      status,
      updatedAt: result.cachedAt,
      fallbackCloudUrl: NOAA_FALLBACK_CLOUD_URL,
      note: 'Son 2 saatlik gözlem (10 dk kareler, maks. yerel zoom z=7)',
    };

    return NextResponse.json(body, {
      headers: {
        'Cache-Control': 'public, max-age=120, stale-while-revalidate=180',
      },
    });
  } catch {
    const body: RadarMetaResponse = {
      host: 'https://tilecache.rainviewer.com',
      past: [],
      source: 'RainViewer',
      maxZoom: RAINVIEWER_MAX_ZOOM,
      status: 'UNAVAILABLE',
      updatedAt: Date.now(),
      fallbackCloudUrl: NOAA_FALLBACK_CLOUD_URL,
      note: 'RainViewer geçici olarak erişilemiyor — sahte yağış üretilmez.',
    };
    return NextResponse.json(body, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
