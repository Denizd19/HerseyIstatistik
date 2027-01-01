import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { EarthquakeEvent, EarthquakeFeed } from '@/services/types';

export const dynamic = 'force-dynamic';

const VALID_FEEDS = new Set<EarthquakeFeed>([
  'significant_hour', 'significant_day', 'significant_week', 'significant_month',
  '4.5_hour', '4.5_day', '4.5_week', '4.5_month',
  '2.5_hour', '2.5_day', '2.5_week', '2.5_month',
  '1.0_hour', '1.0_day', '1.0_week', '1.0_month',
  'all_hour', 'all_day', 'all_week', 'all_month',
]);

interface UsgsFeatureProperties {
  title?: string;
  place?: string;
  mag?: number | null;
  magType?: string | null;
  time?: number;
  updated?: number | null;
  tz?: number | null;
  felt?: number | null;
  cdi?: number | null;
  mmi?: number | null;
  alert?: 'green' | 'yellow' | 'orange' | 'red' | null;
  status?: string | null;
  tsunami?: number | null;
  sig?: number | null;
  net?: string | null;
  nst?: number | null;
  dmin?: number | null;
  rms?: number | null;
  gap?: number | null;
  url?: string;
}

interface UsgsResponse {
  bbox?: number[];
  features?: Array<{
    id: string;
    properties: UsgsFeatureProperties;
    geometry: {
      coordinates: [number, number, number?];
    };
  }>;
}

interface CachedUsgsPayload {
  bbox: number[] | null;
  items: EarthquakeEvent[];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawFeed = (searchParams.get('feed') || 'all_day') as EarthquakeFeed;
  const feed: EarthquakeFeed = VALID_FEEDS.has(rawFeed) ? rawFeed : 'all_day';

  const cacheKey = `usgs:v2:${feed}`;
  const cached = getCached<CachedUsgsPayload>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      feed,
      updatedAt: cached.cachedAt,
      bbox: cached.data.bbox,
      items: cached.data.items,
    });
  }

  const url = `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`;

  try {
    const raw = await fetchJsonWithTimeout<UsgsResponse>(url, 6500);
    const items: EarthquakeEvent[] = (raw.features ?? [])
      .filter(
        (f) =>
          f.geometry?.coordinates &&
          Number.isFinite(f.geometry.coordinates[0]) &&
          Number.isFinite(f.geometry.coordinates[1]) &&
          f.properties.mag != null
      )
      .slice(0, 250)
      .map((f) => {
        const p = f.properties;
        return {
          id: f.id,
          title: p.title ?? 'Deprem',
          place: p.place ?? 'Bilinmeyen konum',
          mag: Number(p.mag ?? 0),
          magType: p.magType ?? null,
          depthKm: Number(f.geometry.coordinates[2] ?? 0),
          lng: Number(f.geometry.coordinates[0]),
          lat: Number(f.geometry.coordinates[1]),
          time: Number(p.time ?? Date.now()),
          updated: typeof p.updated === 'number' ? p.updated : null,
          tz: typeof p.tz === 'number' ? p.tz : null,
          felt: typeof p.felt === 'number' ? p.felt : null,
          cdi: typeof p.cdi === 'number' ? p.cdi : null,
          mmi: typeof p.mmi === 'number' ? p.mmi : null,
          alert: p.alert ?? null,
          status: p.status ?? null,
          tsunami: p.tsunami === 1,
          sig: typeof p.sig === 'number' ? p.sig : null,
          net: p.net ?? null,
          nst: typeof p.nst === 'number' ? p.nst : null,
          dmin: typeof p.dmin === 'number' ? p.dmin : null,
          rms: typeof p.rms === 'number' ? p.rms : null,
          gap: typeof p.gap === 'number' ? p.gap : null,
          url: p.url ?? 'https://earthquake.usgs.gov/earthquakes/map/',
        };
      });

    const bbox =
      Array.isArray(raw.bbox) && raw.bbox.length >= 4 && raw.bbox.every(Number.isFinite)
        ? raw.bbox
        : null;

    setCached(cacheKey, { bbox, items }, 60_000);
    return NextResponse.json({
      source: 'live',
      feed,
      updatedAt: Date.now(),
      bbox,
      items,
    });
  } catch {
    return NextResponse.json({
      source: 'fallback',
      status: 'UNAVAILABLE',
      sourceName: 'USGS Earthquake Hazards Program',
      feed,
      updatedAt: Date.now(),
      bbox: null,
      items: [],
    });
  }
}
