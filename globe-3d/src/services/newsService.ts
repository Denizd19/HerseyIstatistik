import type { GeopoliticalNewsItem, LayerSourceMode } from './types';

export interface NewsResponse {
  source: LayerSourceMode;
  updatedAt: number;
  items: GeopoliticalNewsItem[];
}

export async function fetchGeopoliticalNews(): Promise<NewsResponse> {
  const res = await fetch('/api/news', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Haber API hatası: ${res.status}`);
  }
  return (await res.json()) as NewsResponse;
}
