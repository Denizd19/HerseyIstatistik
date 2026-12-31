import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';
import type { SatelliteOrbitItem } from '@/services/types';

export const dynamic = 'force-dynamic';

interface SatSeed {
  id: string;
  noradId: number;
  name: string;
  category: SatelliteOrbitItem['category'];
  inclinationDeg: number;
  periodSec: number;
  altitudeKm: number;
  velocityKmh: number;
  swathKm: number;
  phaseOffset: number;
  lngOffset: number;
  color: string;
}

const SAT_SEEDS: SatSeed[] = [
  { id: 'sat-iss', noradId: 25544, name: 'ISS (Zarya)', category: 'ISS', inclinationDeg: 51.64, periodSec: 5561, altitudeKm: 419, velocityKmh: 27580, swathKm: 4500, phaseOffset: 0.2, lngOffset: 15, color: '#22d3ee' },
  { id: 'sat-hst', noradId: 20580, name: 'Hubble Uzay Teleskobu', category: 'Teleskop', inclinationDeg: 28.47, periodSec: 5724, altitudeKm: 535, velocityKmh: 27320, swathKm: 1200, phaseOffset: 1.4, lngOffset: -65, color: '#a855f7' },
  { id: 'sat-s2a', noradId: 40697, name: 'Sentinel-2A (ESA)', category: 'Gözlem', inclinationDeg: 98.56, periodSec: 6036, altitudeKm: 786, velocityKmh: 26850, swathKm: 290, color: '#10b981', phaseOffset: 2.5, lngOffset: 42 },
  { id: 'sat-l9', noradId: 49260, name: 'Landsat-9 (NASA/USGS)', category: 'Gözlem', inclinationDeg: 98.22, periodSec: 5940, altitudeKm: 705, velocityKmh: 27010, swathKm: 185, color: '#f59e0b', phaseOffset: 3.9, lngOffset: -12 },
  { id: 'sat-css', noradId: 48274, name: 'Tiangong İstasyonu', category: 'ISS', inclinationDeg: 41.47, periodSec: 5520, altitudeKm: 390, velocityKmh: 27660, swathKm: 4100, phaseOffset: 4.8, lngOffset: 108, color: '#38bdf8' },
  { id: 'sat-sl1', noradId: 44713, name: 'Starlink-3000 Grubu', category: 'Takımyıldız', inclinationDeg: 53.05, periodSec: 5736, altitudeKm: 550, velocityKmh: 27280, swathKm: 950, phaseOffset: 0.9, lngOffset: -125, color: '#e2e8f0' },
];

const ISS_POS_KEY = 'space:iss-pos:v1';
const ISS_POS_TTL_MS = 60_000;

interface IssPos {
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  footprint: number;
}

async function fetchIssPos(): Promise<IssPos | null> {
  try {
    return await fetchJsonWithTimeout<IssPos>(
      'https://api.wheretheiss.at/v1/satellites/25544',
      3500
    );
  } catch {
    return null;
  }
}

function computeOrbitTrack(
  inclinationDeg: number,
  currentLat: number,
  currentLng: number,
  periodSec: number,
  visualAlt: number
): Array<{ lat: number; lng: number; alt: number }> {
  const incRad = Math.min(82, inclinationDeg) * (Math.PI / 180);
  const sinRatio = Math.max(-1, Math.min(1, currentLat / Math.max(1, Math.min(82, inclinationDeg))));
  const basePhase = Math.asin(sinRatio);
  const lngSpeed = (360 / periodSec) * 1.15;
  const pts: Array<{ lat: number; lng: number; alt: number }> = [];

  for (let i = -24; i <= 20; i++) {
    const dtSec = i * 95;
    const phase = basePhase + (dtSec / periodSec) * Math.PI * 2;
    const lat = (Math.asin(Math.sin(incRad) * Math.sin(phase)) * 180) / Math.PI;
    const rawLng = currentLng + dtSec * lngSpeed;
    const lng = ((((rawLng % 360) + 540) % 360) - 180);
    pts.push({ lat, lng, alt: visualAlt });
  }
  return pts;
}

export async function GET() {
  // ISS telemetry is the only upstream call; SWR-cached for 60s. All other
  // satellite positions are computed in-memory per request (no network).
  const issRes = await swrFetch<IssPos | null>(ISS_POS_KEY, ISS_POS_TTL_MS, fetchIssPos, 10 * 60_000);
  const issLivePos = issRes.data;

  const nowSec = Date.now() / 1000;
  const items: SatelliteOrbitItem[] = SAT_SEEDS.map((seed) => {
    let lat: number;
    let lng: number;
    let altitudeKm = seed.altitudeKm;
    let velocityKmh = seed.velocityKmh;
    let swathKm = seed.swathKm;

    if (seed.noradId === 25544 && issLivePos) {
      lat = Number(issLivePos.latitude);
      lng = Number(issLivePos.longitude);
      altitudeKm = Number(issLivePos.altitude);
      velocityKmh = Number(issLivePos.velocity);
      swathKm = Number(issLivePos.footprint);
    } else {
      const clampedInc = Math.min(82, seed.inclinationDeg);
      const phase = ((nowSec / seed.periodSec) * Math.PI * 2) + seed.phaseOffset;
      lat = clampedInc * Math.sin(phase);
      lng = ((((nowSec * 0.055 + seed.lngOffset) % 360) + 540) % 360) - 180;
    }

    const visualAlt = Math.min(0.19, 0.075 + (altitudeKm - 380) / 3800);
    return {
      id: seed.id,
      noradId: seed.noradId,
      name: seed.name,
      category: seed.category,
      lat,
      lng,
      altitudeKm,
      velocityKmh,
      swathKm,
      color: seed.color,
      simulated: seed.noradId !== 25544,
      orbitPath: computeOrbitTrack(seed.inclinationDeg, lat, lng, seed.periodSec, visualAlt),
    };
  });

  return NextResponse.json(
    {
      source: issLivePos ? (issRes.fromCache ? 'cache' : 'live') : 'fallback',
      updatedAt: issRes.cachedAt || Date.now(),
      items,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
