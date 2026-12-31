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
 * Returns a server-proxied tile URL for OpenWeatherMap Weather Maps 1.0.
 * Never embeds API keys in client code; OWM_API_KEY is read exclusively on the server.
 */
export function buildOwmTileUrl(
  layer: OwmLayerName,
  z: number,
  x: number,
  y: number
): string {
  return `/api/weather/tiles?provider=owm&layer=${encodeURIComponent(layer)}&z=${z}&x=${x}&y=${y}`;
}
