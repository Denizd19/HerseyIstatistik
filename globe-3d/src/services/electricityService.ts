import type { ElectricityZoneStat, LayerSourceMode } from './types';

export async function fetchElectricityZones(): Promise<{
  source: LayerSourceMode;
  items: ElectricityZoneStat[];
}> {
  const res = await fetch('/api/electricity', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Elektrik API hatası: ${res.status}`);
  return (await res.json()) as { source: LayerSourceMode; items: ElectricityZoneStat[] };
}
