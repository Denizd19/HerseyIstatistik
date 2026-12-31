import type { LiveWebcamItem } from '@/services/types';

export const WEBCAM_LOD_ALTITUDE_THRESHOLD = 0.8;

export function isHighDetailZoom(altitude: number): boolean {
  return altitude < WEBCAM_LOD_ALTITUDE_THRESHOLD;
}

/**
 * LOD (Level of Detail) filter:
 * Webcam icons appear only when camera altitude drops below 0.8
 * and hide automatically when zooming back out to keep the globe uncluttered.
 */
export function buildWebcamMarkers(
  cams: LiveWebcamItem[],
  enabled: boolean,
  altitude: number
): LiveWebcamItem[] {
  if (!enabled || altitude >= WEBCAM_LOD_ALTITUDE_THRESHOLD) {
    return [];
  }
  return cams;
}
