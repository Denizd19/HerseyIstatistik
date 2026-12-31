import type { IssTelemetry } from './types';

export interface IssTrackPoint {
  lat: number;
  lng: number;
  alt: number;
}

export const MAX_ISS_TRACK_POINTS = 60;

export async function fetchIssPosition(): Promise<IssTelemetry> {
  const res = await fetch('/api/iss', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`ISS API hatası: ${res.status}`);
  }
  return (await res.json()) as IssTelemetry;
}

/**
 * Generates a short forward/backward orbital preview arc around the current ISS
 * position (51.6° inclination) so the orbit path is visible immediately on load.
 */
export function buildInitialIssOrbit(current: IssTelemetry): IssTrackPoint[] {
  const pts: IssTrackPoint[] = [];
  const dLatPerStep = 1.6;
  const dLngPerStep = 2.4;
  for (let i = -24; i <= 16; i++) {
    const t = Math.asin(Math.max(-1, Math.min(1, current.lat / 51.6))) + i * (dLatPerStep * Math.PI) / 180;
    const lat = 51.6 * Math.sin(t);
    const lng = ((((current.lng + i * dLngPerStep) + 540) % 360) - 180);
    pts.push({ lat, lng, alt: 0.085 });
  }
  return pts;
}
