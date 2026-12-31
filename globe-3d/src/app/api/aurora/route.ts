import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { AuroraForecast } from '@/services/types';

export const dynamic = 'force-dynamic';

function describeKp(kp: number): { label: string; northLat: number; southLat: number } {
  if (kp >= 7) return { label: 'G3-G4 Şiddetli Fırtına', northLat: 55, southLat: -55 };
  if (kp >= 5) return { label: 'G1-G2 Jeomanyetik Fırtına', northLat: 61, southLat: -61 };
  if (kp >= 4) return { label: 'Aktif Uzay Havası', northLat: 64, southLat: -64 };
  return { label: 'Sakin / Normal', northLat: 68, southLat: -68 };
}

export async function GET() {
  const cacheKey = 'noaa:swpc:kp';
  const cached = getCached<AuroraForecast>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached.data, source: 'cache' });
  }

  try {
    const raw = await fetchJsonWithTimeout<string[][]>(
      'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
      4500
    );
    if (!Array.isArray(raw) || raw.length < 2) throw new Error('Invalid NOAA payload');
    const lastRow = raw[raw.length - 1];
    const kpIndex = Number(lastRow?.[1] ?? 2.33);
    const info = describeKp(kpIndex);
    const forecast: AuroraForecast = {
      kpIndex: Number.isFinite(kpIndex) ? kpIndex : 2.33,
      stormLevelTr: info.label,
      solarWindKms: Math.round(360 + kpIndex * 52),
      updatedAt: new Date().toISOString(),
      northOvalLat: info.northLat,
      southOvalLat: info.southLat,
      source: 'live',
    };
    setCached(cacheKey, forecast, 10 * 60_000);
    return NextResponse.json(forecast);
  } catch {
    const kp = 3.67;
    const info = describeKp(kp);
    return NextResponse.json({
      kpIndex: kp,
      stormLevelTr: info.label,
      solarWindKms: 485,
      updatedAt: new Date().toISOString(),
      northOvalLat: info.northLat,
      southOvalLat: info.southLat,
      source: 'fallback',
    } satisfies AuroraForecast);
  }
}
