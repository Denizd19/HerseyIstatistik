import type { GeopoliticalNewsItem } from '@/services/types';

export function getNewsCategoryColor(
  category: GeopoliticalNewsItem['category'],
  tone?: GeopoliticalNewsItem['tone']
): string {
  if (tone === 'gerilim') return '#f43f5e';
  if (tone === 'pozitif') return '#10b981';
  switch (category) {
    case 'diplomasi':
      return '#38bdf8';
    case 'ekonomi':
      return '#10b981';
    case 'guvenlik':
      return '#f43f5e';
    case 'enerji':
      return '#f59e0b';
  }
}

export function buildNewsMarkers(
  items: GeopoliticalNewsItem[],
  enabled: boolean
): GeopoliticalNewsItem[] {
  return enabled ? items : [];
}
