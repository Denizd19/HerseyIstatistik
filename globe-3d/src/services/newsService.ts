import type { GeopoliticalNewsItem, LayerSourceMode } from './types';

export interface NewsResponse {
  source: LayerSourceMode;
  sourceName?: string;
  countryIso2?: string | null;
  updatedAt: number;
  statusNote?: string;
  items: GeopoliticalNewsItem[];
}

export async function fetchGeopoliticalNews(signal?: AbortSignal): Promise<NewsResponse> {
  const res = await fetch('/api/news', { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error(`Haber API hatası: ${res.status}`);
  }
  return (await res.json()) as NewsResponse;
}

export async function fetchCountryNews(
  params: {
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    lang?: 'all' | 'tr' | 'en';
  },
  signal?: AbortSignal
): Promise<NewsResponse> {
  const qs = new URLSearchParams();
  if (params.countryIso2) qs.set('countryIso2', params.countryIso2);
  if (params.countryIso3) qs.set('countryIso3', params.countryIso3);
  if (params.countryName) qs.set('countryName', params.countryName);
  if (params.lang && params.lang !== 'all') qs.set('lang', params.lang);

  const res = await fetch(`/api/news?${qs.toString()}`, {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`Ülke haber API hatası: ${res.status}`);
  }
  return (await res.json()) as NewsResponse;
}
