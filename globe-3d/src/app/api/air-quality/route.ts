import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { AirQualityPoint } from '@/services/types';

export const dynamic = 'force-dynamic';

interface CitySeed {
  id: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  pm25: number;
  no2: number;
  ozone: number;
  uv: number;
}

const MONITORED_CITIES: CitySeed[] = [
  { id: 'ist', city: 'İstanbul', country: 'Türkiye', lat: 41.01, lng: 28.97, pm25: 19, no2: 28, ozone: 58, uv: 3.8 },
  { id: 'ank', city: 'Ankara', country: 'Türkiye', lat: 39.93, lng: 32.85, pm25: 16, no2: 24, ozone: 62, uv: 4.1 },
  { id: 'lon', city: 'Londra', country: 'Birleşik Krallık', lat: 51.51, lng: -0.13, pm25: 11, no2: 22, ozone: 54, uv: 2.1 },
  { id: 'par', city: 'Paris', country: 'Fransa', lat: 48.86, lng: 2.35, pm25: 13, no2: 26, ozone: 56, uv: 2.6 },
  { id: 'ber', city: 'Berlin', country: 'Almanya', lat: 52.52, lng: 13.40, pm25: 12, no2: 20, ozone: 52, uv: 2.2 },
  { id: 'mad', city: 'Madrid', country: 'İspanya', lat: 40.42, lng: -3.70, pm25: 10, no2: 25, ozone: 66, uv: 4.5 },
  { id: 'nyc', city: 'New York', country: 'ABD', lat: 40.71, lng: -74.01, pm25: 12, no2: 24, ozone: 55, uv: 3.4 },
  { id: 'lax', city: 'Los Angeles', country: 'ABD', lat: 34.05, lng: -118.24, pm25: 18, no2: 31, ozone: 74, uv: 5.8 },
  { id: 'mex', city: 'Meksiko', country: 'Meksika', lat: 19.43, lng: -99.13, pm25: 29, no2: 38, ozone: 88, uv: 8.2 },
  { id: 'gru', city: 'São Paulo', country: 'Brezilya', lat: -23.55, lng: -46.63, pm25: 17, no2: 29, ozone: 61, uv: 7.4 },
  { id: 'cai', city: 'Kahire', country: 'Mısır', lat: 30.04, lng: 31.24, pm25: 46, no2: 44, ozone: 79, uv: 6.5 },
  { id: 'lag', city: 'Lagos', country: 'Nijerya', lat: 6.52, lng: 3.38, pm25: 54, no2: 35, ozone: 68, uv: 8.6 },
  { id: 'jnb', city: 'Johannesburg', country: 'Güney Afrika', lat: -26.20, lng: 28.05, pm25: 22, no2: 27, ozone: 64, uv: 7.9 },
  { id: 'dxb', city: 'Dubai', country: 'BAE', lat: 25.20, lng: 55.27, pm25: 42, no2: 36, ozone: 84, uv: 7.2 },
  { id: 'del', city: 'Yeni Delhi', country: 'Hindistan', lat: 28.61, lng: 77.21, pm25: 118, no2: 56, ozone: 92, uv: 6.4 },
  { id: 'bom', city: 'Mumbai', country: 'Hindistan', lat: 19.08, lng: 72.88, pm25: 62, no2: 41, ozone: 75, uv: 7.8 },
  { id: 'khi', city: 'Karaçi', country: 'Pakistan', lat: 24.86, lng: 67.01, pm25: 74, no2: 39, ozone: 78, uv: 6.9 },
  { id: 'pek', city: 'Pekin', country: 'Çin', lat: 39.90, lng: 116.41, pm25: 48, no2: 42, ozone: 71, uv: 3.9 },
  { id: 'sha', city: 'Şanghay', country: 'Çin', lat: 31.23, lng: 121.47, pm25: 36, no2: 37, ozone: 69, uv: 4.8 },
  { id: 'sel', city: 'Seul', country: 'Güney Kore', lat: 37.57, lng: 126.98, pm25: 26, no2: 33, ozone: 63, uv: 3.7 },
  { id: 'tyo', city: 'Tokyo', country: 'Japonya', lat: 35.68, lng: 139.69, pm25: 14, no2: 25, ozone: 60, uv: 4.2 },
  { id: 'jkt', city: 'Cakarta', country: 'Endonezya', lat: -6.21, lng: 106.85, pm25: 44, no2: 34, ozone: 66, uv: 8.9 },
  { id: 'syd', city: 'Sidney', country: 'Avustralya', lat: -33.87, lng: 151.21, pm25: 8, no2: 14, ozone: 48, uv: 8.4 },
  { id: 'mow', city: 'Moskova', country: 'Rusya', lat: 55.76, lng: 37.62, pm25: 15, no2: 29, ozone: 46, uv: 1.4 },
];

interface OpenMeteoAqSingle {
  current?: {
    pm2_5?: number;
    nitrogen_dioxide?: number;
    ozone?: number;
    uv_index?: number;
    european_aqi?: number;
  };
}

export async function GET() {
  const cacheKey = 'openmeteo:aq:v1';
  const cached = getCached<AirQualityPoint[]>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      updatedAt: cached.cachedAt,
      items: cached.data,
    });
  }

  try {
    const lats = MONITORED_CITIES.map((c) => c.lat).join(',');
    const lngs = MONITORED_CITIES.map((c) => c.lng).join(',');
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lngs}&current=pm2_5,nitrogen_dioxide,ozone,uv_index,european_aqi`;

    const raw = await fetchJsonWithTimeout<OpenMeteoAqSingle[]>(url, 6000);
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new Error('Empty Open-Meteo AQ array');
    }

    const items: AirQualityPoint[] = MONITORED_CITIES.map((seed, idx) => {
      const cur = raw[idx]?.current;
      const pm25 = Number(cur?.pm2_5 ?? seed.pm25);
      const no2 = Number(cur?.nitrogen_dioxide ?? seed.no2);
      const ozone = Number(cur?.ozone ?? seed.ozone);
      const uvIndex = Number(cur?.uv_index ?? seed.uv);
      const aqiScore = Number(cur?.european_aqi ?? Math.min(150, Math.round(pm25 * 1.4)));
      return {
        id: seed.id,
        city: seed.city,
        country: seed.country,
        lat: seed.lat,
        lng: seed.lng,
        pm25,
        no2,
        ozone,
        uvIndex,
        aqiScore,
      };
    });

    setCached(cacheKey, items, 30 * 60_000);
    return NextResponse.json({
      source: 'live',
      updatedAt: Date.now(),
      items,
    });
  } catch {
    const fallbackItems: AirQualityPoint[] = MONITORED_CITIES.map((s) => ({
      id: s.id,
      city: s.city,
      country: s.country,
      lat: s.lat,
      lng: s.lng,
      pm25: s.pm25,
      no2: s.no2,
      ozone: s.ozone,
      uvIndex: s.uv,
      aqiScore: Math.min(150, Math.round(s.pm25 * 1.4)),
    }));
    return NextResponse.json({
      source: 'fallback',
      updatedAt: Date.now(),
      items: fallbackItems,
    });
  }
}
