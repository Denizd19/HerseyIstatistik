import type { MetricDefinition } from '../types/statistics';

const numberFormatters = new Map<number, Intl.NumberFormat>();

function getTrFormatter(precision: number): Intl.NumberFormat {
  const cached = numberFormatters.get(precision);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  numberFormatters.set(precision, formatter);
  return formatter;
}

export function formatTrNumber(value: number | null | undefined, precision = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return getTrFormatter(precision).format(value);
}

export function formatMetricValue(
  value: number | null | undefined,
  metric: Pick<MetricDefinition, 'precision' | 'unit'>,
  includeUnit = true
): string {
  if (value == null || !Number.isFinite(value)) return 'Veri yok';
  const formatted = formatTrNumber(value, metric.precision);
  if (!includeUnit) return formatted;
  if (metric.unit === '%') return `%${formatted}`;
  if (metric.unit === '$') return `$${formatted}`;
  return `${formatted} ${metric.unit}`;
}

export function formatCompactMetricValue(
  value: number | null | undefined,
  metric: Pick<MetricDefinition, 'precision' | 'unit'>
): string {
  if (value == null || !Number.isFinite(value)) return 'Veri yok';
  if (metric.unit === '%') {
    return `%${formatTrNumber(value, metric.precision)}`;
  }
  if (metric.unit === '$') {
    if (Math.abs(value) >= 1000) {
      return `$${formatTrNumber(value / 1000, 1)}B`;
    }
    return `$${formatTrNumber(value, 0)}`;
  }
  if (Math.abs(value) >= 1000) {
    return `${formatTrNumber(value / 1000, 1)}B ${metric.unit}`;
  }
  return `${formatTrNumber(value, metric.precision)} ${metric.unit}`;
}

export function formatSignedPct(delta: number, precision = 1): string {
  if (!Number.isFinite(delta)) return '%0,0';
  const sign = delta > 0 ? '+' : delta < 0 ? '-' : '';
  return `${sign}%${formatTrNumber(Math.abs(delta), precision)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const intVal = parseInt(clean, 16);
  return [(intVal >> 16) & 255, (intVal >> 8) & 255, intVal & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Smoothly interpolates across a 5-stop choropleth palette using optional square-root
 * normalization so mid-sized economies like Türkiye remain visually distinct
 * even when large outliers (China / USA / India) exist in the dataset.
 */
export function interpolateChoroplethColor(
  value: number,
  min: number,
  max: number,
  stops: [string, string, string, string, string],
  useSqrtScale = false
): string {
  if (!Number.isFinite(value)) return '#131c2e';
  if (max <= min) return stops[2];

  const clamped = Math.max(min, Math.min(max, value));
  let ratio = (clamped - min) / (max - min);
  if (useSqrtScale) {
    ratio = Math.sqrt(ratio);
  }

  const scaled = ratio * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const localT = scaled - idx;

  const startHex = stops[idx] ?? stops[0];
  const endHex = stops[idx + 1] ?? stops[4];
  const [r1, g1, b1] = hexToRgb(startHex);
  const [r2, g2, b2] = hexToRgb(endHex);

  return rgbToHex(
    r1 + (r2 - r1) * localT,
    g1 + (g2 - g1) * localT,
    b1 + (b2 - b1) * localT
  );
}
