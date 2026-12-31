import { NextResponse } from 'next/server';
import { FALLBACK_NEWS } from '@/lib/fallbackData';
import {
  canonicalizeNewsUrl,
  deduplicateCountryNews,
  ISO2_TO_GDELT_FIPS,
  ISO3_TO_ISO2,
} from '@/lib/newsDedupe';
import {
  classifyNewsCategory,
  classifyNewsTone,
  parseGdeltDate,
} from '@/lib/newsUtils';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { GeopoliticalNewsItem, LayerSourceMode } from '@/services/types';

export const dynamic = 'force-dynamic';

interface GdeltResponse {
  articles?: Array<{
    url?: string;
    title?: string;
    seendate?: string;
    domain?: string;
    sourcecountry?: string;
    language?: string;
  }>;
}

const COUNTRY_COORDS: Record<
  string,
  { iso2: string; iso3: string; name: string; region: string; lat: number; lng: number }
> = {
  Turkey: { iso2: 'TR', iso3: 'TUR', name: 'Türkiye', region: 'Avrupa & Orta Asya', lat: 39.93, lng: 32.85 },
  'United States': { iso2: 'US', iso3: 'USA', name: 'ABD', region: 'Kuzey Amerika', lat: 38.9, lng: -77.03 },
  Germany: { iso2: 'DE', iso3: 'DEU', name: 'Almanya', region: 'Avrupa', lat: 52.52, lng: 13.4 },
  'United Kingdom': { iso2: 'GB', iso3: 'GBR', name: 'Birleşik Krallık', region: 'Avrupa', lat: 51.51, lng: -0.13 },
  France: { iso2: 'FR', iso3: 'FRA', name: 'Fransa', region: 'Avrupa', lat: 48.86, lng: 2.35 },
  Japan: { iso2: 'JP', iso3: 'JPN', name: 'Japonya', region: 'Asya-Pasifik', lat: 35.68, lng: 139.69 },
  China: { iso2: 'CN', iso3: 'CHN', name: 'Çin', region: 'Asya-Pasifik', lat: 39.9, lng: 116.4 },
  India: { iso2: 'IN', iso3: 'IND', name: 'Hindistan', region: 'Güney Asya', lat: 28.61, lng: 77.21 },
  Brazil: { iso2: 'BR', iso3: 'BRA', name: 'Brezilya', region: 'Güney Amerika', lat: -15.79, lng: -47.88 },
  Egypt: { iso2: 'EG', iso3: 'EGY', name: 'Mısır', region: 'Orta Doğu & K. Afrika', lat: 30.04, lng: 31.23 },
  Russia: { iso2: 'RU', iso3: 'RUS', name: 'Rusya', region: 'Avrasya', lat: 55.75, lng: 37.62 },
  Ukraine: { iso2: 'UA', iso3: 'UKR', name: 'Ukrayna', region: 'Doğu Avrupa', lat: 50.45, lng: 30.52 },
  Italy: { iso2: 'IT', iso3: 'ITA', name: 'İtalya', region: 'Avrupa', lat: 41.9, lng: 12.5 },
  Spain: { iso2: 'ES', iso3: 'ESP', name: 'İspanya', region: 'Avrupa', lat: 40.42, lng: -3.7 },
  Poland: { iso2: 'PL', iso3: 'POL', name: 'Polonya', region: 'Avrupa', lat: 52.23, lng: 21.01 },
  Iran: { iso2: 'IR', iso3: 'IRN', name: 'İran', region: 'Orta Doğu', lat: 35.69, lng: 51.39 },
  Israel: { iso2: 'IL', iso3: 'ISR', name: 'İsrail', region: 'Orta Doğu', lat: 31.77, lng: 35.21 },
  'Saudi Arabia': { iso2: 'SA', iso3: 'SAU', name: 'Suudi Arabistan', region: 'Orta Doğu', lat: 24.71, lng: 46.68 },
  'United Arab Emirates': { iso2: 'AE', iso3: 'ARE', name: 'BAE', region: 'Orta Doğu', lat: 25.2, lng: 55.27 },
  Qatar: { iso2: 'QA', iso3: 'QAT', name: 'Katar', region: 'Orta Doğu', lat: 25.29, lng: 51.53 },
  Canada: { iso2: 'CA', iso3: 'CAN', name: 'Kanada', region: 'Kuzey Amerika', lat: 45.42, lng: -75.7 },
  Mexico: { iso2: 'MX', iso3: 'MEX', name: 'Meksika', region: 'Kuzey Amerika', lat: 19.43, lng: -99.13 },
  Indonesia: { iso2: 'ID', iso3: 'IDN', name: 'Endonezya', region: 'Asya-Pasifik', lat: -6.2, lng: 106.85 },
  'South Korea': { iso2: 'KR', iso3: 'KOR', name: 'Güney Kore', region: 'Asya-Pasifik', lat: 37.57, lng: 126.98 },
  Pakistan: { iso2: 'PK', iso3: 'PAK', name: 'Pakistan', region: 'Güney Asya', lat: 33.68, lng: 73.05 },
  'South Africa': { iso2: 'ZA', iso3: 'ZAF', name: 'Güney Afrika', region: 'Afrika', lat: -25.75, lng: 28.19 },
  Nigeria: { iso2: 'NG', iso3: 'NGA', name: 'Nijerya', region: 'Afrika', lat: 9.08, lng: 7.4 },
  Argentina: { iso2: 'AR', iso3: 'ARG', name: 'Arjantin', region: 'Güney Amerika', lat: -34.6, lng: -58.38 },
  Australia: { iso2: 'AU', iso3: 'AUS', name: 'Avustralya', region: 'Asya-Pasifik', lat: -35.28, lng: 149.13 },
};

const BY_ISO2 = new Map(Object.values(COUNTRY_COORDS).map((c) => [c.iso2, c]));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawIso3 = searchParams.get('countryIso3')?.trim().toUpperCase() || '';
  const rawIso2 =
    searchParams.get('countryIso2')?.trim().toUpperCase() ||
    (rawIso3 ? ISO3_TO_ISO2[rawIso3] ?? '' : '');
  const rawCountryName = searchParams.get('countryName')?.trim() || '';
  const lang = (searchParams.get('lang') || 'all').toLowerCase();

  const isCountryScoped = Boolean(rawIso2 || rawIso3 || rawCountryName);
  const scopeKey = rawIso2 || rawIso3 || rawCountryName.toLowerCase() || 'GLOBAL';
  const scopedGeo = rawIso2 ? BY_ISO2.get(rawIso2) : undefined;
  const cacheKey = `news:gdelt:v4:${scopeKey}:${lang}`;

  const cached = getCached<{ items: GeopoliticalNewsItem[]; statusNote?: string }>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: cached.data.items.some((n) => n.simulated)
        ? ('fallback' as LayerSourceMode)
        : ('cache' as LayerSourceMode),
      sourceName: 'GDELT Project Doc API v2',
      countryIso2: rawIso2 || null,
      updatedAt: cached.cachedAt,
      statusNote: cached.data.statusNote,
      items: cached.data.items,
    });
  }

  try {
    let query: string;
    if (isCountryScoped) {
      const fips = rawIso2 ? ISO2_TO_GDELT_FIPS[rawIso2] : undefined;
      const langFilter =
        lang === 'tr' ? ' sourcelang:turkish' : lang === 'en' ? ' sourcelang:english' : '';
      if (fips) {
        query = `(sourcecountry:${fips} AND (economy OR diplomacy OR energy OR politics OR election OR trade))${langFilter}`;
      } else {
        const safeName = rawCountryName.replace(/["()]/g, '').trim() || scopeKey;
        query = `("${safeName}" AND (economy OR diplomacy OR energy OR politics))${langFilter}`;
      }
    } else {
      query = '(diplomacy OR energy OR summit)';
    }

    const url =
      `https://api.gdeltproject.org/api/v2/doc/doc` +
      `?query=${encodeURIComponent(query)}&mode=ArtList&maxrecords=${isCountryScoped ? 25 : 40}&format=json&timespan=24h`;

    const raw = await fetchJsonWithTimeout<GdeltResponse>(url, 7000);
    const mapped: GeopoliticalNewsItem[] = [];
    const now = Date.now();

    for (let i = 0; i < (raw.articles ?? []).length; i++) {
      const a = raw.articles![i]!;
      if (!a.title || !a.url || !/^https?:\/\//i.test(a.url)) continue;

      const geo = (a.sourcecountry ? COUNTRY_COORDS[a.sourcecountry] : undefined) ?? scopedGeo;
      if (!geo && !isCountryScoped) continue;

      const publishedMs = Date.parse(parseGdeltDate(a.seendate, now));
      if (now - publishedMs > 36 * 3600_000) continue;

      const canonicalId = canonicalizeNewsUrl(a.url);
      mapped.push({
        id: `gdelt-${scopeKey}-${i}-${a.seendate ?? now}`,
        canonicalId,
        title: a.title.slice(0, 150),
        summary: `${a.domain ?? 'GDELT'} kaynaklı canlı haber (${a.sourcecountry ?? rawCountryName ?? scopeKey}).`,
        source: a.domain ?? 'GDELT',
        url: a.url,
        region: geo?.region ?? 'Küresel',
        countryName: geo?.name ?? rawCountryName ?? scopeKey,
        countryIso2: geo?.iso2 ?? (rawIso2 || undefined),
        countryIso3: geo?.iso3 ?? (rawIso3 || undefined),
        lat: (geo?.lat ?? 0) + ((i % 3) - 1) * 0.45,
        lng: (geo?.lng ?? 0) + (i % 2) * 0.6,
        publishedAt: new Date(publishedMs).toISOString(),
        category: classifyNewsCategory(a.title),
        tone: classifyNewsTone(a.title),
      });
    }

    const deduped = deduplicateCountryNews(mapped, rawIso2 || undefined).slice(
      0,
      isCountryScoped ? 12 : 24
    );

    if (deduped.length === 0) {
      if (isCountryScoped) {
        // Strictly isolated: NEVER leak another country's fallback news into this country!
        const note = 'Son 24 saatte bu ülke için GDELT canlı haber kaydı bulunamadı.';
        setCached(cacheKey, { items: [], statusNote: note }, 3 * 60_000);
        return NextResponse.json({
          source: 'live' as LayerSourceMode,
          sourceName: 'GDELT Project Doc API v2',
          countryIso2: rawIso2 || null,
          updatedAt: Date.now(),
          statusNote: note,
          items: [],
        });
      }
      throw new Error('Too few mapped global GDELT articles');
    }

    setCached(cacheKey, { items: deduped }, isCountryScoped ? 5 * 60_000 : 15 * 60_000);
    return NextResponse.json({
      source: 'live' as LayerSourceMode,
      sourceName: 'GDELT Project Doc API v2',
      countryIso2: rawIso2 || null,
      updatedAt: Date.now(),
      items: deduped,
    });
  } catch {
    if (isCountryScoped) {
      // Only return fallback items that genuinely match this country; never copy other countries' news
      const normName = (rawCountryName || scopedGeo?.name || '').toLocaleLowerCase('tr-TR');
      const matchedFallback = deduplicateCountryNews(
        FALLBACK_NEWS.filter(
          (n) =>
            (normName && n.countryName.toLocaleLowerCase('tr-TR') === normName) ||
            (rawIso2 && n.countryIso2?.toUpperCase() === rawIso2)
        ),
        rawIso2 || undefined
      );
      const note =
        matchedFallback.length > 0
          ? 'GDELT canlı akışı yanıt vermedi; yalnızca bu ülkeye ait yedek kayıt gösteriliyor.'
          : 'GDELT canlı akışına şu an ulaşılamıyor (kota/ağ zaman aşımı). Başka ülke haberleri karıştırılmadı.';
      setCached(cacheKey, { items: matchedFallback, statusNote: note }, 2 * 60_000);
      return NextResponse.json({
        source: 'fallback' as LayerSourceMode,
        sourceName: 'GDELT (Yedek / Erişilemedi)',
        countryIso2: rawIso2 || null,
        updatedAt: Date.now(),
        statusNote: note,
        items: matchedFallback,
      });
    }

    const globalFallback = deduplicateCountryNews(FALLBACK_NEWS);
    const note = 'GDELT canlı akışına ulaşılamadı; örnek jeopolitik kayıtlar gösteriliyor.';
    setCached(cacheKey, { items: globalFallback, statusNote: note }, 5 * 60_000);
    return NextResponse.json({
      source: 'fallback' as LayerSourceMode,
      sourceName: 'Örnek Haber Yedeği',
      countryIso2: null,
      updatedAt: Date.now(),
      statusNote: note,
      items: globalFallback,
    });
  }
}
