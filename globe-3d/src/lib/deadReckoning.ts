import type {
  FlightTrack,
  MaritimeVessel,
  SatelliteOrbitItem,
} from '@/services/types';

const EARTH_RADIUS_M = 6_371_000;
const KNOT_TO_MPS = 0.514444;

/** Max seconds of dead-reckoning applied to flights/vessels between server updates. */
export const MAX_GROUND_EXTRAPOLATION_SEC = 30;
/** Satellites follow their precomputed orbitPath, so longer extrapolation stays accurate. */
export const MAX_SATELLITE_EXTRAPOLATION_SEC = 360;

/**
 * Advances a lat/lng position along a great-circle heading.
 * headingDeg follows aviation convention: 0° = north, 90° = east, clockwise.
 */
export function advanceGreatCircle(
  lat: number,
  lng: number,
  headingDeg: number,
  speedMps: number,
  dtSec: number
): { lat: number; lng: number } {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || dtSec <= 0 || speedMps <= 0) {
    return { lat, lng };
  }
  const phi1 = (lat * Math.PI) / 180;
  const lambda1 = (lng * Math.PI) / 180;
  const theta = ((headingDeg % 360) * Math.PI) / 180;
  const delta = (speedMps * dtSec) / EARTH_RADIUS_M;

  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const y = Math.sin(theta) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2);
  const lambda2 = lambda1 + Math.atan2(y, x);

  let lngDeg = ((lambda2 * 180) / Math.PI + 540) % 360 - 180;
  if (lngDeg <= -180) lngDeg += 360;
  return { lat: (phi2 * 180) / Math.PI, lng: lngDeg };
}

export function clampExtrapolationDt(dtSec: number, maxSec: number): number {
  if (!Number.isFinite(dtSec) || dtSec <= 0) return 0;
  return Math.min(dtSec, maxSec);
}

export function extrapolateFlightTrack(
  flight: FlightTrack,
  dtSec: number
): FlightTrack {
  const dt = clampExtrapolationDt(dtSec, MAX_GROUND_EXTRAPOLATION_SEC);
  if (dt <= 0) return flight;
  const next = advanceGreatCircle(
    flight.lat,
    flight.lng,
    flight.headingDeg,
    flight.velocityMs,
    dt
  );
  if (next.lat === flight.lat && next.lng === flight.lng) return flight;
  return { ...flight, lat: next.lat, lng: next.lng };
}

export function extrapolateVessel(
  vessel: MaritimeVessel,
  dtSec: number
): MaritimeVessel {
  const dt = clampExtrapolationDt(dtSec, MAX_GROUND_EXTRAPOLATION_SEC);
  if (dt <= 0) return vessel;
  const next = advanceGreatCircle(
    vessel.lat,
    vessel.lng,
    vessel.headingDeg,
    vessel.speedKnots * KNOT_TO_MPS,
    dt
  );
  if (next.lat === vessel.lat && next.lng === vessel.lng) return vessel;
  return { ...vessel, lat: next.lat, lng: next.lng };
}

const SAT_PATH_STEP_SEC = 95;
const SAT_PATH_CENTER_INDEX = 24;

function lerpLng(a: number, b: number, t: number): number {
  let delta = b - a;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  const v = a + delta * t;
  return ((((v % 360) + 540) % 360) - 180);
}

/**
 * Dead-reckons a satellite along its precomputed orbitPath.
 * orbitPath is generated server-side with 95s spacing where index 24 ≈ "now",
 * so fractional indexing gives smooth sub-sample interpolation for free.
 */
export function extrapolateSatellite(
  sat: SatelliteOrbitItem,
  dtSec: number
): SatelliteOrbitItem {
  const dt = clampExtrapolationDt(dtSec, MAX_SATELLITE_EXTRAPOLATION_SEC);
  const path = sat.orbitPath;
  if (dt <= 0 || !path || path.length < 2) return sat;

  const idx = SAT_PATH_CENTER_INDEX + dt / SAT_PATH_STEP_SEC;
  const clamped = Math.max(0, Math.min(path.length - 1, idx));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(i0 + 1, path.length - 1);
  const t = clamped - i0;
  const a = path[i0]!;
  const b = path[i1]!;
  const lat = a.lat + (b.lat - a.lat) * t;
  const lng = lerpLng(a.lng, b.lng, t);

  if (Math.abs(lat - sat.lat) < 1e-6 && Math.abs(lng - sat.lng) < 1e-6) return sat;
  return { ...sat, lat, lng };
}
