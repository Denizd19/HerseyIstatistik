import type { EonetEvent, LayerSourceMode } from './types';

export interface EonetResponse {
  source: LayerSourceMode;
  updatedAt: number;
  items: EonetEvent[];
}

export async function fetchEonetEvents(signal?: AbortSignal): Promise<EonetResponse> {
  const res = await fetch('/api/eonet', { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error(`EONET API hatası: ${res.status}`);
  }
  return (await res.json()) as EonetResponse;
}
