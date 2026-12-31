import type { SatelliteOrbitItem } from '@/services/types';

export interface SatelliteOrbitPathDatum {
  id: string;
  points: Array<{ lat: number; lng: number; alt: number }>;
  color: [string, string];
  stroke: number;
}

export interface SatelliteSwathRing {
  id: string;
  lat: number;
  lng: number;
  maxR: number;
  propagationSpeed: number;
  repeatPeriod: number;
  color: string;
}

/**
 * Splits every satellite ground-track at the ±180° antimeridian to prevent
 * straight horizontal artifacts across the globe.
 */
export function buildSatellitePaths(
  satellites: SatelliteOrbitItem[],
  enabled: boolean
): SatelliteOrbitPathDatum[] {
  if (!enabled) return [];
  const out: SatelliteOrbitPathDatum[] = [];

  for (const sat of satellites) {
    if (sat.orbitPath.length < 2) continue;
    let seg: Array<{ lat: number; lng: number; alt: number }> = [sat.orbitPath[0]!];
    for (let i = 1; i < sat.orbitPath.length; i++) {
      const prev = sat.orbitPath[i - 1]!;
      const curr = sat.orbitPath[i]!;
      if (Math.abs(curr.lng - prev.lng) > 170) {
        if (seg.length >= 2) {
          out.push({
            id: `${sat.id}-seg-${out.length}`,
            points: seg,
            color: [`${sat.color}33`, sat.color],
            stroke: sat.category === 'ISS' ? 1.8 : 1.0,
          });
        }
        seg = [curr];
      } else {
        seg.push(curr);
      }
    }
    if (seg.length >= 2) {
      out.push({
        id: `${sat.id}-seg-${out.length}`,
        points: seg,
        color: [`${sat.color}33`, sat.color],
        stroke: sat.category === 'ISS' ? 1.8 : 1.0,
      });
    }
  }

  return out;
}

export function buildSatelliteSwaths(
  satellites: SatelliteOrbitItem[],
  enabled: boolean
): SatelliteSwathRing[] {
  if (!enabled) return [];
  return satellites
    .filter((s) => s.category === 'ISS' || s.category === 'Gözlem')
    .map((s) => ({
      id: `swath-${s.id}`,
      lat: s.lat,
      lng: s.lng,
      maxR: Math.max(2.2, Math.min(10, s.swathKm / 420)),
      propagationSpeed: 1.1,
      repeatPeriod: 2200,
      color: s.color,
    }));
}
