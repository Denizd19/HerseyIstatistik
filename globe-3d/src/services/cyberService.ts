import type { CyberThreatArc, LayerSourceMode } from './types';

export async function fetchCyberThreats(): Promise<{
  source: LayerSourceMode;
  items: CyberThreatArc[];
}> {
  const res = await fetch('/api/cyber', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Siber tehdit API hatası: ${res.status}`);
  return (await res.json()) as { source: LayerSourceMode; items: CyberThreatArc[] };
}
