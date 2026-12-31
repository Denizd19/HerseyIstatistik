import { getCountryMinimumWage } from '@/services/minimumWageService';
import type { ConnectivityCountryStat, CountryMacroStat } from '@/services/types';

export interface CountryComparisonMetricRow {
  key: string;
  label: string;
  aVal: number | null;
  bVal: number | null;
  aText: string;
  bText: string;
  aUnavailable: boolean;
  bUnavailable: boolean;
  /** Percentage difference of A relative to B: ((A - B) / |B|) * 100 */
  deltaPct: number | null;
}

const FMT1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const FMT2 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

export function computeDeltaPct(a: number | null, b: number | null): number | null {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || b === 0) {
    return null;
  }
  return Number((((a - b) / Math.abs(b)) * 100).toFixed(1));
}

function formatSpeedCell(stat: ConnectivityCountryStat | null | undefined): string {
  if (stat == null || !Number.isFinite(stat.downloadMbps)) return 'UNAVAILABLE';
  const score = Number.isFinite(stat.qualityScore) ? ` (${stat.qualityScore})` : '';
  return `${Math.round(stat.downloadMbps)} Mbps${score}`;
}

function formatWageCell(
  iso3: string,
  fxRatesUsd: Record<string, number> | null
): { usdVal: number | null; text: string; unavailable: boolean } {
  const rec = getCountryMinimumWage(iso3);
  if (!rec || rec.status === 'UNAVAILABLE' || rec.monthlyAmount == null) {
    return { usdVal: null, text: 'UNAVAILABLE', unavailable: true };
  }
  const rate = rec.currency === 'USD' ? 1 : fxRatesUsd?.[rec.currency] ?? null;
  const usdVal = rate && rate > 0 ? Math.round(rec.monthlyAmount / rate) : null;
  const localStr = `${rec.monthlyAmount.toLocaleString('tr-TR')} ${rec.currency}`;
  return {
    usdVal,
    text: usdVal != null ? `$${usdVal.toLocaleString('tr-TR')} (${localStr})` : localStr,
    unavailable: false,
  };
}

/**
 * Builds structured side-by-side comparison metrics between two countries.
 * Never fabricates 0 for missing metrics — explicitly marks them as UNAVAILABLE.
 */
export function computeCountryComparisonRows(
  primary: CountryMacroStat,
  secondary: CountryMacroStat,
  connA?: ConnectivityCountryStat | null,
  connB?: ConnectivityCountryStat | null,
  fxRatesUsd: Record<string, number> | null = null
): CountryComparisonMetricRow[] {
  const wageA = formatWageCell(primary.iso3, fxRatesUsd);
  const wageB = formatWageCell(secondary.iso3, fxRatesUsd);

  const lifeA = primary.whoLifeExp ?? primary.lifeExp ?? null;
  const lifeB = secondary.whoLifeExp ?? secondary.lifeExp ?? null;

  const makeRow = (
    key: string,
    label: string,
    aVal: number | null,
    bVal: number | null,
    fmt: (v: number) => string
  ): CountryComparisonMetricRow => ({
    key,
    label,
    aVal,
    bVal,
    aText: aVal != null && Number.isFinite(aVal) ? fmt(aVal) : 'UNAVAILABLE',
    bText: bVal != null && Number.isFinite(bVal) ? fmt(bVal) : 'UNAVAILABLE',
    aUnavailable: aVal == null || !Number.isFinite(aVal),
    bUnavailable: bVal == null || !Number.isFinite(bVal),
    deltaPct: computeDeltaPct(aVal, bVal),
  });

  return [
    makeRow('population', 'Nüfus', primary.population, secondary.population, (v) => `${FMT1.format(v / 1e6)}M`),
    makeRow('gdp', 'GSYİH', primary.gdpUsd, secondary.gdpUsd, (v) => `$${FMT2.format(v / 1e12)}T`),
    makeRow('inflation', 'Enflasyon', primary.inflationPct, secondary.inflationPct, (v) => `%${FMT1.format(v)}`),
    {
      key: 'minWage',
      label: 'Asgari Ücret',
      aVal: wageA.usdVal,
      bVal: wageB.usdVal,
      aText: wageA.text,
      bText: wageB.text,
      aUnavailable: wageA.unavailable,
      bUnavailable: wageB.unavailable,
      deltaPct: computeDeltaPct(wageA.usdVal, wageB.usdVal),
    },
    makeRow('lifeExp', 'Yaşam Bekl.', lifeA, lifeB, (v) => `${FMT1.format(v)} yıl`),
    {
      key: 'speed',
      label: '4.5G/5G Hız (Skor)',
      aVal: connA?.downloadMbps ?? null,
      bVal: connB?.downloadMbps ?? null,
      aText: formatSpeedCell(connA),
      bText: formatSpeedCell(connB),
      aUnavailable: connA == null || !Number.isFinite(connA.downloadMbps),
      bUnavailable: connB == null || !Number.isFinite(connB.downloadMbps),
      deltaPct: computeDeltaPct(connA?.downloadMbps ?? null, connB?.downloadMbps ?? null),
    },
    makeRow(
      'carbon',
      'Elektrik CO₂',
      primary.carbonIntensity,
      secondary.carbonIntensity,
      (v) => `${Math.round(v)} g/kWh`
    ),
  ];
}
