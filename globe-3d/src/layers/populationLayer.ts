import { scaleSequentialSqrt } from 'd3-scale';
import { interpolateRgbBasis } from 'd3-interpolate';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import { normalizeNumericId, NUM_TO_ISO3 } from '@/lib/isoCountries';
import type { CountryMacroStat, CountryYearlyStat, PopulationMetric } from '@/services/types';

export interface CountryPolygonFeature {
  type: 'Feature';
  id?: string | number;
  properties: {
    name: string;
    isoNumeric: string;
    iso3: string;
  };
  geometry: unknown;
}

export interface PopulationHeatPoint {
  lat: number;
  lng: number;
  weight: number;
}

let cachedFeatures: CountryPolygonFeature[] | null = null;

export function getWorldCountryFeatures(): CountryPolygonFeature[] {
  if (cachedFeatures) return cachedFeatures;

  const fc = feature(worldAtlas, worldAtlas.objects.countries) as unknown as {
    type: 'FeatureCollection';
    features: Array<{ id?: string | number; properties?: { name?: string }; geometry: unknown }>;
  };

  cachedFeatures = fc.features
    .filter((f) => normalizeNumericId(f.id) !== '010')
    .map((f) => {
      const isoNumeric = normalizeNumericId(f.id);
      return {
        type: 'Feature' as const,
        id: f.id,
        properties: {
          name: f.properties?.name ?? 'Bölge',
          isoNumeric,
          iso3: NUM_TO_ISO3[isoNumeric] ?? '',
        },
        geometry: f.geometry,
      };
    });

  return cachedFeatures;
}


export interface MetricPoint {
  value: number;
  year: number;
}

const yearlyIndexCache = new WeakMap<CountryYearlyStat[], Map<number, CountryYearlyStat>>();

function getYearlyIndex(yearly: CountryYearlyStat[]): Map<number, CountryYearlyStat> {
  let idx = yearlyIndexCache.get(yearly);
  if (!idx) {
    idx = new Map(yearly.map((row) => [row.year, row]));
    yearlyIndexCache.set(yearly, idx);
  }
  return idx;
}

function readYearlyField(row: CountryYearlyStat | undefined, metric: PopulationMetric): number | undefined {
  if (!row) return undefined;
  if (metric === 'population') return row.population;
  if (metric === 'gdpUsd') return row.gdpUsd;
  if (metric === 'lifeExp') return row.lifeExp;
  if (metric === 'inflation') return row.inflationPct;
  return undefined;
}

/**
 * Seçilen yıla ait gerçek World Bank seri değerini döndürür.
 * Seçilen yıl henüz yayınlanmamışsa (örn. 2026) en yakın önceki dolu yılı bulur
 * ve etiketin DOĞRU veri yılını göstermesi için `year` alanını da verir.
 * Bulunamazsa null döner — eksik veri asla 0 sayılmaz.
 */
export function getCountryMetricPoint(
  stat: CountryMacroStat,
  metric: PopulationMetric,
  selectedYear = 2026
): MetricPoint | null {
  if (metric === 'carbonIntensity') {
    return stat.carbonIntensity != null ? { value: stat.carbonIntensity, year: 2024 } : null;
  }

  if (stat.yearly && stat.yearly.length > 0) {
    const exact = getYearlyIndex(stat.yearly).get(selectedYear);
    const exactVal = readYearlyField(exact, metric);
    if (exactVal != null && Number.isFinite(exactVal)) {
      return { value: exactVal, year: exact!.year };
    }
    // En yakın önceki yıl (ör. 2026 istendiğinde 2025/2024)
    for (let i = stat.yearly.length - 1; i >= 0; i--) {
      const row = stat.yearly[i]!;
      if (row.year > selectedYear) continue;
      const val = readYearlyField(row, metric);
      if (val != null && Number.isFinite(val)) return { value: val, year: row.year };
    }
    return null;
  }

  // Seri olmayan yedek veri: yalnızca en yakın referans yılıyla göster
  const fallbackYear = stat.popYear || 2024;
  const baseVal =
    metric === 'population'
      ? stat.population
      : metric === 'gdpUsd'
      ? stat.gdpUsd
      : metric === 'lifeExp'
      ? (stat.whoLifeExp ?? stat.lifeExp)
      : metric === 'inflation'
      ? stat.inflationPct
      : null;
  if (baseVal == null || !Number.isFinite(baseVal)) return null;
  return { value: baseVal, year: fallbackYear };
}

export function getCountryMetricValue(
  stat: CountryMacroStat,
  metric: PopulationMetric,
  selectedYear = 2026
): number | null {
  return getCountryMetricPoint(stat, metric, selectedYear)?.value ?? null;
}

export function getCountryMetricLabel(
  stat: CountryMacroStat,
  metric: PopulationMetric,
  selectedYear = 2026
): string {
  const point = getCountryMetricPoint(stat, metric, selectedYear);
  if (!point) return metric === 'gdpUsd' ? 'GSYİH: Veri yok' : `${metricLabelName(metric)}: Veri yok`;
  const { value: val, year } = point;
  if (metric === 'lifeExp') return `Yaşam Beklentisi (${year}): ${val.toFixed(1)} yıl`;
  if (metric === 'gdpUsd') return `GSYİH (${year}): $${(val / 1e12).toFixed(2)} T`;
  if (metric === 'inflation') return `Enflasyon (${year}): %${val.toFixed(1)}`;
  if (metric === 'carbonIntensity') return `Şebeke CO₂ (referans ${year}): ${Math.round(val)} g/kWh`;
  return `Nüfus (${year}): ${(val / 1_000_000).toFixed(1)} Milyon`;
}

function metricLabelName(metric: PopulationMetric): string {
  if (metric === 'lifeExp') return 'Yaşam Beklentisi';
  if (metric === 'inflation') return 'Enflasyon';
  if (metric === 'carbonIntensity') return 'Şebeke CO₂';
  return 'Nüfus';
}

export function createCountryColorScale(
  countries: CountryMacroStat[],
  metric: PopulationMetric,
  selectedYear = 2026
) {
  if (metric === 'lifeExp') {
    return scaleSequentialSqrt<string>()
      .domain([50, 86])
      .interpolator(
        interpolateRgbBasis([
          'rgba(244, 63, 94, 0.65)',
          'rgba(245, 158, 11, 0.62)',
          'rgba(16, 185, 129, 0.68)',
          'rgba(6, 182, 212, 0.72)',
        ])
      );
  }
  if (metric === 'inflation') {
    return scaleSequentialSqrt<string>()
      .domain([0, 60])
      .interpolator(
        interpolateRgbBasis([
          'rgba(16, 185, 129, 0.52)',
          'rgba(245, 158, 11, 0.68)',
          'rgba(244, 63, 94, 0.82)',
        ])
      );
  }
  if (metric === 'carbonIntensity') {
    return scaleSequentialSqrt<string>()
      .domain([0, 750])
      .interpolator(
        interpolateRgbBasis([
          'rgba(16, 185, 129, 0.68)',
          'rgba(245, 158, 11, 0.72)',
          'rgba(239, 68, 68, 0.82)',
        ])
      );
  }
  if (metric === 'gdpUsd') {
    const maxGdp = countries.reduce(
      (m, c) => Math.max(m, getCountryMetricValue(c, metric, selectedYear) ?? 0),
      1e12
    );
    return scaleSequentialSqrt<string>()
      .domain([0, maxGdp])
      .interpolator(
        interpolateRgbBasis([
          'rgba(15, 23, 42, 0.55)',
          'rgba(16, 185, 129, 0.58)',
          'rgba(6, 182, 212, 0.68)',
          'rgba(245, 158, 11, 0.8)',
        ])
      );
  }

  const maxPop = countries.reduce(
    (m, c) => Math.max(m, getCountryMetricValue(c, metric, selectedYear) ?? 0),
    100_000_000
  );
  return scaleSequentialSqrt<string>()
    .domain([0, maxPop])
    .interpolator(
      interpolateRgbBasis([
        'rgba(14, 30, 56, 0.55)',
        'rgba(6, 182, 212, 0.58)',
        'rgba(16, 185, 129, 0.68)',
        'rgba(245, 158, 11, 0.78)',
      ])
    );
}

export function buildPopulationHeatmapPoints(
  countries: CountryMacroStat[],
  enabled: boolean,
  metric: PopulationMetric,
  selectedYear = 2026
): PopulationHeatPoint[] {
  if (!enabled) return [];
  const values = countries
    .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && (c.lat !== 0 || c.lng !== 0))
    .map((c) => ({ c, point: getCountryMetricPoint(c, metric, selectedYear) }))
    .filter((x): x is { c: CountryMacroStat; point: MetricPoint } => x.point != null && x.point.value >= 0);

  const maxVal = values.reduce((m, x) => Math.max(m, x.point.value), 1);
  return values.map(({ c, point }) => ({
    lat: c.lat,
    lng: c.lng,
    weight: Math.max(0.04, Math.sqrt(point.value / maxVal)),
  }));
}
