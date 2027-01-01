import {
  clampRadarTileCoords,
  RAINVIEWER_MAX_ZOOM,
  type RadarMetaStatus,
} from '@/lib/radarUtils';
import type { LayerSourceMode } from '@/services/types';
import type { RainViewerFrame } from '@/store/useWeatherStore';

export interface RainViewerMetadata {
  host: string;
  past: RainViewerFrame[];
  source: 'RainViewer';
  maxZoom: number;
  status: RadarMetaStatus;
  updatedAt: number;
  fallbackCloudUrl?: string;
  note?: string;
}

export function radarStatusToLayerSource(status: RadarMetaStatus): LayerSourceMode {
  if (status === 'LIVE') return 'live';
  if (status === 'CACHED') return 'cache';
  return 'fallback';
}

export async function fetchRainViewerMetadata(
  signal?: AbortSignal
): Promise<RainViewerMetadata> {
  const res = await fetch('/api/radar/meta', { cache: 'no-store', signal });
  if (!res.ok) throw new Error(`RainViewer Meta API hatası: ${res.status}`);
  return (await res.json()) as RainViewerMetadata;
}

/**
 * Builds our same-origin server-proxied RainViewer tile URL.
 * Routes through `/api/radar/tile` for SSRF safety, z<=7 clamping, caching, and CORS-free canvas stitching.
 */
export function buildRadarProxyTileUrl(
  framePath: string,
  z: number,
  x: number,
  y: number
): string {
  const clamped = clampRadarTileCoords(z, x, y, RAINVIEWER_MAX_ZOOM);
  const safeZ = clamped ? clamped.z : Math.max(0, Math.min(RAINVIEWER_MAX_ZOOM, Math.floor(z)));
  const safeX = clamped ? clamped.x : Math.max(0, Math.floor(x));
  const safeY = clamped ? clamped.y : Math.max(0, Math.floor(y));
  const params = new URLSearchParams({
    path: framePath,
    z: String(safeZ),
    x: String(safeX),
    y: String(safeY),
  });
  return `/api/radar/tile?${params.toString()}`;
}

/**
 * Backward-compatible alias that now routes through the server tile proxy.
 */
export function buildRainViewerTileUrl(
  _host: string,
  framePath: string,
  z: number,
  x: number,
  y: number
): string {
  return buildRadarProxyTileUrl(framePath, z, x, y);
}
