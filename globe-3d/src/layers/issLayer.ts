import type { IssTrackPoint } from '@/services/issService';
import type { IssTelemetry } from '@/services/types';

export interface IssOrbitPath {
  id: string;
  points: IssTrackPoint[];
  color: [string, string];
}

/**
 * Splits track points at the antimeridian (±180° longitude) so orbit lines
 * never cut horizontally across the entire globe.
 */
export function buildIssOrbitPaths(
  track: IssTrackPoint[],
  enabled: boolean
): IssOrbitPath[] {
  if (!enabled || track.length < 2) return [];

  const segments: IssOrbitPath[] = [];
  let current: IssTrackPoint[] = [track[0]!];

  for (let i = 1; i < track.length; i++) {
    const prev = track[i - 1]!;
    const curr = track[i]!;
    if (Math.abs(curr.lng - prev.lng) > 170) {
      if (current.length >= 2) {
        segments.push({
          id: `iss-seg-${segments.length}`,
          points: current,
          color: ['rgba(56, 189, 248, 0.25)', '#38bdf8'],
        });
      }
      current = [curr];
    } else {
      current.push(curr);
    }
  }

  if (current.length >= 2) {
    segments.push({
      id: `iss-seg-${segments.length}`,
      points: current,
      color: ['rgba(56, 189, 248, 0.25)', '#22d3ee'],
    });
  }

  return segments;
}

export function buildIssMarker(
  iss: IssTelemetry | null,
  enabled: boolean
): IssTelemetry | null {
  if (!enabled || !iss) return null;
  return iss;
}
