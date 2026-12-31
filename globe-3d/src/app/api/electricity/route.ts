import { NextResponse } from 'next/server';
import { getCached, setCached } from '@/lib/serverCache';
import type { ElectricityZoneStat } from '@/services/types';

export const dynamic = 'force-dynamic';

const ELECTRICITY_ZONES: ElectricityZoneStat[] = [
  { zone: 'TR', countryIso3: 'TUR', countryName: 'Türkiye', lat: 39.2, lng: 34.8, carbonIntensity: 368, renewablePct: 45, fossilPct: 55 },
  { zone: 'NO', countryIso3: 'NOR', countryName: 'Norveç', lat: 60.5, lng: 8.5, carbonIntensity: 24, renewablePct: 98, fossilPct: 2 },
  { zone: 'SE', countryIso3: 'SWE', countryName: 'İsveç', lat: 62.2, lng: 15.6, carbonIntensity: 32, renewablePct: 96, fossilPct: 4 },
  { zone: 'FR', countryIso3: 'FRA', countryName: 'Fransa', lat: 46.5, lng: 2.4, carbonIntensity: 56, renewablePct: 26, fossilPct: 6 },
  { zone: 'BR', countryIso3: 'BRA', countryName: 'Brezilya', lat: -14.2, lng: -51.9, carbonIntensity: 94, renewablePct: 89, fossilPct: 11 },
  { zone: 'CA', countryIso3: 'CAN', countryName: 'Kanada', lat: 55.2, lng: -102.5, carbonIntensity: 138, renewablePct: 68, fossilPct: 18 },
  { zone: 'ES', countryIso3: 'ESP', countryName: 'İspanya', lat: 40.4, lng: -3.7, carbonIntensity: 162, renewablePct: 56, fossilPct: 24 },
  { zone: 'GB', countryIso3: 'GBR', countryName: 'Birleşik Krallık', lat: 53.8, lng: -2.1, carbonIntensity: 198, renewablePct: 48, fossilPct: 36 },
  { zone: 'IT', countryIso3: 'ITA', countryName: 'İtalya', lat: 42.5, lng: 12.6, carbonIntensity: 285, renewablePct: 41, fossilPct: 59 },
  { zone: 'NL', countryIso3: 'NLD', countryName: 'Hollanda', lat: 52.1, lng: 5.3, carbonIntensity: 292, renewablePct: 49, fossilPct: 48 },
  { zone: 'DE', countryIso3: 'DEU', countryName: 'Almanya', lat: 51.1, lng: 10.4, carbonIntensity: 334, renewablePct: 55, fossilPct: 45 },
  { zone: 'US', countryIso3: 'USA', countryName: 'ABD', lat: 39.2, lng: -97.5, carbonIntensity: 379, renewablePct: 24, fossilPct: 58 },
  { zone: 'JP', countryIso3: 'JPN', countryName: 'Japonya', lat: 36.2, lng: 138.2, carbonIntensity: 458, renewablePct: 25, fossilPct: 67 },
  { zone: 'KR', countryIso3: 'KOR', countryName: 'Güney Kore', lat: 36.2, lng: 127.8, carbonIntensity: 416, renewablePct: 11, fossilPct: 59 },
  { zone: 'MX', countryIso3: 'MEX', countryName: 'Meksika', lat: 23.6, lng: -102.5, carbonIntensity: 432, renewablePct: 24, fossilPct: 73 },
  { zone: 'RU', countryIso3: 'RUS', countryName: 'Rusya', lat: 60.5, lng: 88.2, carbonIntensity: 356, renewablePct: 19, fossilPct: 62 },
  { zone: 'AU', countryIso3: 'AUS', countryName: 'Avustralya', lat: -25.3, lng: 133.8, carbonIntensity: 494, renewablePct: 38, fossilPct: 62 },
  { zone: 'CN', countryIso3: 'CHN', countryName: 'Çin', lat: 35.8, lng: 104.2, carbonIntensity: 536, renewablePct: 34, fossilPct: 61 },
  { zone: 'SA', countryIso3: 'SAU', countryName: 'Suudi Arabistan', lat: 23.9, lng: 45.1, carbonIntensity: 594, renewablePct: 3, fossilPct: 97 },
  { zone: 'ID', countryIso3: 'IDN', countryName: 'Endonezya', lat: -1.6, lng: 113.9, carbonIntensity: 612, renewablePct: 20, fossilPct: 80 },
  { zone: 'PL', countryIso3: 'POL', countryName: 'Polonya', lat: 52.0, lng: 19.2, carbonIntensity: 628, renewablePct: 28, fossilPct: 72 },
  { zone: 'IN', countryIso3: 'IND', countryName: 'Hindistan', lat: 21.5, lng: 78.9, carbonIntensity: 682, renewablePct: 24, fossilPct: 73 },
  { zone: 'ZA', countryIso3: 'ZAF', countryName: 'Güney Afrika', lat: -29.8, lng: 24.0, carbonIntensity: 708, renewablePct: 14, fossilPct: 82 },
  { zone: 'EG', countryIso3: 'EGY', countryName: 'Mısır', lat: 26.8, lng: 30.8, carbonIntensity: 468, renewablePct: 13, fossilPct: 87 },
  { zone: 'AR', countryIso3: 'ARG', countryName: 'Arjantin', lat: -36.5, lng: -64.2, carbonIntensity: 312, renewablePct: 35, fossilPct: 58 },
];

export async function GET() {
  const cacheKey = 'electricity:zones';
  const cached = getCached<ElectricityZoneStat[]>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      updatedAt: cached.cachedAt,
      items: cached.data,
    });
  }

  // Optional live Electricity Maps hook when ELECTRICITY_MAPS_TOKEN is set
  const token = process.env.ELECTRICITY_MAPS_TOKEN;
  if (token) {
    try {
      const res = await fetch(
        'https://api.electricitymap.org/v3/carbon-intensity/latest?zone=TR',
        { headers: { 'auth-token': token }, signal: AbortSignal.timeout(3500) }
      );
      if (res.ok) {
        const trData = (await res.json()) as { carbonIntensity?: number };
        const enriched = ELECTRICITY_ZONES.map((z) =>
          z.zone === 'TR' && typeof trData.carbonIntensity === 'number'
            ? { ...z, carbonIntensity: Math.round(trData.carbonIntensity) }
            : z
        );
        setCached(cacheKey, enriched, 15 * 60_000);
        return NextResponse.json({ source: 'live', updatedAt: Date.now(), items: enriched });
      }
    } catch {
      // fall through cleanly
    }
  }

  setCached(cacheKey, ELECTRICITY_ZONES, 30 * 60_000);
  return NextResponse.json({
    source: 'fallback',
    updatedAt: Date.now(),
    items: ELECTRICITY_ZONES,
  });
}
