import { classifyFlightCallsign } from '@/lib/flightClassifier';
import type { FlightCategory, FlightTrack } from '@/services/types';

const EARTH_RADIUS_NM = 3440.065;
const DEG2RAD = Math.PI / 180;

export function haversineDistanceNm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLng = (lng2 - lng1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_NM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export interface NearbyFlightItem {
  flight: FlightTrack;
  distanceNm: number;
  category: FlightCategory;
}

export function findNearbyFlights(
  flights: FlightTrack[],
  centerLat: number,
  centerLng: number,
  radiusNm: number,
  categoryFilter: FlightCategory | 'all' = 'all'
): NearbyFlightItem[] {
  const out: NearbyFlightItem[] = [];
  for (const f of flights) {
    const category = f.category ?? classifyFlightCallsign(f.callsign);
    if (categoryFilter !== 'all' && category !== categoryFilter) continue;
    const distanceNm = haversineDistanceNm(centerLat, centerLng, f.lat, f.lng);
    if (distanceNm <= radiusNm) {
      out.push({ flight: f, distanceNm, category });
    }
  }
  out.sort((a, b) => a.distanceNm - b.distanceNm);
  return out;
}
