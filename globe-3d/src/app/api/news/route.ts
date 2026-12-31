import { NextResponse } from 'next/server';
import { FALLBACK_NEWS } from '@/lib/fallbackData';
import {
  classifyNewsCategory,
  classifyNewsTone,
  parseGdeltDate,
} from '@/lib/newsUtils';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { GeopoliticalNewsItem } from '@/services/types';

export const dynamic = 'force-dynamic';

interface GdeltResponse {
  articles?: Array<{
    url?: string;
    title?: string;
    seendate?: string;
    domain?: string;
    sourcecountry?: string;
  }>;
}

const COUNTRY_COORDS: Record<string, { name: string; region: string; lat: number; lng: number }> = {
  Turkey: { name: 'Türkiye', region: 'Avrupa & Orta Asya', lat: 39.93, lng: 32.85 },
  'United States': { name: 'ABD', region: 'Kuzey Amerika', lat: 38.9, lng: -77.03 },
  Germany: { name: 'Almanya', region: 'Avrupa', lat: 52.52, lng: 13.4 },
  'United Kingdom': { name: 'Birleşik Krallık', region: 'Avrupa', lat: 51.51, lng: -0.13 },
  France: { name: 'Fransa', region: 'Avrupa', lat: 48.86, lng: 2.35 },
  Japan: { name: 'Japonya', region: 'Asya-Pasifik', lat: 35.68, lng: 139.69 },
  China: { name: 'Çin', region: 'Asya-Pasifik', lat: 39.9, lng: 116.4 },
  India: { name: 'Hindistan', region: 'Güney Asya', lat: 28.61, lng: 77.21 },
  Brazil: { name: 'Brezilya', region: 'Güney Amerika', lat: -15.79, lng: -47.88 },
  Egypt: { name: 'Mısır', region: 'Orta Doğu & K. Afrika', lat: 30.04, lng: 31.23 },
  Russia: { name: 'Rusya', region: 'Avrasya', lat: 55.75, lng: 37.62 },
  Ukraine: { name: 'Ukrayna', region: 'Doğu Avrupa', lat: 50.45, lng: 30.52 },
  Italy: { name: 'İtalya', region: 'Avrupa', lat: 41.9, lng: 12.5 },
  Spain: { name: 'İspanya', region: 'Avrupa', lat: 40.42, lng: -3.7 },
  Poland: { name: 'Polonya', region: 'Avrupa', lat: 52.23, lng: 21.01 },
  Iran: { name: 'İran', region: 'Orta Doğu', lat: 35.69, lng: 51.39 },
  Israel: { name: 'İsrail', region: 'Orta Doğu', lat: 31.77, lng: 35.21 },
  'Saudi Arabia': { name: 'Suudi Arabistan', region: 'Orta Doğu', lat: 24.71, lng: 46.68 },
  'United Arab Emirates': { name: 'BAE', region: 'Orta Doğu', lat: 25.2, lng: 55.27 },
  Qatar: { name: 'Katar', region: 'Orta Doğu', lat: 25.29, lng: 51.53 },
  Canada: { name: 'Kanada', region: 'Kuzey Amerika', lat: 45.42, lng: -75.7 },
  Mexico: { name: 'Meksika', region: 'Kuzey Amerika', lat: 19.43, lng: -99.13 },
  Indonesia: { name: 'Endonezya', region: 'Asya-Pasifik', lat: -6.2, lng: 106.85 },
  'South Korea': { name: 'Güney Kore', region: 'Asya-Pasifik', lat: 37.57, lng: 126.98 },
  Pakistan: { name: 'Pakistan', region: 'Güney Asya', lat: 33.68, lng: 73.05 },
  'South Africa': { name: 'Güney Afrika', region: 'Afrika', lat: -25.75, lng: 28.19 },
  Nigeria: { name: 'Nijerya', region: 'Afrika', lat: 9.08, lng: 7.4 },
  Argentina: { name: 'Arjantin', region: 'Güney Amerika', lat: -34.6, lng: -58.38 },
  Australia: { name: 'Avustralya', region: 'Asya-Pasifik', lat: -35.28, lng: 149.13 },
};

export async function GET() {
  const cacheKey = 'news:gdelt:v3';
  const cached = getCached<GeopoliticalNewsItem[]>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: cached.data.some((n) => n.simulated) ? 'fallback' : 'cache',
      updatedAt: cached.cachedAt,
      items: cached.data,
    });
  }

  try {
    const url =
      'https://api.gdeltproject.org/api/v2/doc/doc?query=(diplomacy%20OR%20energy%20OR%20summit)&mode=ArtList&maxrecords=40&format=json&timespan=24h';
    const raw = await fetchJsonWithTimeout<GdeltResponse>(url, 7500);
    const mapped: GeopoliticalNewsItem[] = [];
    const now = Date.now();

    for (let i = 0; i < (raw.articles ?? []).length; i++) {
      const a = raw.articles![i]!;
      const geo = a.sourcecountry ? COUNTRY_COORDS[a.sourcecountry] : undefined;
      if (!geo || !a.title || !a.url || !/^https?:\/\//i.test(a.url)) continue;
      const publishedMs = Date.parse(parseGdeltDate(a.seendate, now));
      // Son 24 saat filtresi (saat bilgisi toleransıyla 36 saat)
      if (now - publishedMs > 36 * 3600_000) continue;
      mapped.push({
        id: `gdelt-${i}-${a.seendate ?? now}`,
        title: a.title.slice(0, 140),
        summary: `${a.domain ?? 'GDELT kaynaklı haber'} tarafından yayınlanan gelişme. Kaynak ülke kodu: ${a.sourcecountry}.`,
        source: a.domain ?? 'GDELT',
        url: a.url,
        region: geo.region,
        countryName: geo.name,
        lat: geo.lat + (i % 3 - 1) * 0.6,
        lng: geo.lng + (i % 2) * 0.8,
        publishedAt: new Date(publishedMs).toISOString(),
        category: classifyNewsCategory(a.title),
        tone: classifyNewsTone(a.title),
      });
    }

    if (mapped.length === 0) {
      throw new Error('Too few mapped GDELT articles');
    }

    // Canlı sonuçların arasına sentetik örnek haberleri KARIŞTIRMA
    const items = mapped.slice(0, 24);
    setCached(cacheKey, items, 15 * 60_000);
    return NextResponse.json({
      source: 'live',
      updatedAt: Date.now(),
      items,
    });
  } catch {
    setCached(cacheKey, FALLBACK_NEWS, 5 * 60_000);
    return NextResponse.json({
      source: 'fallback',
      updatedAt: Date.now(),
      items: FALLBACK_NEWS,
    });
  }
}
