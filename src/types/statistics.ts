export type ThematicCategoryId = 'nufus' | 'ekonomi' | 'enerji' | 'teknoloji' | 'doga';

export type CategoryFilterId = 'tumu' | ThematicCategoryId | 'turkiye';

export type AccentTone = 'cyan' | 'emerald' | 'amber';

export type MetricId =
  | 'population'
  | 'urbanizationRate'
  | 'gdp'
  | 'gdpPerCapita'
  | 'energyConsumption'
  | 'renewableShare'
  | 'internetPenetration'
  | 'rdShareGdp'
  | 'co2Emissions'
  | 'forestShare';

/** Veri setindeki yıllar dinamiktir (World Bank snapshot'ından gelir). */
export type YearKey = number;

export interface CategoryPillDefinition {
  id: CategoryFilterId;
  labelTr: string;
  shortDescTr: string;
  accent: AccentTone;
  primaryMetricId: MetricId;
}

export interface MetricDefinition {
  id: MetricId;
  category: ThematicCategoryId;
  labelTr: string;
  shortLabelTr: string;
  unit: string;
  descriptionTr: string;
  accent: AccentTone;
  /** 5-stop choropleth ramp from low -> high */
  colorStops: [string, string, string, string, string];
  precision: number;
  higherIsBetter: boolean;
  aggregation: 'sum' | 'avg';
}

/**
 * Bir ülkenin bir yıldaki tüm göstergeleri.
 * `null`, o ülke/yıl/gösterge için World Bank'ta veri olmadığı anlamına gelir.
 */
export type YearlyMetricsMap = Record<MetricId, number | null>;

export interface CountryRecord {
  iso3: string;
  /** Normalized numeric ISO 3166-1 code without leading zeros (e.g., '792', '76', '36') */
  isoNumeric: string;
  /** ISO 3166-1 alpha-2 code (e.g. 'TR') */
  iso2: string;
  nameTr: string;
  nameEn: string;
  /** World Bank bölgesi (Türkçe) veya 'Sınıflandırılmamış' */
  regionTr: string;
  capitalTr: string;
  flagEmoji: string;
  /** [longitude, latitude] center point */
  coordinates: [number, number];
  /** World Bank gelir grubu (Türkçe) */
  incomeLevelTr: string;
  yearlyData: Record<YearKey, YearlyMetricsMap>;
}

export interface LiveTickerMetric {
  id: string;
  labelTr: string;
  sublabelTr: string;
  unitTr: string;
  baseValue: number;
  perSecondRate: number;
  precision: number;
  category: ThematicCategoryId;
  accent: AccentTone;
  sparkline: number[];
  yoyDeltaPct: number;
  scope: 'global' | 'turkiye';
  /** Değerin dayandığı World Bank veri yılı */
  sourceYear: YearKey;
}

export interface RankedCountryEntry {
  rank: number;
  country: CountryRecord;
  value: number;
  yoyDeltaPct: number | null;
  multiYearGrowthPct: number | null;
  vsTurkiyePct: number | null;
  shareOfTotalPct: number | null;
}

export interface MetricSourceInfo {
  code: string;
  url: string;
}

export interface DatasetSourceInfo {
  provider: string;
  dataset: string;
  apiUrl: string;
  webUrl: string;
  license: string;
  licenseUrl: string;
  retrievedAtIso: string;
  lastUpdated: string;
  indicatorByMetric: Record<MetricId, MetricSourceInfo>;
  /** Gösterge/yıl başına veri bulunan ülke sayısı */
  coverageByMetric: Record<MetricId, Record<YearKey, number>>;
  /** Gösterge için en güncel, yeterli kapsamlı yıl */
  preferredYearByMetric: Record<MetricId, YearKey>;
}

export interface StatsDatasetSnapshot {
  countries: CountryRecord[];
  metrics: MetricDefinition[];
  categories: CategoryPillDefinition[];
  years: YearKey[];
  globalLiveTickers: LiveTickerMetric[];
  turkiyeLiveTickers: LiveTickerMetric[];
  worldCountryNamesTr: Record<string, string>;
  generatedAtIso: string;
  sourceLabelTr: string;
  preferredYearByMetric: Record<MetricId, YearKey>;
  coverageByMetric: Record<MetricId, Record<YearKey, number>>;
  source: DatasetSourceInfo;
}

export interface GlobalComparisonSummary {
  country: CountryRecord;
  year: YearKey;
  metricsComparison: Array<{
    metric: MetricDefinition;
    countryValue: number;
    turkiyeValue: number | null;
    datasetAvgValue: number;
    rank: number;
    totalCountries: number;
    yoyDeltaPct: number | null;
    diffVsTurkiyePct: number | null;
    diffVsAvgPct: number | null;
  }>;
}
