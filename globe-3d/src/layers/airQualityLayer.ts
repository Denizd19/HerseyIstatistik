import type { AirQualityPoint, AirQualityRenderMode } from '@/services/types';

export function getAirQualityColor(pm25: number): string {
  if (pm25 >= 65) return '#f43f5e';
  if (pm25 >= 35) return '#f59e0b';
  if (pm25 >= 18) return '#eab308';
  return '#10b981';
}

export function buildAirQualityHexPoints(
  points: AirQualityPoint[],
  enabled: boolean,
  mode: AirQualityRenderMode
): AirQualityPoint[] {
  if (!enabled || mode !== 'hexbin') return [];
  return points;
}

export function buildAirQualityHeatPoints(
  points: AirQualityPoint[],
  enabled: boolean,
  mode: AirQualityRenderMode
): Array<{ lat: number; lng: number; weight: number }> {
  if (!enabled || mode !== 'heatmap') return [];
  return points.map((p) => ({
    lat: p.lat,
    lng: p.lng,
    weight: Math.min(1, Math.max(0.15, p.pm25 / 110)),
  }));
}
