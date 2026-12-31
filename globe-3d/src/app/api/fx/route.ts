import { NextResponse } from 'next/server';
import { cacheGet, cacheSet } from '@/lib/redisPubSub';

export const dynamic = 'force-dynamic';

interface FrankfurterResponse {
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const base = (searchParams.get('base') ?? 'USD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'USD';
  const cacheKey = `fx:frankfurter:${base}`;

  const cached = await cacheGet<{ base: string; date: string; rates: Record<string, number> }>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      sourceName: 'Frankfurter (ECB)',
      updatedAt: cached.storedAt,
      ...cached.data,
    });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return NextResponse.json({
        source: 'unavailable',
        sourceName: 'Frankfurter (ECB)',
        updatedAt: Date.now(),
        base,
        date: null,
        rates: null,
        note: `Frankfurter API HTTP ${res.status} döndü — sahte kur üretilmedi.`,
      });
    }
    const json = (await res.json()) as FrankfurterResponse;
    if (!json.rates) {
      return NextResponse.json({
        source: 'unavailable',
        sourceName: 'Frankfurter (ECB)',
        updatedAt: Date.now(),
        base,
        date: null,
        rates: null,
        note: 'Döviz kuru verisi alınamadı.',
      });
    }
    const payload = {
      base: json.base ?? base,
      date: json.date ?? new Date().toISOString().slice(0, 10),
      rates: json.rates,
    };
    await cacheSet(cacheKey, payload, 60 * 60_000);
    return NextResponse.json({
      source: 'live',
      sourceName: 'Frankfurter (ECB)',
      updatedAt: Date.now(),
      ...payload,
    });
  } catch {
    return NextResponse.json({
      source: 'unavailable',
      sourceName: 'Frankfurter (ECB)',
      updatedAt: Date.now(),
      base,
      date: null,
      rates: null,
      note: 'Frankfurter API erişilemedi — sahte kur üretilmedi.',
    });
  } finally {
    clearTimeout(timer);
  }
}
