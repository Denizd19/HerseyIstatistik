import type { LayerSourceMode } from '@/services/types';
import type { RainViewerFrame } from '@/store/useWeatherStore';

export interface RainViewerMetadata {
  source: LayerSourceMode;
  updatedAt: number;
  host: string;
  past: RainViewerFrame[];
  nowcast: RainViewerFrame[];
}

export async function fetchRainViewerMetadata(): Promise<RainViewerMetadata> {
  const res = await fetch('/api/weather/rainviewer', { cache: 'no-store' });
  if (!res.ok) throw new Error(`RainViewer API hatası: ${res.status}`);
  return (await res.json()) as RainViewerMetadata;
}

/**
 * Builds a RainViewer tile URL for a given frame & slippy tile coordinate.
 * Enforces RainViewer's free tier zoom limit (z <= 7) with smoothing & snow (1_1).
 */
export function buildRainViewerTileUrl(
  host: string,
  framePath: string,
  z: number,
  x: number,
  y: number
): string {
  const safeZ = Math.max(0, Math.min(7, Math.floor(z)));
  return `${host}${framePath}/256/${safeZ}/${x}/${y}/2/1_1.png`;
}
