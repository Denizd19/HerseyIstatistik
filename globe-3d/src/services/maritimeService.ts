import type { LayerSourceMode, MaritimePort, MaritimeVessel } from './types';

export async function fetchMaritimeData(signal?: AbortSignal): Promise<{
  source: LayerSourceMode;
  vessels: MaritimeVessel[];
  ports: MaritimePort[];
}> {
  const res = await fetch('/api/maritime', { cache: 'no-store', signal });
  if (!res.ok) throw new Error(`Denizcilik API hatası: ${res.status}`);
  return (await res.json()) as {
    source: LayerSourceMode;
    vessels: MaritimeVessel[];
    ports: MaritimePort[];
  };
}
