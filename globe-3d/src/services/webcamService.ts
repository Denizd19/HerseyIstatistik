import { CURATED_CITY_CAMERAS } from '@/lib/cameraCatalog';
import type { LayerSourceMode, LiveWebcamItem } from './types';

export const PUBLIC_WEBCAMS: LiveWebcamItem[] = CURATED_CITY_CAMERAS;

export interface CamerasApiResponse {
  source: LayerSourceMode;
  updatedAt: number;
  countryCounts?: Record<string, number>;
  items: LiveWebcamItem[];
}

export async function fetchCameras(): Promise<CamerasApiResponse> {
  try {
    const res = await fetch('/api/cameras', { cache: 'no-store' });
    if (!res.ok) throw new Error(`Kamera API hatası: ${res.status}`);
    return (await res.json()) as CamerasApiResponse;
  } catch {
    return {
      source: 'fallback',
      updatedAt: Date.now(),
      items: CURATED_CITY_CAMERAS,
    };
  }
}
