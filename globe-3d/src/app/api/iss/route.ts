import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { IssTelemetry } from '@/services/types';

export const dynamic = 'force-dynamic';

interface WhereTheIssResponse {
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  visibility: string;
  footprint: number;
  timestamp: number;
}

function computeOrbitalFallback(nowMs = Date.now()): IssTelemetry {
  const periodSec = 5561;
  const t = (nowMs / 1000) % periodSec;
  const phase = (t / periodSec) * Math.PI * 2;
  const lat = 51.6 * Math.sin(phase);
  const lng = ((((nowMs / 1000) * 0.065) % 360) + 540) % 360 - 180;
  return {
    lat,
    lng,
    altitudeKm: 420.4,
    velocityKmh: 27_580,
    visibility: 'daylight',
    footprintKm: 4505,
    timestamp: Math.floor(nowMs / 1000),
    source: 'fallback',
  };
}

export async function GET() {
  const cacheKey = 'iss:25544';
  const cached = getCached<IssTelemetry>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached.data, source: 'cache' });
  }

  try {
    const raw = await fetchJsonWithTimeout<WhereTheIssResponse>(
      'https://api.wheretheiss.at/v1/satellites/25544',
      4000
    );
    const data: IssTelemetry = {
      lat: Number(raw.latitude),
      lng: Number(raw.longitude),
      altitudeKm: Number(raw.altitude),
      velocityKmh: Number(raw.velocity),
      visibility: raw.visibility ?? 'daylight',
      footprintKm: Number(raw.footprint ?? 4500),
      timestamp: Number(raw.timestamp ?? Math.floor(Date.now() / 1000)),
      source: 'live',
    };
    setCached(cacheKey, data, 3500);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(computeOrbitalFallback());
  }
}
