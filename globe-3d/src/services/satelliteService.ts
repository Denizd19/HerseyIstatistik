import type { LayerSourceMode, SatelliteOrbitItem } from './types';

export async function fetchSatellites(): Promise<{
  source: LayerSourceMode;
  items: SatelliteOrbitItem[];
}> {
  const res = await fetch('/api/satellites', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Uydu API hatası: ${res.status}`);
  return (await res.json()) as { source: LayerSourceMode; items: SatelliteOrbitItem[] };
}
