import type { LayerSourceMode, SubmarineCable } from './types';

export async function fetchSubmarineCables(): Promise<{
  source: LayerSourceMode;
  items: SubmarineCable[];
}> {
  const res = await fetch('/api/cables', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Fiber kablo API hatası: ${res.status}`);
  return (await res.json()) as { source: LayerSourceMode; items: SubmarineCable[] };
}
