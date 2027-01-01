import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';
import type { LayerSourceMode, SatelliteOrbitItem } from '@/services/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface CelesTrakGp {
  OBJECT_NAME?: string;
  NORAD_CAT_ID?: number;
  EPOCH?: string;
  MEAN_MOTION?: number;
  ECCENTRICITY?: number;
  INCLINATION?: number;
  RA_OF_ASC_NODE?: number;
  ARG_OF_PERICENTER?: number;
  MEAN_ANOMALY?: number;
}

interface IssPos {
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  footprint: number;
}

const TRACKED_META: Record<
  number,
  { id: string; labelTr: string; category: SatelliteOrbitItem['category']; swathKm: number; color: string }
> = {
  25544: { id: 'sat-iss', labelTr: 'ISS (Zarya)', category: 'ISS', swathKm: 4500, color: '#22d3ee' },
  48274: { id: 'sat-css', labelTr: 'Tiangong (CSS)', category: 'ISS', swathKm: 4100, color: '#38bdf8' },
  20580: { id: 'sat-hst', labelTr: 'Hubble Uzay Teleskobu', category: 'Teleskop', swathKm: 1200, color: '#a855f7' },
  40697: { id: 'sat-s2a', labelTr: 'Sentinel-2A (ESA)', category: 'Gözlem', swathKm: 290, color: '#10b981' },
  49260: { id: 'sat-l9', labelTr: 'Landsat-9 (NASA/USGS)', category: 'Gözlem', swathKm: 185, color: '#f59e0b' },
};

const MU_EARTH_KM3_S2 = 398600.4418;
const R_EARTH_KM = 6371.0;

/**
 * Propagates a real CelesTrak GP element set to geodetic (lat, lng, altKm, speedKmh)
 * at time `tMs` using Keplerian motion + GMST Earth rotation.
 */
function propagateGpAt(
  gp: CelesTrakGp,
  tMs: number
): { lat: number; lng: number; altitudeKm: number; velocityKmh: number } | null {
  const nRevPerDay = Number(gp.MEAN_MOTION);
  const incDeg = Number(gp.INCLINATION);
  const raanDeg = Number(gp.RA_OF_ASC_NODE);
  const argpDeg = Number(gp.ARG_OF_PERICENTER);
  const maDeg = Number(gp.MEAN_ANOMALY);
  const epochMs = gp.EPOCH ? Date.parse(`${gp.EPOCH}Z`) : NaN;

  if (
    !Number.isFinite(nRevPerDay) ||
    nRevPerDay <= 0 ||
    !Number.isFinite(incDeg) ||
    !Number.isFinite(raanDeg) ||
    !Number.isFinite(argpDeg) ||
    !Number.isFinite(maDeg) ||
    !Number.isFinite(epochMs)
  ) {
    return null;
  }

  const nRadPerSec = (nRevPerDay * 2 * Math.PI) / 86400;
  const aKm = Math.cbrt(MU_EARTH_KM3_S2 / (nRadPerSec * nRadPerSec));
  const altitudeKm = Math.max(160, aKm - R_EARTH_KM);
  const velocityKmh = Math.sqrt(MU_EARTH_KM3_S2 / aKm) * 3600;

  const dtSec = (tMs - epochMs) / 1000;
  const uRad = ((argpDeg + maDeg) * Math.PI) / 180 + nRadPerSec * dtSec;
  const incRad = (incDeg * Math.PI) / 180;
  const raanRad = (raanDeg * Math.PI) / 180;

  // ECI unit position vector
  const cosU = Math.cos(uRad);
  const sinU = Math.sin(uRad);
  const cosO = Math.cos(raanRad);
  const sinO = Math.sin(raanRad);
  const cosI = Math.cos(incRad);
  const sinI = Math.sin(incRad);

  const xEci = cosO * cosU - sinO * sinU * cosI;
  const yEci = sinO * cosU + cosO * sinU * cosI;
  const zEci = sinU * sinI;

  // Greenwich Mean Sidereal Time (rad)
  const jd = tMs / 86_400_000 + 2440587.5;
  const gmstDeg = (280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360;
  const gmstRad = (gmstDeg * Math.PI) / 180;

  const lat = (Math.asin(Math.max(-1, Math.min(1, zEci))) * 180) / Math.PI;
  const lonEci = Math.atan2(yEci, xEci);
  const rawLng = ((lonEci - gmstRad) * 180) / Math.PI;
  const lng = ((((rawLng % 360) + 540) % 360) - 180);

  return { lat, lng, altitudeKm, velocityKmh };
}

const GP_CACHE_KEY = 'space:celestrak-gp:v2';
const GP_TTL_MS = 60 * 60_000;
const ISS_POS_KEY = 'space:iss-pos:v2';
const ISS_POS_TTL_MS = 60_000;

async function fetchCelesTrakGp(): Promise<CelesTrakGp[]> {
  const [stations, hst] = await Promise.all([
    fetchJsonWithTimeout<CelesTrakGp[]>(
      'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json',
      6000
    ).catch(() => []),
    fetchJsonWithTimeout<CelesTrakGp[]>(
      'https://celestrak.org/NORAD/elements/gp.php?CATNR=20580&FORMAT=json',
      5000
    ).catch(() => []),
  ]);

  const byId = new Map<number, CelesTrakGp>();
  for (const row of [...(Array.isArray(stations) ? stations : []), ...(Array.isArray(hst) ? hst : [])]) {
    if (typeof row.NORAD_CAT_ID === 'number') {
      byId.set(row.NORAD_CAT_ID, row);
    }
  }
  return Array.from(byId.values());
}

async function fetchIssPos(): Promise<IssPos | null> {
  try {
    return await fetchJsonWithTimeout<IssPos>(
      'https://api.wheretheiss.at/v1/satellites/25544',
      4000
    );
  } catch {
    return null;
  }
}

export async function GET() {
  const [gpRes, issRes] = await Promise.all([
    swrFetch<CelesTrakGp[]>(GP_CACHE_KEY, GP_TTL_MS, fetchCelesTrakGp, 6 * 60 * 60_000),
    swrFetch<IssPos | null>(ISS_POS_KEY, ISS_POS_TTL_MS, fetchIssPos, 10 * 60_000),
  ]);

  const nowMs = Date.now();
  const items: SatelliteOrbitItem[] = [];

  // Keep curated priority NORADs first, then top live stations from CelesTrak GP
  const selectedGps = gpRes.data
    .filter((g) => typeof g.NORAD_CAT_ID === 'number')
    .sort((a, b) => {
      const aPri = TRACKED_META[a.NORAD_CAT_ID!] ? 0 : 1;
      const bPri = TRACKED_META[b.NORAD_CAT_ID!] ? 0 : 1;
      return aPri - bPri;
    })
    .slice(0, 8);

  for (const gp of selectedGps) {
    const noradId = gp.NORAD_CAT_ID!;
    const meta = TRACKED_META[noradId];
    const prop = propagateGpAt(gp, nowMs);
    if (!prop) continue;

    let { lat, lng, altitudeKm, velocityKmh } = prop;
    let swathKm = meta?.swathKm ?? 2200;

    if (noradId === 25544 && issRes.data) {
      lat = Number(issRes.data.latitude);
      lng = Number(issRes.data.longitude);
      altitudeKm = Number(issRes.data.altitude);
      velocityKmh = Number(issRes.data.velocity);
      swathKm = Number(issRes.data.footprint);
    }

    const visualAlt = Math.min(0.19, 0.075 + (altitudeKm - 380) / 3800);
    const orbitPath: Array<{ lat: number; lng: number; alt: number }> = [];
    for (let i = -24; i <= 20; i++) {
      const p = propagateGpAt(gp, nowMs + i * 95_000);
      if (p) orbitPath.push({ lat: p.lat, lng: p.lng, alt: visualAlt });
    }

    items.push({
      id: meta?.id ?? `sat-${noradId}`,
      noradId,
      name: meta?.labelTr ?? gp.OBJECT_NAME ?? `NORAD ${noradId}`,
      category: meta?.category ?? 'ISS',
      lat: Number(lat.toFixed(3)),
      lng: Number(lng.toFixed(3)),
      altitudeKm: Number(altitudeKm.toFixed(1)),
      velocityKmh: Math.round(velocityKmh),
      swathKm: Math.round(swathKm),
      color: meta?.color ?? '#38bdf8',
      simulated: false,
      orbitPath,
    });
  }

  // If CelesTrak is temporarily unreachable but WhereTheISS succeeded, still show live ISS
  if (items.length === 0 && issRes.data) {
    const visualAlt = Math.min(0.19, 0.075 + (issRes.data.altitude - 380) / 3800);
    items.push({
      id: 'sat-iss',
      noradId: 25544,
      name: 'ISS (Zarya)',
      category: 'ISS',
      lat: Number(issRes.data.latitude),
      lng: Number(issRes.data.longitude),
      altitudeKm: Number(issRes.data.altitude),
      velocityKmh: Math.round(issRes.data.velocity),
      swathKm: Math.round(issRes.data.footprint),
      color: '#22d3ee',
      simulated: false,
      orbitPath: [{ lat: issRes.data.latitude, lng: issRes.data.longitude, alt: visualAlt }],
    });
  }

  const hasLive = items.length > 0;
  const fromCache = gpRes.fromCache && issRes.fromCache;
  const source: LayerSourceMode = hasLive ? (fromCache ? 'cache' : 'live') : 'fallback';
  const status = hasLive ? (fromCache ? 'CACHED' : 'LIVE') : 'UNAVAILABLE';

  return NextResponse.json(
    {
      source,
      status,
      sourceName: 'CelesTrak GP + WhereTheISS',
      updatedAt: Math.max(gpRes.cachedAt, issRes.cachedAt),
      items,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
