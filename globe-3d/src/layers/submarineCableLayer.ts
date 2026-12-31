import type { SubmarineCable } from '@/services/types';

export interface CablePathDatum {
  id: string;
  cable: SubmarineCable;
  points: Array<{ lat: number; lng: number; alt: number }>;
  color: [string, string];
  stroke: number;
}

export function buildSubmarineCablePaths(
  cables: SubmarineCable[],
  enabled: boolean,
  selectedCableId: string | null
): CablePathDatum[] {
  if (!enabled) return [];
  return cables.map((c) => {
    const isSel = c.id === selectedCableId;
    return {
      id: c.id,
      cable: c,
      points: c.coordinates.map(([lat, lng]) => ({ lat, lng, alt: 0.008 })),
      color: isSel ? ['#fde047', '#f59e0b'] : [`${c.color}aa`, c.color],
      stroke: isSel ? 2.6 : 1.6,
    };
  });
}
