import type { EarthquakeEvent } from '@/services/types';

export interface EarthquakeRingDatum {
  id: string;
  lat: number;
  lng: number;
  maxR: number;
  propagationSpeed: number;
  repeatPeriod: number;
  color: string;
  event: EarthquakeEvent;
}

export function getMagnitudeColor(mag: number): string {
  if (mag >= 6.0) return '#f43f5e';
  if (mag >= 4.5) return '#f59e0b';
  if (mag >= 3.0) return '#06b6d4';
  return '#10b981';
}

export function buildEarthquakeRings(
  items: EarthquakeEvent[],
  enabled: boolean,
  minMagnitude: number,
  density = 0.8
): EarthquakeRingDatum[] {
  if (!enabled) return [];
  const cap = Math.max(15, Math.round(130 * density));
  return items
    .filter((eq) => eq.mag >= minMagnitude)
    .slice(0, cap)
    .map((eq) => ({
      id: eq.id,
      lat: eq.lat,
      lng: eq.lng,
      maxR: Math.max(1.4, eq.mag * 1.45),
      propagationSpeed: Math.max(1.0, eq.mag * 0.55),
      repeatPeriod: Math.max(650, 2100 - eq.mag * 210),
      color: getMagnitudeColor(eq.mag),
      event: eq,
    }));
}
