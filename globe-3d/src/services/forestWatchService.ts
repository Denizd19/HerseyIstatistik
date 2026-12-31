import type { ForestHotspot, LayerSourceMode } from './types';

export async function fetchForestHotspots(): Promise<{
  source: LayerSourceMode;
  items: ForestHotspot[];
}> {
  const res = await fetch('/api/forest-watch', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Orman izleme API hatası: ${res.status}`);
  return (await res.json()) as { source: LayerSourceMode; items: ForestHotspot[] };
}
