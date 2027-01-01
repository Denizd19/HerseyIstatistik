import type { AirQualityPoint, LayerSourceMode } from './types';

export interface AirQualityResponse {
  source: LayerSourceMode;
  updatedAt: number;
  items: AirQualityPoint[];
}

export async function fetchAirQualityData(signal?: AbortSignal): Promise<AirQualityResponse> {
  const res = await fetch('/api/air-quality', { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error(`Hava Kalitesi API hatası: ${res.status}`);
  }
  return (await res.json()) as AirQualityResponse;
}
