import type { ForestHotspot } from '@/services/types';

export function buildForestHeatPoints(
  hotspots: ForestHotspot[],
  enabled: boolean,
  selectedYear: number
): Array<{ lat: number; lng: number; weight: number }> {
  if (!enabled) return [];
  // Scale historical deforestation pressure smoothly across 1990..2026
  const yearFactor = Math.max(0.35, Math.min(1.15, 0.45 + ((selectedYear - 1990) / 36) * 0.65));
  return hotspots.map((h) => ({
    lat: h.lat,
    lng: h.lng,
    weight: Math.min(1, Math.max(0.2, (h.lossHa / 520_000) * yearFactor)),
  }));
}

export function buildForestMarkers(
  hotspots: ForestHotspot[],
  enabled: boolean
): ForestHotspot[] {
  return enabled ? hotspots : [];
}
