/**
 * World Bank WDI gerçek veri katmanı.
 *
 * `worldbank-snapshot.json` dosyası `scripts/fetch-worldbank-data.mjs` tarafından
 * Dünya Bankası açık API'sinden üretilir. Bu modül ham snapshot'ı uygulamanın
 * kullandığı `CountryRecord` yapısına dönüştürür ve canlı sayaçları (gerçek
 * yıllık serilerden türetilmiş tahminler) oluşturur.
 */
import rawSnapshot from './worldbank-snapshot.json';
import countryNamesTr from './countryNamesTr.json';
import { CATEGORY_PILLS, METRICS_CATALOG } from './metricsCatalog';
import type {
  CountryRecord,
  DatasetSourceInfo,
  LiveTickerMetric,
  MetricId,
  MetricSourceInfo,
  StatsDatasetSnapshot,
  YearKey,
  YearlyMetricsMap,
} from '../types/statistics';

interface RawCountry {
  iso3: string;
  isoNumeric: string;
  iso2: string;
  nameTr: string;
  nameEn: string;
  regionTr: string;
  capitalTr: string;
  flagEmoji: string;
  coordinates: [number, number];
  incomeLevelTr: string;
  values: Record<MetricId, Array<number | null>>;
}

interface RawSnapshot {
  meta: {
    provider: string;
    dataset: string;
    apiUrl: string;
    webUrl: string;
    license: string;
    licenseUrl: string;
    retrievedAtIso: string;
    lastUpdated: string;
    indicatorByMetric: Record<MetricId, MetricSourceInfo>;
    coverageByMetric: Record<MetricId, Record<string, number>>;
    preferredYearByMetric: Record<MetricId, number>;
  };
  years: number[];
  countries: RawCountry[];
  aggregates: Record<string, Record<string, number | null>>;
}

const raw = rawSnapshot as unknown as RawSnapshot;

export const WORLDBANK_YEARS: YearKey[] = raw.years;

const METRIC_IDS: MetricId[] = [
  'population',
  'urbanizationRate',
  'gdp',
  'gdpPerCapita',
  'energyConsumption',
  'renewableShare',
  'internetPenetration',
  'rdShareGdp',
  'co2Emissions',
  'forestShare',
];

export const WORLDBANK_COUNTRIES: CountryRecord[] = raw.countries.map((c) => {
  const yearlyData = {} as Record<YearKey, YearlyMetricsMap>;

  raw.years.forEach((year, idx) => {
    const metrics = {} as YearlyMetricsMap;
    for (const metricId of METRIC_IDS) {
      metrics[metricId] = c.values[metricId]?.[idx] ?? null;
    }
    yearlyData[year] = metrics;
  });

  return {
    iso3: c.iso3,
    isoNumeric: c.isoNumeric,
    iso2: c.iso2,
    nameTr: c.nameTr,
    nameEn: c.nameEn,
    regionTr: c.regionTr,
    capitalTr: c.capitalTr,
    flagEmoji: c.flagEmoji,
    coordinates: c.coordinates,
    incomeLevelTr: c.incomeLevelTr,
    yearlyData,
  };
});

export const WORLDBANK_SOURCE: DatasetSourceInfo = {
  provider: raw.meta.provider,
  dataset: raw.meta.dataset,
  apiUrl: raw.meta.apiUrl,
  webUrl: raw.meta.webUrl,
  license: raw.meta.license,
  licenseUrl: raw.meta.licenseUrl,
  retrievedAtIso: raw.meta.retrievedAtIso,
  lastUpdated: raw.meta.lastUpdated,
  indicatorByMetric: raw.meta.indicatorByMetric,
  coverageByMetric: raw.meta.coverageByMetric as Record<MetricId, Record<YearKey, number>>,
  preferredYearByMetric: raw.meta.preferredYearByMetric as Record<MetricId, YearKey>,
};

const PREFERRED_YEAR_BY_METRIC = WORLDBANK_SOURCE.preferredYearByMetric;

// ---------------------------------------------------------------------------
// Canlı sayaçlar — gerçek World Bank serilerinden türetilmiş tahminler
// ---------------------------------------------------------------------------

/** 365,25 gün — yıllık ortalama saniye sayısı */
const SECONDS_PER_YEAR = 365.25 * 24 * 60 * 60;
/** 1 kg petrol eşdeğeri = 11,63 kWh */
const KWH_PER_KG_OIL_EQUIVALENT = 11.63;

type Point = { year: number; value: number };

function aggregateValue(sourceKey: string, year: number): number | null {
  const v = raw.aggregates[sourceKey]?.[String(year)];
  return v == null || !Number.isFinite(v) ? null : v;
}

function pointsFrom(fn: (year: number) => number | null): Point[] {
  const points: Point[] = [];
  for (const year of raw.years) {
    const value = fn(year);
    if (value != null && Number.isFinite(value)) points.push({ year, value });
  }
  return points;
}

function lastPoint(points: Point[], fallbackYear: number): Point {
  return points[points.length - 1] ?? { year: fallbackYear, value: 0 };
}

function prevPoint(points: Point[]): Point | undefined {
  return points.length > 1 ? points[points.length - 2] : undefined;
}

function yoyPct(latest: number, previous: number | undefined): number {
  if (previous == null || previous <= 0) return 0;
  return ((latest - previous) / previous) * 100;
}

function sparkline(points: Point[], scale = 1): number[] {
  return points.slice(-8).map((p) => Number((p.value / scale).toFixed(3)));
}

function findCountry(iso3: string): CountryRecord {
  const country = WORLDBANK_COUNTRIES.find((c) => c.iso3 === iso3);
  if (!country) throw new Error(`World Bank snapshot'ında ${iso3} yok`);
  return country;
}

function countryPoints(
  country: CountryRecord,
  metricId: MetricId,
  transform: (value: number) => number = (v) => v
): Point[] {
  const points: Point[] = [];
  for (const year of WORLDBANK_YEARS) {
    const value = country.yearlyData[year]?.[metricId];
    if (value != null && Number.isFinite(value)) points.push({ year, value: transform(value) });
  }
  return points;
}

function buildGlobalTickers(): LiveTickerMetric[] {
  const population = pointsFrom((y) => aggregateValue('population', y));
  const energy = pointsFrom((y) => {
    const pcap = aggregateValue('energyUsePerCapita', y);
    const pop = aggregateValue('population', y);
    if (pcap == null || pop == null) return null;
    return (pcap * pop * KWH_PER_KG_OIL_EQUIVALENT) / 1e9; // TWh
  });
  const internetUsers = pointsFrom((y) => {
    const pct = aggregateValue('internetPenetration', y);
    const pop = aggregateValue('population', y);
    if (pct == null || pop == null) return null;
    return (pct / 100) * pop;
  });
  const co2Tonnes = pointsFrom((y) => {
    const mt = aggregateValue('co2Emissions', y);
    return mt == null ? null : mt * 1e6;
  });

  const pop = lastPoint(population, 2025);
  const popPrev = prevPoint(population);
  const energyLatest = lastPoint(energy, 2024);
  const energyPrev = prevPoint(energy);
  const internetLatest = lastPoint(internetUsers, 2024);
  const internetPrev = prevPoint(internetUsers);
  const co2Latest = lastPoint(co2Tonnes, 2024);
  const co2Prev = prevPoint(co2Tonnes);

  return [
    {
      id: 'global-population',
      labelTr: 'Dünya Nüfusu',
      sublabelTr: `Dünya Bankası ${pop.year} • yıllık net artış hızıyla tahmin`,
      unitTr: 'Kişi',
      baseValue: pop.value,
      perSecondRate: popPrev ? (pop.value - popPrev.value) / SECONDS_PER_YEAR : 0,
      precision: 0,
      category: 'nufus',
      accent: 'cyan',
      sparkline: sparkline(population, 1e6),
      yoyDeltaPct: yoyPct(pop.value, popPrev?.value),
      scope: 'global',
      sourceYear: pop.year,
    },
    {
      id: 'global-energy',
      labelTr: 'Küresel Enerji (TWh)',
      sublabelTr: `Dünya Bankası ${energyLatest.year} • yıllık akışın saniyelik tahmini`,
      unitTr: 'TWh',
      baseValue: energyLatest.value,
      perSecondRate: energyLatest.value / SECONDS_PER_YEAR,
      precision: 2,
      category: 'enerji',
      accent: 'amber',
      sparkline: sparkline(energy),
      yoyDeltaPct: yoyPct(energyLatest.value, energyPrev?.value),
      scope: 'global',
      sourceYear: energyLatest.year,
    },
    {
      id: 'global-internet',
      labelTr: 'İnternet Kullanıcısı',
      sublabelTr: `Dünya Bankası ${internetLatest.year} • nüfus × kullanım oranı, net artış tahmini`,
      unitTr: 'Kişi',
      baseValue: internetLatest.value,
      perSecondRate: internetPrev
        ? (internetLatest.value - internetPrev.value) / SECONDS_PER_YEAR
        : 0,
      precision: 0,
      category: 'teknoloji',
      accent: 'emerald',
      sparkline: sparkline(internetUsers, 1e6),
      yoyDeltaPct: yoyPct(internetLatest.value, internetPrev?.value),
      scope: 'global',
      sourceYear: internetLatest.year,
    },
    {
      id: 'global-co2',
      labelTr: 'CO₂ Salımı (Ton)',
      sublabelTr: `Dünya Bankası ${co2Latest.year} • yıllık salımın saniyelik tahmini`,
      unitTr: 'Ton',
      baseValue: co2Latest.value,
      perSecondRate: co2Latest.value / SECONDS_PER_YEAR,
      precision: 0,
      category: 'doga',
      accent: 'amber',
      sparkline: sparkline(co2Tonnes, 1e6),
      yoyDeltaPct: yoyPct(co2Latest.value, co2Prev?.value),
      scope: 'global',
      sourceYear: co2Latest.year,
    },
  ];
}

function buildTurkiyeTickers(): LiveTickerMetric[] {
  const turkiye = findCountry('TUR');

  const population = countryPoints(turkiye, 'population', (v) => v * 1e6);
  const gdpUsd = countryPoints(turkiye, 'gdp', (v) => v * 1e9);
  const energyTwh = countryPoints(turkiye, 'energyConsumption');
  const internetUsers: Point[] = [];
  for (const year of WORLDBANK_YEARS) {
    const stats = turkiye.yearlyData[year];
    const pct = stats?.internetPenetration;
    const popMillion = stats?.population;
    if (pct != null && popMillion != null) {
      internetUsers.push({ year, value: (pct / 100) * popMillion * 1e6 });
    }
  }

  const pop = lastPoint(population, 2025);
  const popPrev = prevPoint(population);
  const gdp = lastPoint(gdpUsd, 2025);
  const gdpPrev = prevPoint(gdpUsd);
  const energy = lastPoint(energyTwh, 2024);
  const energyPrev = prevPoint(energyTwh);
  const internet = lastPoint(internetUsers, 2024);
  const internetPrev = prevPoint(internetUsers);

  return [
    {
      id: 'tr-population',
      labelTr: 'Türkiye Nüfusu',
      sublabelTr: `Dünya Bankası ${pop.year} • yıllık net artış hızıyla tahmin`,
      unitTr: 'Kişi',
      baseValue: pop.value,
      perSecondRate: popPrev ? (pop.value - popPrev.value) / SECONDS_PER_YEAR : 0,
      precision: 0,
      category: 'nufus',
      accent: 'cyan',
      sparkline: sparkline(population, 1e6),
      yoyDeltaPct: yoyPct(pop.value, popPrev?.value),
      scope: 'turkiye',
      sourceYear: pop.year,
    },
    {
      id: 'tr-gdp-flow',
      labelTr: 'Türkiye GSYİH Akışı',
      sublabelTr: `Dünya Bankası ${gdp.year} • cari fiyatlarla yıllık üretim akışı tahmini`,
      unitTr: '$',
      baseValue: gdp.value,
      perSecondRate: gdp.value / SECONDS_PER_YEAR,
      precision: 0,
      category: 'ekonomi',
      accent: 'emerald',
      sparkline: sparkline(gdpUsd, 1e9),
      yoyDeltaPct: yoyPct(gdp.value, gdpPrev?.value),
      scope: 'turkiye',
      sourceYear: gdp.year,
    },
    {
      id: 'tr-energy-flow',
      labelTr: 'Türkiye Enerji Tüketimi',
      sublabelTr: `Dünya Bankası ${energy.year} • yıllık akışın saniyelik tahmini`,
      unitTr: 'TWh',
      baseValue: energy.value,
      perSecondRate: energy.value / SECONDS_PER_YEAR,
      precision: 2,
      category: 'enerji',
      accent: 'amber',
      sparkline: sparkline(energyTwh),
      yoyDeltaPct: yoyPct(energy.value, energyPrev?.value),
      scope: 'turkiye',
      sourceYear: energy.year,
    },
    {
      id: 'tr-internet-users',
      labelTr: 'Türkiye İnternet Kullanıcısı',
      sublabelTr: `Dünya Bankası ${internet.year} • nüfus × kullanım oranı, net artış tahmini`,
      unitTr: 'Kişi',
      baseValue: internet.value,
      perSecondRate: internetPrev
        ? (internet.value - internetPrev.value) / SECONDS_PER_YEAR
        : 0,
      precision: 0,
      category: 'teknoloji',
      accent: 'cyan',
      sparkline: sparkline(internetUsers, 1e6),
      yoyDeltaPct: yoyPct(internet.value, internetPrev?.value),
      scope: 'turkiye',
      sourceYear: internet.year,
    },
  ];
}

export const WORLDBANK_GLOBAL_TICKERS = buildGlobalTickers();
export const WORLDBANK_TURKIYE_TICKERS = buildTurkiyeTickers();

const FIRST_YEAR = WORLDBANK_YEARS[0] ?? 2010;
const LAST_YEAR = WORLDBANK_YEARS[WORLDBANK_YEARS.length - 1] ?? 2025;

export const WORLDBANK_SOURCE_LABEL = `Dünya Bankası WDI • ${WORLDBANK_COUNTRIES.length} ülke • ${FIRST_YEAR}–${LAST_YEAR}`;

export const WORLDBANK_SNAPSHOT: StatsDatasetSnapshot = {
  countries: WORLDBANK_COUNTRIES,
  metrics: METRICS_CATALOG,
  categories: CATEGORY_PILLS,
  years: WORLDBANK_YEARS,
  globalLiveTickers: WORLDBANK_GLOBAL_TICKERS,
  turkiyeLiveTickers: WORLDBANK_TURKIYE_TICKERS,
  worldCountryNamesTr: countryNamesTr as Record<string, string>,
  generatedAtIso: WORLDBANK_SOURCE.retrievedAtIso,
  sourceLabelTr: WORLDBANK_SOURCE_LABEL,
  preferredYearByMetric: PREFERRED_YEAR_BY_METRIC,
  coverageByMetric: WORLDBANK_SOURCE.coverageByMetric,
  source: WORLDBANK_SOURCE,
};
