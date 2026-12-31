import { NextResponse } from 'next/server';
import { getCached, setCached } from '@/lib/serverCache';
import type { FlightEnrichmentData } from '@/services/types';

export const dynamic = 'force-dynamic';

const ENRICH_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CONCURRENT = 4;
let inFlight = 0;

async function fetchWithTimeout<T>(url: string, timeoutMs = 4000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface AdsbdbAircraftRes {
  response?: {
    aircraft?: {
      type?: string;
      manufacturer?: string;
      registration?: string;
      registered_owner?: string;
    };
  };
}

interface AdsbdbCallsignRes {
  response?: {
    flightroute?: {
      airline?: { name?: string };
      origin?: { iata_code?: string; name?: string };
      destination?: { iata_code?: string; name?: string };
    };
  };
}

interface PlanespottersRes {
  photos?: Array<{
    thumbnail_large?: { src?: string };
    thumbnail?: { src?: string };
    photographer?: string;
    link?: string;
  }>;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const icao24 = (searchParams.get('icao24') || '').trim().toLowerCase();
  const callsign = (searchParams.get('callsign') || '').trim().toUpperCase();

  const empty: FlightEnrichmentData = {
    icao24,
    callsign,
    registration: null,
    aircraftType: null,
    manufacturer: null,
    airline: null,
    originIata: null,
    originName: null,
    destIata: null,
    destName: null,
    photoUrl: null,
    photographer: null,
    photoLink: null,
  };

  if (!icao24 || !/^[0-9a-f]{4,8}$/.test(icao24)) {
    return NextResponse.json(empty);
  }

  const cacheKey = `flight:enrich:${icao24}:${callsign}`;
  const cached = getCached<FlightEnrichmentData>(cacheKey);
  if (cached) {
    return NextResponse.json(cached.data);
  }

  // Enforce max 4 concurrent upstream enrichment requests
  if (inFlight >= MAX_CONCURRENT) {
    return NextResponse.json(empty);
  }

  inFlight += 1;
  try {
    const [acRes, routeRes, photoRes] = await Promise.all([
      fetchWithTimeout<AdsbdbAircraftRes>(
        `https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(icao24)}`,
        4000
      ),
      callsign.length >= 3
        ? fetchWithTimeout<AdsbdbCallsignRes>(
            `https://api.adsbdb.com/v0/callsign/${encodeURIComponent(callsign)}`,
            4000
          )
        : Promise.resolve(null),
      fetchWithTimeout<PlanespottersRes>(
        `https://api.planespotters.net/pub/photos/hex/${encodeURIComponent(icao24)}`,
        4000
      ),
    ]);

    const ac = acRes?.response?.aircraft;
    const fr = routeRes?.response?.flightroute;
    const ph = photoRes?.photos?.[0];

    const data: FlightEnrichmentData = {
      icao24,
      callsign,
      registration: ac?.registration ?? null,
      aircraftType: ac?.type ?? null,
      manufacturer: ac?.manufacturer ?? null,
      airline: fr?.airline?.name ?? ac?.registered_owner ?? null,
      originIata: fr?.origin?.iata_code ?? null,
      originName: fr?.origin?.name ?? null,
      destIata: fr?.destination?.iata_code ?? null,
      destName: fr?.destination?.name ?? null,
      photoUrl: ph?.thumbnail_large?.src ?? ph?.thumbnail?.src ?? null,
      photographer: ph?.photographer ?? null,
      photoLink: ph?.link ?? null,
    };

    setCached(cacheKey, data, ENRICH_TTL_MS);
    return NextResponse.json(data);
  } finally {
    inFlight = Math.max(0, inFlight - 1);
  }
}
