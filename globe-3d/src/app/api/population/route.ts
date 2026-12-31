import { NextResponse } from 'next/server';
import { FALLBACK_COUNTRIES } from '@/lib/fallbackData';
import { COUNTRY_NAMES_TR, ISO3_TO_NUM } from '@/lib/isoCountries';
import { cachedJsonResponse, fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';
import type { CountryMacroStat, CountryYearlyStat } from '@/services/types';

export const dynamic = 'force-dynamic';

type WbIndicatorRow = {
  countryiso3code?: string;
  date?: string;
  value?: number | null;
};

type WbCountryRow = {
  id: string;
  name: string;
  region?: { id?: string; value?: string };
  longitude?: string;
  latitude?: string;
};

interface PopulationPayload {
  countries: CountryMacroStat[];
  world: {
    population: number;
    popYear: number;
    birthRate: number;
    deathRate: number;
  };
}

const DEFAULT_WORLD = {
  population: 8_231_642_810,
  popYear: 2025,
  birthRate: 16.5,
  deathRate: 7.7,
};

function latestByIso(raw: unknown): Map<string, { value: number; year: number }> {
  const map = new Map<string, { value: number; year: number }>();
  if (!Array.isArray(raw) || !Array.isArray(raw[1])) return map;
  for (const row of raw[1] as WbIndicatorRow[]) {
    if (!row?.countryiso3code || row.value == null) continue;
    const val = Number(row.value);
    const yr = Number(row.date);
    if (!Number.isFinite(val) || !Number.isFinite(yr)) continue;
    const prev = map.get(row.countryiso3code);
    if (!prev || yr > prev.year) {
      map.set(row.countryiso3code, { value: val, year: yr });
    }
  }
  return map;
}

function wbUrl(indicator: string, dateRange: string): string {
  return `https://api.worldbank.org/v2/country/all/indicator/${indicator}?date=${dateRange}&format=json&per_page=20000`;
}

const POP_TTL_MS = 30 * 60_000;

async function fetchPopulationPayload(): Promise<{ payload: PopulationPayload; freshSource: 'live' | 'fallback' }> {
  try {
    const [regRes, popRes, brRes, drRes, leRes, gdpRes, infRes, whoRes] = await Promise.all([
      fetchJsonWithTimeout<unknown>('https://api.worldbank.org/v2/country?format=json&per_page=350', 6000),
      fetchJsonWithTimeout<unknown>(wbUrl('SP.POP.TOTL', '1990:2026'), 9000),
      fetchJsonWithTimeout<unknown>(wbUrl('SP.DYN.CBRT.IN', '2019:2026'), 7000),
      fetchJsonWithTimeout<unknown>(wbUrl('SP.DYN.CDRT.IN', '2019:2026'), 7000),
      fetchJsonWithTimeout<unknown>(wbUrl('SP.DYN.LE00.IN', '1990:2026'), 9000),
      fetchJsonWithTimeout<unknown>(wbUrl('NY.GDP.MKTP.CD', '1990:2026'), 9000),
      fetchJsonWithTimeout<unknown>(wbUrl('FP.CPI.TOTL.ZG', '1990:2026'), 9000).catch(() => []),
      fetchJsonWithTimeout<{ value?: Array<{ SpatialDim?: string; NumericValue?: number; TimeDim?: number }> }>(
        "https://ghoapi.azureedge.net/api/WHOSIS_000001?$filter=Dim1%20eq%20'SEX_BTSX'&$top=1000",
        5000
      ).catch(() => ({ value: [] })),
    ]);

    const infMap = latestByIso(infRes);
    const fbCarbon = new Map(FALLBACK_COUNTRIES.map((c) => [c.iso3, { ci: c.carbonIntensity, re: c.renewablePct }]));

    const whoMap = new Map<string, { value: number; year: number }>();
    for (const row of whoRes.value ?? []) {
      if (!row.SpatialDim || row.NumericValue == null) continue;
      const yr = Number(row.TimeDim ?? 0);
      const prev = whoMap.get(row.SpatialDim);
      if (!prev || yr > prev.year) {
        whoMap.set(row.SpatialDim, { value: Number(row.NumericValue), year: yr });
      }
    }

    // Tarihsel serileri ISO3 -> yıl -> alan olarak tek geçişte indeksle
    type YearBucket = {
      population?: number;
      gdpUsd?: number;
      lifeExp?: number;
      inflationPct?: number;
    };
    const seriesByIso = new Map<string, Map<number, YearBucket>>();
    const ingest = (
      raw: unknown,
      field: 'population' | 'gdpUsd' | 'lifeExp' | 'inflationPct'
    ) => {
      if (!Array.isArray(raw) || !Array.isArray(raw[1])) return;
      for (const row of raw[1] as WbIndicatorRow[]) {
        if (!row?.countryiso3code || row.value == null) continue;
        const val = Number(row.value);
        const yr = Number(row.date);
        if (!Number.isFinite(val) || !Number.isFinite(yr)) continue;
        let byYear = seriesByIso.get(row.countryiso3code);
        if (!byYear) {
          byYear = new Map();
          seriesByIso.set(row.countryiso3code, byYear);
        }
        const bucket = byYear.get(yr) ?? {};
        bucket[field] = val;
        byYear.set(yr, bucket);
      }
    };
    ingest(popRes, 'population');
    ingest(leRes, 'lifeExp');
    ingest(gdpRes, 'gdpUsd');
    ingest(infRes, 'inflationPct');

    const buildYearly = (iso3: string): CountryYearlyStat[] | undefined => {
      const byYear = seriesByIso.get(iso3);
      if (!byYear) return undefined;
      return Array.from(byYear.entries())
        .sort(([a], [b]) => a - b)
        .map(([year, b]) => ({ year, ...b }));
    };

    const popMap = latestByIso(popRes);
    const brMap = latestByIso(brRes);
    const drMap = latestByIso(drRes);
    const leMap = latestByIso(leRes);
    const gdpMap = latestByIso(gdpRes);

    const countries: CountryMacroStat[] = [];
    if (Array.isArray(regRes) && Array.isArray(regRes[1])) {
      for (const c of regRes[1] as WbCountryRow[]) {
        if (!c?.id || c.region?.id === 'NA') continue;
        const pop = popMap.get(c.id);
        if (!pop) continue;
        countries.push({
          iso3: c.id,
          isoNumeric: ISO3_TO_NUM[c.id] ?? '',
          nameTr: COUNTRY_NAMES_TR[c.id] ?? c.name,
          region: c.region?.value ?? 'Diğer',
          population: pop.value,
          popYear: pop.year,
          birthRate: brMap.get(c.id)?.value ?? 15.0,
          deathRate: drMap.get(c.id)?.value ?? 7.8,
          lifeExp: leMap.get(c.id)?.value ?? 73.0,
          whoLifeExp: whoMap.get(c.id)?.value ?? null,
          gdpUsd: gdpMap.get(c.id)?.value ?? null,
          inflationPct: infMap.get(c.id)?.value ?? null,
          carbonIntensity: fbCarbon.get(c.id)?.ci ?? null,
          renewablePct: fbCarbon.get(c.id)?.re ?? null,
          lat: Number(c.latitude) || 0,
          lng: Number(c.longitude) || 0,
          yearly: buildYearly(c.id),
        });
      }
    }

    if (countries.length === 0) throw new Error('Empty World Bank response');

    const wldPop = popMap.get('WLD');
    const payload: PopulationPayload = {
      countries,
      world: {
        population: wldPop?.value ?? DEFAULT_WORLD.population,
        popYear: wldPop?.year ?? DEFAULT_WORLD.popYear,
        birthRate: brMap.get('WLD')?.value ?? DEFAULT_WORLD.birthRate,
        deathRate: drMap.get('WLD')?.value ?? DEFAULT_WORLD.deathRate,
      },
    };

    return { payload, freshSource: 'live' as const };
  } catch {
    return {
      payload: { countries: FALLBACK_COUNTRIES, world: DEFAULT_WORLD },
      freshSource: 'fallback' as const,
    };
  }
}

export async function GET() {
  const result = await swrFetch('wb:population-bundle:v3', POP_TTL_MS, fetchPopulationPayload, 6 * 60 * 60_000);
  // ~880KB payload: memoize the serialized body per cache entry so warm hits
  // skip JSON.stringify entirely (<5ms instead of ~600ms).
  return cachedJsonResponse(
    `pop:json:${result.cachedAt}:${result.fromCache ? 'c' : 'f'}`,
    {
      source: result.fromCache ? 'cache' : result.data.freshSource,
      updatedAt: result.cachedAt,
      ...result.data.payload,
    },
    { headers: { 'Cache-Control': `public, s-maxage=${POP_TTL_MS / 1000}, stale-while-revalidate=1800` } }
  );
}
