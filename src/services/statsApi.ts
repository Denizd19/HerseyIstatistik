import { METRICS_CATALOG } from '../data/metricsCatalog';
import { WORLDBANK_COUNTRIES, WORLDBANK_SNAPSHOT } from '../data/worldBankData';
import type {
  CountryRecord,
  GlobalComparisonSummary,
  MetricId,
  RankedCountryEntry,
  StatsDatasetSnapshot,
  YearKey,
} from '../types/statistics';

/**
 * Contract for HerŞeyİstatistik data providers.
 * Default provider is the bundled World Bank WDI snapshot; configure
 * VITE_STATS_API_URL to swap in a REST backend without changing the UI.
 */
export interface IStatsApiService {
  readonly mode: 'worldbank' | 'rest';
  getSnapshot(): Promise<StatsDatasetSnapshot>;
  getCountries(): Promise<CountryRecord[]>;
  getCountryByIso3(iso3: string): Promise<CountryRecord | null>;
  getMetricRankings(
    metricId: MetricId,
    year: YearKey,
    searchQuery?: string
  ): Promise<RankedCountryEntry[]>;
  getGlobalComparison(
    countryIso3: string,
    year: YearKey
  ): Promise<GlobalComparisonSummary | null>;
}

function normalizeTrSearch(value: string): string {
  return value.toLocaleLowerCase('tr-TR').trim();
}

function countryYears(country: CountryRecord): YearKey[] {
  return Object.keys(country.yearlyData)
    .map(Number)
    .sort((a, b) => a - b);
}

/** Gerçek yıllık değişim (YoY) için yalnızca `year - 1` değerini döndürür (boşluklu yıllar YoY sayılmaz). */
function findPreviousValue(
  country: CountryRecord,
  metricId: MetricId,
  year: YearKey
): number | null {
  const value = country.yearlyData[year - 1]?.[metricId];
  return value != null ? value : null;
}

/** Gösterge için `year` ve öncesindeki ilk dolu veri (çok yıllı büyüme başlangıcı). */
function findFirstValue(
  country: CountryRecord,
  metricId: MetricId,
  year: YearKey
): number | null {
  const years = countryYears(country).filter((y) => y <= year);
  for (let i = 0; i < years.length; i += 1) {
    const value = country.yearlyData[years[i]!]?.[metricId];
    if (value != null) return value;
  }
  return null;
}

/**
 * Verisi (`null` olmayan) ülkeleri seçili gösterge/yıl için büyükten küçüğe sıralar.
 * Eksik World Bank verileri 0 sayılmaz; ilgili ülke o yıl için sıralamaya girmez.
 */
export function computeRankings(
  countries: CountryRecord[],
  metricId: MetricId,
  year: YearKey,
  searchQuery?: string
): RankedCountryEntry[] {
  const entries: Array<{ country: CountryRecord; value: number }> = [];
  for (const country of countries) {
    const value = country.yearlyData[year]?.[metricId];
    if (value != null && Number.isFinite(value)) {
      entries.push({ country, value });
    }
  }

  if (entries.length === 0) return [];

  const totalSum = entries.reduce((acc, entry) => acc + entry.value, 0);
  const turkiyeValue =
    countries.find((c) => c.iso3 === 'TUR')?.yearlyData[year]?.[metricId] ?? null;

  const sorted = [...entries].sort((a, b) => b.value - a.value);

  const fullRanked: RankedCountryEntry[] = sorted.map(({ country, value }, idx) => {
    const prevValue = findPreviousValue(country, metricId, year);
    const startValue = findFirstValue(country, metricId, year);

    const yoyDeltaPct =
      prevValue != null && prevValue > 0 ? ((value - prevValue) / prevValue) * 100 : null;
    const multiYearGrowthPct =
      startValue != null && startValue > 0 ? ((value - startValue) / startValue) * 100 : null;
    const vsTurkiyePct =
      turkiyeValue != null && turkiyeValue > 0
        ? ((value - turkiyeValue) / turkiyeValue) * 100
        : null;
    const shareOfTotalPct = totalSum > 0 ? (value / totalSum) * 100 : null;

    return {
      rank: idx + 1,
      country,
      value,
      yoyDeltaPct,
      multiYearGrowthPct,
      vsTurkiyePct,
      shareOfTotalPct,
    };
  });

  if (!searchQuery || !searchQuery.trim()) {
    return fullRanked;
  }

  const q = normalizeTrSearch(searchQuery);
  return fullRanked.filter((entry) => {
    const c = entry.country;
    return (
      normalizeTrSearch(c.nameTr).includes(q) ||
      normalizeTrSearch(c.nameEn).includes(q) ||
      normalizeTrSearch(c.iso3).includes(q) ||
      normalizeTrSearch(c.regionTr).includes(q) ||
      normalizeTrSearch(c.capitalTr).includes(q)
    );
  });
}

export function computeGlobalComparison(
  countries: CountryRecord[],
  countryIso3: string,
  year: YearKey
): GlobalComparisonSummary | null {
  const country = countries.find((c) => c.iso3 === countryIso3);
  const turkiye = countries.find((c) => c.iso3 === 'TUR');
  if (!country || !turkiye) return null;

  const metricsComparison: GlobalComparisonSummary['metricsComparison'] = [];

  for (const metric of METRICS_CATALOG) {
    const countryValue = country.yearlyData[year]?.[metric.id];
    if (countryValue == null) continue;

    const values: number[] = [];
    for (const c of countries) {
      const v = c.yearlyData[year]?.[metric.id];
      if (v != null) values.push(v);
    }
    if (values.length === 0) continue;

    const datasetAvgValue = values.reduce((sum, v) => sum + v, 0) / values.length;
    const sorted = [...values].sort((a, b) => b - a);
    const rank = sorted.findIndex((v) => v <= countryValue) + 1;

    const turkiyeValue = turkiye.yearlyData[year]?.[metric.id] ?? null;
    const prevValue = findPreviousValue(country, metric.id, year);

    const yoyDeltaPct =
      prevValue != null && prevValue > 0
        ? ((countryValue - prevValue) / prevValue) * 100
        : null;
    const diffVsTurkiyePct =
      turkiyeValue != null && turkiyeValue > 0
        ? ((countryValue - turkiyeValue) / turkiyeValue) * 100
        : null;
    const diffVsAvgPct =
      datasetAvgValue > 0 ? ((countryValue - datasetAvgValue) / datasetAvgValue) * 100 : null;

    metricsComparison.push({
      metric,
      countryValue,
      turkiyeValue,
      datasetAvgValue,
      rank,
      totalCountries: values.length,
      yoyDeltaPct,
      diffVsTurkiyePct,
      diffVsAvgPct,
    });
  }

  return { country, year, metricsComparison };
}

class WorldBankSnapshotApiClient implements IStatsApiService {
  readonly mode = 'worldbank' as const;

  async getSnapshot(): Promise<StatsDatasetSnapshot> {
    return WORLDBANK_SNAPSHOT;
  }

  async getCountries(): Promise<CountryRecord[]> {
    return WORLDBANK_COUNTRIES;
  }

  async getCountryByIso3(iso3: string): Promise<CountryRecord | null> {
    return WORLDBANK_COUNTRIES.find((c) => c.iso3 === iso3) ?? null;
  }

  async getMetricRankings(
    metricId: MetricId,
    year: YearKey,
    searchQuery?: string
  ): Promise<RankedCountryEntry[]> {
    return computeRankings(WORLDBANK_COUNTRIES, metricId, year, searchQuery);
  }

  async getGlobalComparison(
    countryIso3: string,
    year: YearKey
  ): Promise<GlobalComparisonSummary | null> {
    return computeGlobalComparison(WORLDBANK_COUNTRIES, countryIso3, year);
  }
}

class RestStatsApiClient implements IStatsApiService {
  readonly mode = 'rest' as const;

  constructor(private readonly baseUrl: string) {}

  private async fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
    const cleanBase = this.baseUrl.replace(/\/+$/, '');
    const res = await fetch(`${cleanBase}${path}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) {
      throw new Error(`Stats API hatası (${res.status}): ${path}`);
    }
    return (await res.json()) as T;
  }

  async getSnapshot(): Promise<StatsDatasetSnapshot> {
    return this.fetchJson<StatsDatasetSnapshot>('/snapshot');
  }

  async getCountries(): Promise<CountryRecord[]> {
    return this.fetchJson<CountryRecord[]>('/countries');
  }

  async getCountryByIso3(iso3: string): Promise<CountryRecord | null> {
    return this.fetchJson<CountryRecord | null>(`/countries/${encodeURIComponent(iso3)}`);
  }

  async getMetricRankings(
    metricId: MetricId,
    year: YearKey,
    searchQuery?: string
  ): Promise<RankedCountryEntry[]> {
    const params = new URLSearchParams({
      metricId,
      year: String(year),
    });
    if (searchQuery?.trim()) params.set('q', searchQuery.trim());
    return this.fetchJson<RankedCountryEntry[]>(`/rankings?${params.toString()}`);
  }

  async getGlobalComparison(
    countryIso3: string,
    year: YearKey
  ): Promise<GlobalComparisonSummary | null> {
    const params = new URLSearchParams({ year: String(year) });
    return this.fetchJson<GlobalComparisonSummary | null>(
      `/countries/${encodeURIComponent(countryIso3)}/comparison?${params.toString()}`
    );
  }
}

const configuredApiUrl = import.meta.env.VITE_STATS_API_URL as string | undefined;

export const statsApi: IStatsApiService =
  configuredApiUrl && configuredApiUrl.trim().length > 0
    ? new RestStatsApiClient(configuredApiUrl.trim())
    : new WorldBankSnapshotApiClient();
