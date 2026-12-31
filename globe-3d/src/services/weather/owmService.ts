export type OwmLayerName =
  | 'clouds_new'
  | 'precipitation_new'
  | 'temp_new'
  | 'wind_new'
  | 'pressure_new';

export interface OwmStatusResponse {
  owmAvailable: boolean;
  owmLayers: OwmLayerName[];
}

export async function fetchOwmStatus(): Promise<OwmStatusResponse> {
  try {
    const res = await fetch('/api/weather/tiles?status=1', { cache: 'no-store' });
    if (!res.ok) return { owmAvailable: false, owmLayers: [] };
    return (await res.json()) as OwmStatusResponse;
  } catch {
    return { owmAvailable: false, owmLayers: [] };
  }
}

/**
 * Returns a tile URL for OpenWeatherMap Weather Maps 1.0.
 * Uses direct NEXT_PUBLIC_OWM_API_KEY if present, otherwise routes through `/api/weather/tiles`.
 */
export function buildOwmTileUrl(
  layer: OwmLayerName,
  z: number,
  x: number,
  y: number
): string {
  const pubKey = process.env.NEXT_PUBLIC_OWM_API_KEY;
  if (pubKey) {
    return `https://tile.openweathermap.org/map/${layer}/${z}/${x}/${y}.png?appid=${encodeURIComponent(pubKey)}`;
  }
  return `/api/weather/tiles?provider=owm&layer=${encodeURIComponent(layer)}&z=${z}&x=${x}&y=${y}`;
}
