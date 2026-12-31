import type { ElectricityZoneStat } from '@/services/types';

export function getCarbonIntensityColor(gPerKwh: number): string {
  if (gPerKwh <= 100) return '#10b981';
  if (gPerKwh <= 280) return '#22d3ee';
  if (gPerKwh <= 450) return '#f59e0b';
  return '#ef4444';
}

export function buildElectricityMarkers(
  zones: ElectricityZoneStat[],
  enabled: boolean
): ElectricityZoneStat[] {
  return enabled ? zones : [];
}
