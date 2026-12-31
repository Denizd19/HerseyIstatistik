import type { LayerSourceMode, SatelliteOrbitItem } from './types';

export interface SatellitesResponse {
  source: LayerSourceMode;
  items: SatelliteOrbitItem[];
}

let inFlightSatPromise: Promise<SatellitesResponse> | null = null;
let lastSatResponse: { data: SatellitesResponse; at: number } | null = null;
const CLIENT_DEDUPE_TTL_MS = 6000;

/**
 * Deduplicates concurrent and rapid-fire requests to `/api/satellites` so
 * strict/effect re-runs never fire duplicate requests within seconds.
 */
export async function fetchSatellites(): Promise<SatellitesResponse> {
  if (lastSatResponse && Date.now() - lastSatResponse.at < CLIENT_DEDUPE_TTL_MS) {
    return lastSatResponse.data;
  }
  if (inFlightSatPromise) {
    return inFlightSatPromise;
  }

  inFlightSatPromise = (async () => {
    try {
      const res = await fetch('/api/satellites', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Uydu API hatası: ${res.status}`);
      const data = (await res.json()) as SatellitesResponse;
      lastSatResponse = { data, at: Date.now() };
      return data;
    } finally {
      inFlightSatPromise = null;
    }
  })();

  return inFlightSatPromise;
}
