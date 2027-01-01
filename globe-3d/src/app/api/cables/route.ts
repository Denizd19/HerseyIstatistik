import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, swrFetch } from '@/lib/serverCache';
import type { LayerSourceMode, SubmarineCable } from '@/services/types';

export const dynamic = 'force-dynamic';

const SUBMARINE_CABLES: SubmarineCable[] = [
  {
    id: 'smw6',
    name: 'SEA-ME-WE 6',
    lengthKm: 21700,
    capacityTbps: 126,
    rfsYear: 2025,
    owners: 'Konsorsiyum (Türk Telekom, Bharti, Orange, Singtel...)',
    countries: ['Singapur', 'Hindistan', 'Mısır', 'Fransa', 'İtalya'],
    color: '#06b6d4',
    coordinates: [[1.3, 103.8], [6.9, 79.8], [19.0, 72.8], [12.8, 45.0], [29.9, 32.5], [31.2, 29.9], [37.5, 15.1], [43.3, 5.4]],
    landingPoints: [
      { city: 'Singapur', lat: 1.3, lng: 103.8 },
      { city: 'Mumbai', lat: 19.0, lng: 72.8 },
      { city: 'İskenderiye', lat: 31.2, lng: 29.9 },
      { city: 'Marsilya', lat: 43.3, lng: 5.4 },
    ],
  },
  {
    id: 'mednautilus',
    name: 'MedNautilus',
    lengthKm: 7000,
    capacityTbps: 42,
    rfsYear: 2001,
    owners: 'Sparkle',
    countries: ['Türkiye', 'Yunanistan', 'İtalya', 'İsrail', 'Kıbrıs'],
    color: '#fbbf24',
    coordinates: [[41.0, 28.9], [37.9, 23.7], [37.5, 15.1], [35.3, 33.4], [32.1, 34.8]],
    landingPoints: [
      { city: 'İstanbul', lat: 41.0, lng: 28.9 },
      { city: 'Atina', lat: 37.9, lng: 23.7 },
      { city: 'Katanya', lat: 37.5, lng: 15.1 },
      { city: 'Tel Aviv', lat: 32.1, lng: 34.8 },
    ],
  },
  {
    id: 'marea',
    name: 'MAREA',
    lengthKm: 6605,
    capacityTbps: 200,
    rfsYear: 2018,
    owners: 'Microsoft, Meta, Telxius',
    countries: ['ABD', 'İspanya'],
    color: '#38bdf8',
    coordinates: [[36.8, -75.9], [39.4, -52.0], [42.1, -26.0], [43.3, -2.9]],
    landingPoints: [
      { city: 'Virginia Beach', lat: 36.8, lng: -75.9 },
      { city: 'Bilbao', lat: 43.3, lng: -2.9 },
    ],
  },
  {
    id: 'grace-hopper',
    name: 'Grace Hopper',
    lengthKm: 6300,
    capacityTbps: 352,
    rfsYear: 2022,
    owners: 'Google',
    countries: ['ABD', 'Birleşik Krallık', 'İspanya'],
    color: '#10b981',
    coordinates: [[40.7, -73.0], [45.2, -48.0], [49.4, -18.0], [50.8, -4.5]],
    landingPoints: [
      { city: 'New York', lat: 40.7, lng: -73.0 },
      { city: 'Bude', lat: 50.8, lng: -4.5 },
    ],
  },
  {
    id: '2africa',
    name: '2Africa',
    lengthKm: 45000,
    capacityTbps: 180,
    rfsYear: 2024,
    owners: 'Meta, Vodafone, MTN, Orange, China Mobile',
    countries: ['Birleşik Krallık', 'Nijerya', 'Güney Afrika', 'Kenya', 'Mısır'],
    color: '#a855f7',
    coordinates: [[50.8, -4.5], [38.7, -9.2], [28.0, -16.5], [6.4, 3.4], [-33.9, 18.4], [-25.9, 32.6], [-4.0, 39.7], [12.0, 44.0], [29.9, 32.5]],
    landingPoints: [
      { city: 'Lagos', lat: 6.4, lng: 3.4 },
      { city: 'Cape Town', lat: -33.9, lng: 18.4 },
      { city: 'Mombasa', lat: -4.0, lng: 39.7 },
    ],
  },
  {
    id: 'faster',
    name: 'FASTER',
    lengthKm: 9000,
    capacityTbps: 60,
    rfsYear: 2016,
    owners: 'Google, KDDI, Singtel, China Mobile',
    countries: ['ABD', 'Japonya'],
    color: '#22d3ee',
    coordinates: [[43.4, -124.2], [41.5, -155.0], [38.0, 175.0], [35.0, 140.0]],
    landingPoints: [
      { city: 'Bandon (OR)', lat: 43.4, lng: -124.2 },
      { city: 'Chiba', lat: 35.0, lng: 140.0 },
    ],
  },
  {
    id: 'ellalink',
    name: 'EllaLink',
    lengthKm: 6200,
    capacityTbps: 100,
    rfsYear: 2021,
    owners: 'EllaLink Consortium',
    countries: ['Brezilya', 'Portekiz'],
    color: '#34d399',
    coordinates: [[-3.7, -38.5], [10.0, -28.0], [26.0, -18.0], [37.9, -8.9]],
    landingPoints: [
      { city: 'Fortaleza', lat: -3.7, lng: -38.5 },
      { city: 'Sines', lat: 37.9, lng: -8.9 },
    ],
  },
];

export async function GET() {
  const result = await swrFetch<{ totalCatalogCount: number; live: boolean }>(
    'telegeography:cables:dir:v1',
    6 * 60 * 60_000,
    async () => {
      try {
        const list = await fetchJsonWithTimeout<Array<{ id: string; name: string }>>(
          'https://www.submarinecablemap.com/api/v3/cable/all.json',
          5000
        );
        if (Array.isArray(list) && list.length > 50) {
          return { totalCatalogCount: list.length, live: true };
        }
      } catch {
        // fall through
      }
      return { totalCatalogCount: SUBMARINE_CABLES.length, live: false };
    },
    24 * 60 * 60_000
  );

  const source: LayerSourceMode = result.data.live
    ? result.fromCache
      ? 'cache'
      : 'live'
    : 'cache';

  return NextResponse.json(
    {
      source,
      status: result.data.live ? (result.fromCache ? 'CACHED' : 'LIVE') : 'CACHED',
      sourceName: 'TeleGeography Submarine Cable Map (CC BY-NC-SA 3.0)',
      totalCatalogCount: result.data.totalCatalogCount,
      updatedAt: result.cachedAt,
      items: SUBMARINE_CABLES,
    },
    { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
  );
}
