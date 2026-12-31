import type { AuroraForecast } from '@/services/types';

export interface AuroraRingPath {
  id: string;
  points: Array<{ lat: number; lng: number; alt: number }>;
  color: [string, string];
  stroke: number;
}

function makeOvalPoints(baseLat: number, alt: number, wobbleAmp: number): Array<{ lat: number; lng: number; alt: number }> {
  const pts: Array<{ lat: number; lng: number; alt: number }> = [];
  for (let lng = -180; lng <= 180; lng += 12) {
    const rad = (lng * Math.PI) / 180;
    const lat = baseLat + Math.sin(rad * 2) * wobbleAmp;
    pts.push({ lat, lng, alt });
  }
  return pts;
}

export function buildAuroraPaths(
  forecast: AuroraForecast | null,
  enabled: boolean
): AuroraRingPath[] {
  if (!enabled || !forecast) return [];
  const intensity = Math.min(1, forecast.kpIndex / 7);
  const stroke = 1.6 + intensity * 2.2;

  return [
    {
      id: 'aurora-north-inner',
      points: makeOvalPoints(forecast.northOvalLat, 0.045, 2.8),
      color: ['rgba(52, 211, 153, 0.65)', 'rgba(168, 85, 247, 0.85)'],
      stroke,
    },
    {
      id: 'aurora-north-outer',
      points: makeOvalPoints(forecast.northOvalLat - 3.5, 0.06, 3.6),
      color: ['rgba(16, 185, 129, 0.35)', 'rgba(192, 132, 252, 0.65)'],
      stroke: stroke * 0.75,
    },
    {
      id: 'aurora-south-inner',
      points: makeOvalPoints(forecast.southOvalLat, 0.045, 2.6),
      color: ['rgba(52, 211, 153, 0.65)', 'rgba(168, 85, 247, 0.85)'],
      stroke,
    },
    {
      id: 'aurora-south-outer',
      points: makeOvalPoints(forecast.southOvalLat + 3.5, 0.06, 3.2),
      color: ['rgba(16, 185, 129, 0.35)', 'rgba(192, 132, 252, 0.65)'],
      stroke: stroke * 0.75,
    },
  ];
}
