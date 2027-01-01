import type { EarthquakeEvent, EarthquakeFeed, LayerSourceMode } from './types';

const MAX_EARTHQUAKES = 250;

export interface EarthquakeResponse {
  source: LayerSourceMode;
  feed?: EarthquakeFeed;
  updatedAt: number;
  bbox?: number[] | null;
  items: EarthquakeEvent[];
}

export async function fetchEarthquakes(
  feed: EarthquakeFeed,
  signal?: AbortSignal
): Promise<EarthquakeResponse> {
  const res = await fetch(`/api/earthquakes?feed=${encodeURIComponent(feed)}`, {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`Deprem API hatası: ${res.status}`);
  }
  const data = (await res.json()) as EarthquakeResponse;
  return {
    ...data,
    bbox: data.bbox ?? null,
    items: (data.items ?? []).slice(0, MAX_EARTHQUAKES),
  };
}
