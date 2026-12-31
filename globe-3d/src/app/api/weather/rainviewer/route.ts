import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';

export const dynamic = 'force-dynamic';

interface RainViewerRawResponse {
  host?: string;
  radar?: {
    past?: Array<{ time: number; path: string }>;
    nowcast?: Array<{ time: number; path: string }>;
  };
}

interface RainViewerPayload {
  host: string;
  past: Array<{ time: number; path: string }>;
  nowcast: Array<{ time: number; path: string }>;
}

const CACHE_KEY = 'weather:rainviewer:v1';
const CACHE_TTL_MS = 10 * 60_000; // 10 minutes

export async function GET() {
  const cached = getCached<RainViewerPayload>(CACHE_KEY);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      updatedAt: cached.cachedAt,
      ...cached.data,
    });
  }

  try {
    const raw = await fetchJsonWithTimeout<RainViewerRawResponse>(
      'https://api.rainviewer.com/public/weather-maps.json',
      5000
    );

    const host = raw.host || 'https://tilecache.rainviewer.com';
    const past = Array.isArray(raw.radar?.past)
      ? raw.radar!.past.filter((f) => typeof f.time === 'number' && typeof f.path === 'string')
      : [];
    const nowcast = Array.isArray(raw.radar?.nowcast)
      ? raw.radar!.nowcast.filter((f) => typeof f.time === 'number' && typeof f.path === 'string')
      : [];

    if (past.length === 0) {
      throw new Error('RainViewer returned empty radar frames');
    }

    const payload: RainViewerPayload = { host, past, nowcast };
    setCached(CACHE_KEY, payload, CACHE_TTL_MS);

    return NextResponse.json({
      source: 'live',
      updatedAt: Date.now(),
      ...payload,
    });
  } catch {
    return NextResponse.json({
      source: 'fallback',
      updatedAt: Date.now(),
      host: 'https://tilecache.rainviewer.com',
      past: [],
      nowcast: [],
    });
  }
}
