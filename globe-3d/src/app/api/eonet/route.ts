import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';
import type { EonetEvent, LayerSourceMode } from '@/services/types';

export const dynamic = 'force-dynamic';

interface EonetGeoJson {
  features?: Array<{
    properties?: {
      id?: string;
      title?: string;
      link?: string;
      date?: string;
      categories?: Array<{ id?: string; title?: string }>;
      sources?: Array<{ url?: string }>;
    };
    geometry?: {
      type?: string;
      coordinates?: unknown;
    };
  }>;
}

const FALLBACK_EONET: EonetEvent[] = [
  {
    id: 'fb-eonet-1',
    title: 'Akdeniz Havzası Orman Yangını Riski',
    category: 'wildfires',
    categoryLabelTr: 'Orman Yangını',
    lat: 37.05,
    lng: 28.42,
    date: new Date(Date.now() - 3600_000 * 4).toISOString(),
    sourceUrl: 'https://eonet.gsfc.nasa.gov/',
  },
  {
    id: 'fb-eonet-2',
    title: 'Etna Yanardağı Termal Aktivitesi',
    category: 'volcanoes',
    categoryLabelTr: 'Volkan',
    lat: 37.75,
    lng: 14.99,
    date: new Date(Date.now() - 3600_000 * 8).toISOString(),
    sourceUrl: 'https://eonet.gsfc.nasa.gov/',
  },
  {
    id: 'fb-eonet-3',
    title: 'Batı Pasifik Tropikal Fırtına Sistemi',
    category: 'severeStorms',
    categoryLabelTr: 'Tropikal Fırtına',
    lat: 17.8,
    lng: 132.4,
    date: new Date(Date.now() - 3600_000 * 2).toISOString(),
    sourceUrl: 'https://eonet.gsfc.nasa.gov/',
  },
  {
    id: 'fb-eonet-4',
    title: 'Güney Atlantik A23a Buzdağı Sürüklenmesi',
    category: 'seaLakeIce',
    categoryLabelTr: 'Buzdağı',
    lat: -56.4,
    lng: -42.2,
    date: new Date(Date.now() - 3600_000 * 12).toISOString(),
    sourceUrl: 'https://eonet.gsfc.nasa.gov/',
  },
  {
    id: 'fb-eonet-5',
    title: 'Kilauea Volkanik Gözlem',
    category: 'volcanoes',
    categoryLabelTr: 'Volkan',
    lat: 19.42,
    lng: -155.28,
    date: new Date(Date.now() - 3600_000 * 6).toISOString(),
    sourceUrl: 'https://eonet.gsfc.nasa.gov/',
  },
];

function mapCategory(rawId?: string): {
  category: EonetEvent['category'];
  labelTr: string;
} {
  switch (rawId) {
    case 'wildfires':
      return { category: 'wildfires', labelTr: 'Orman Yangını' };
    case 'severeStorms':
      return { category: 'severeStorms', labelTr: 'Tropikal Fırtına' };
    case 'volcanoes':
      return { category: 'volcanoes', labelTr: 'Volkan' };
    case 'seaLakeIce':
      return { category: 'seaLakeIce', labelTr: 'Buzdağı / Deniz Buzu' };
    default:
      return { category: 'other', labelTr: 'Doğal Olay' };
  }
}

const EONET_TTL_MS = 8 * 60_000;

async function fetchEonetItems(): Promise<{ items: EonetEvent[]; freshSource: 'live' | 'fallback' }> {
  try {
    const raw = await fetchJsonWithTimeout<EonetGeoJson>(
      'https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&limit=55',
      4000
    );

    const items: EonetEvent[] = [];
    for (const f of raw.features ?? []) {
      if (f.geometry?.type !== 'Point' || !Array.isArray(f.geometry.coordinates)) {
        continue;
      }
      const [lng, lat] = f.geometry.coordinates as [number, number];
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const cat = mapCategory(f.properties?.categories?.[0]?.id);
      items.push({
        id: f.properties?.id ?? `eonet-${items.length}`,
        title: f.properties?.title ?? 'Doğal Olay',
        category: cat.category,
        categoryLabelTr: cat.labelTr,
        lat,
        lng,
        date: f.properties?.date ?? new Date().toISOString(),
        sourceUrl:
          f.properties?.sources?.[0]?.url ??
          f.properties?.link ??
          'https://eonet.gsfc.nasa.gov/',
      });
    }

    if (items.length === 0) throw new Error('Empty EONET feed');
    return { items, freshSource: 'live' };
  } catch {
    return { items: FALLBACK_EONET, freshSource: 'fallback' };
  }
}

export async function GET() {
  const cacheKey = 'nasa:eonet:open';
  const result = await swrFetch(cacheKey, EONET_TTL_MS, fetchEonetItems, 30 * 60_000);
  const source: LayerSourceMode = result.fromCache ? 'cache' : result.data.freshSource;

  return NextResponse.json(
    {
      source,
      updatedAt: result.cachedAt,
      items: result.data.items,
    },
    { headers: { 'Cache-Control': `public, s-maxage=${EONET_TTL_MS / 1000}, stale-while-revalidate=240` } }
  );
}
