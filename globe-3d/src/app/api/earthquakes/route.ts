import { NextResponse } from 'next/server';
import { FALLBACK_EARTHQUAKES } from '@/lib/fallbackData';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { EarthquakeEvent } from '@/services/types';

export const dynamic = 'force-dynamic';

interface UsgsResponse {
  features?: Array<{
    id: string;
    properties: {
      title?: string;
      place?: string;
      mag?: number | null;
      time?: number;
      url?: string;
    };
    geometry: {
      coordinates: [number, number, number?];
    };
  }>;
}

const FEED_URLS = {
  all_day: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
  significant_month:
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson',
} as const;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawFeed = searchParams.get('feed');
  const feed: keyof typeof FEED_URLS =
    rawFeed === 'significant_month' ? 'significant_month' : 'all_day';

  const cacheKey = `usgs:${feed}`;
  const cached = getCached<EarthquakeEvent[]>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      updatedAt: cached.cachedAt,
      items: cached.data,
    });
  }

  try {
    const raw = await fetchJsonWithTimeout<UsgsResponse>(FEED_URLS[feed], 6000);
    const items: EarthquakeEvent[] = (raw.features ?? [])
      .filter(
        (f) =>
          f.geometry?.coordinates &&
          Number.isFinite(f.geometry.coordinates[0]) &&
          Number.isFinite(f.geometry.coordinates[1]) &&
          f.properties.mag != null
      )
      .slice(0, 250)
      .map((f) => ({
        id: f.id,
        title: f.properties.title ?? 'Deprem',
        place: f.properties.place ?? 'Bilinmeyen konum',
        mag: Number(f.properties.mag ?? 0),
        depthKm: Number(f.geometry.coordinates[2] ?? 0),
        lng: Number(f.geometry.coordinates[0]),
        lat: Number(f.geometry.coordinates[1]),
        time: Number(f.properties.time ?? Date.now()),
        url: f.properties.url ?? 'https://earthquake.usgs.gov/earthquakes/map/',
      }));

    setCached(cacheKey, items, 60_000);
    return NextResponse.json({
      source: 'live',
      updatedAt: Date.now(),
      items,
    });
  } catch {
    return NextResponse.json({
      source: 'fallback',
      updatedAt: Date.now(),
      items: FALLBACK_EARTHQUAKES,
    });
  }
}
