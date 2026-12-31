import { scaleSequentialSqrt } from 'd3-scale';
import { interpolateRgbBasis } from 'd3-interpolate';
import type { ConnectivityCountryStat } from '@/services/types';

export function createConnectivityColorScale() {
  return scaleSequentialSqrt<string>()
    .domain([20, 220])
    .interpolator(
      interpolateRgbBasis([
        'rgba(244, 63, 94, 0.72)',  // < 35 Mbps
        'rgba(245, 158, 11, 0.72)', // ~ 60 Mbps
        'rgba(6, 182, 212, 0.76)',  // ~ 120 Mbps
        'rgba(16, 185, 129, 0.85)', // 200+ Mbps (5G leader)
      ])
    );
}

export function getConnectivityAltitude(stat: ConnectivityCountryStat | undefined): number {
  if (!stat) return 0.004;
  return Math.min(0.068, 0.007 + (stat.qualityScore / 100) * 0.055);
}

export function getConnectivityLabel(stat: ConnectivityCountryStat | undefined): string {
  if (!stat) return '4.5G/5G: Doğrulanmış ölçüm verisi yok';
  return `4.5G/5G: ${stat.downloadMbps} Mbps ↓ • ${stat.latencyMs} ms RTT • Skor ${stat.qualityScore}/100`;
}
