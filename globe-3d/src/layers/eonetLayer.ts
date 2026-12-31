import type { EonetEvent } from '@/services/types';

export function getEonetCategoryStyle(category: EonetEvent['category']): {
  icon: string;
  color: string;
} {
  switch (category) {
    case 'wildfires':
      return { icon: '🔥', color: '#f97316' };
    case 'severeStorms':
      return { icon: '🌀', color: '#38bdf8' };
    case 'volcanoes':
      return { icon: '🌋', color: '#ef4444' };
    case 'seaLakeIce':
      return { icon: '🧊', color: '#67e8f9' };
    default:
      return { icon: '⚠️', color: '#fbbf24' };
  }
}

export function buildEonetMarkers(
  events: EonetEvent[],
  enabled: boolean,
  density: number
): EonetEvent[] {
  if (!enabled) return [];
  const cap = Math.max(8, Math.round(events.length * density));
  return events.slice(0, cap);
}
