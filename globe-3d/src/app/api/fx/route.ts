import { NextResponse } from 'next/server';
import { cacheSet } from '@/lib/redisPubSub';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';

export const dynamic = 'force-dynamic';

interface FrankfurterResponse {
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

interface FxPayload {
  base: string;
  date: string | null;
  rates: Record<string, number> | null;
  note?: string;
  sourceName: string;
  freshSource: 'live' | 'unavailable';
}

const FX_TTL_MS = 60 * 60_000;

async function fetchFxPayload(base: string, cacheKey: string): Promise<FxPayload> {
  const unavailable = (note: string): FxPayload => ({
    base,
    date: null,
    rates: null,
    note,
    sourceName: 'Frankfurter (ECB)',
    freshSource: 'unavailable',
  });

  try {
    const json = await fetchJsonWithTimeout<FrankfurterResponse>(
      `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`,
      5000
    );
    if (!json.rates) return unavailable('Döviz kuru verisi alınamadı.');
    const payload = {
      base: json.base ?? base,
      date: json.date ?? new Date().toISOString().slice(0, 10),
      rates: json.rates,
    };
    // Best-effort Redis warm for cross-restart reuse; memory SWR is authoritative.
    void cacheSet(cacheKey, payload, FX_TTL_MS).catch(() => {});
    return { ...payload, sourceName: 'Frankfurter (ECB)', freshSource: 'live' };
  } catch {
    return unavailable('Frankfurter API erişilemedi — sahte kur üretilmedi.');
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const base = (searchParams.get('base') ?? 'USD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'USD';
  const cacheKey = `fx:frankfurter:${base}`;

  const result = await swrFetch<FxPayload>(cacheKey, FX_TTL_MS, () => fetchFxPayload(base, cacheKey), 12 * 60 * 60_000);
  const { freshSource, sourceName, ...data } = result.data;

  return NextResponse.json(
    {
      source: result.fromCache ? 'cache' : freshSource,
      sourceName,
      updatedAt: result.cachedAt,
      ...data,
    },
    { headers: { 'Cache-Control': `public, s-maxage=${FX_TTL_MS / 1000}, stale-while-revalidate=3600` } }
  );
}
