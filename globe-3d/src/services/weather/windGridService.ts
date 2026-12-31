import type { LayerSourceMode } from '@/services/types';
import type { GlobalWeatherGridPayload } from '@/app/api/weather/grid/route';

export interface WeatherGridResponse extends GlobalWeatherGridPayload {
  source: LayerSourceMode;
  updatedAt: number;
}

export async function fetchWeatherGrid(): Promise<WeatherGridResponse> {
  const res = await fetch('/api/weather/grid', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Atmosfer ızgara API hatası: ${res.status}`);
  return (await res.json()) as WeatherGridResponse;
}

/**
 * Bilinearly samples a scalar field stored in row-major order [rows x cols].
 */
export function sampleGridField(
  grid: GlobalWeatherGridPayload,
  values: number[],
  lat: number,
  lng: number
): number {
  const clampedLat = Math.max(grid.latMin, Math.min(grid.latMax, lat));
  const wrappedLng = ((((lng + 180) % 360) + 360) % 360) - 180;
  const clampedLng = Math.max(grid.lngMin, Math.min(grid.lngMax, wrappedLng));

  const fy =
    ((clampedLat - grid.latMin) / (grid.latMax - grid.latMin)) * (grid.rows - 1);
  const fx =
    ((clampedLng - grid.lngMin) / (grid.lngMax - grid.lngMin)) * (grid.cols - 1);

  const r0 = Math.floor(fy);
  const c0 = Math.floor(fx);
  const r1 = Math.min(grid.rows - 1, r0 + 1);
  const c1 = Math.min(grid.cols - 1, c0 + 1);
  const ty = fy - r0;
  const tx = fx - c0;

  const v00 = values[r0 * grid.cols + c0] ?? 0;
  const v10 = values[r0 * grid.cols + c1] ?? 0;
  const v01 = values[r1 * grid.cols + c0] ?? 0;
  const v11 = values[r1 * grid.cols + c1] ?? 0;

  const top = v00 * (1 - tx) + v10 * tx;
  const bot = v01 * (1 - tx) + v11 * tx;
  return top * (1 - ty) + bot * ty;
}

/**
 * Synthesizes a realistic global wind vector (u, v in m/s) when grid data hasn't loaded yet.
 */
export function sampleFallbackWind(lat: number, lng: number): { u: number; v: number } {
  const absLat = Math.abs(lat);
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;

  let u = 0;
  if (absLat < 28) {
    u = -8.5 * Math.cos((absLat / 28) * (Math.PI / 2)) - 2.0;
  } else if (absLat < 62) {
    u = 13.5 * Math.sin(((absLat - 28) / 34) * Math.PI) + 3.0;
  } else {
    u = -5.5;
  }
  u += Math.sin(lngRad * 2 + latRad * 2) * 3.2;

  const v =
    Math.cos(lngRad * 3 - latRad) * 4.2 +
    (lat > 0 ? -1.4 : 1.4) * Math.sin(latRad * 2);

  return { u, v };
}
