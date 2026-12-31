import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type { PointWeatherData } from '@/services/types';

export const dynamic = 'force-dynamic';

interface OpenMeteoPointResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    surface_pressure?: number;
    weather_code?: number;
  };
  hourly?: {
    uv_index?: number[];
  };
}

function describeWmoCodeTr(code: number): string {
  if (code === 0) return 'Açık';
  if (code <= 3) return 'Parçalı Bulutlu';
  if (code === 45 || code === 48) return 'Sisli';
  if (code >= 51 && code <= 57) return 'Çiseleyen Yağmur';
  if (code >= 61 && code <= 67) return 'Yağmurlu';
  if (code >= 71 && code <= 77) return 'Kar Yağışlı';
  if (code >= 80 && code <= 82) return 'Sağanak Yağış';
  if (code >= 85 && code <= 86) return 'Kar Sağanağı';
  if (code >= 95) return 'Gök Gürültülü Fırtına';
  return 'Değişken Bulutlu';
}

function buildFallbackPointWeather(lat: number, lng: number, label: string): PointWeatherData {
  const absLat = Math.abs(lat);
  const baseTemp = 28 - absLat * 0.58 + Math.sin((lng * Math.PI) / 180) * 3;
  const wind = 10 + Math.abs(Math.sin((lat * Math.PI) / 45)) * 18;
  return {
    lat,
    lng,
    locationLabel: label,
    temperatureC: Number(baseTemp.toFixed(1)),
    apparentTemperatureC: Number((baseTemp - wind * 0.08).toFixed(1)),
    humidityPct: Math.round(52 + Math.cos((lat * Math.PI) / 90) * 24),
    windSpeedKmh: Number(wind.toFixed(1)),
    windDirectionDeg: Math.round(((lng + 180) * 1.7) % 360),
    pressureHpa: Math.round(1013 + Math.cos((absLat * Math.PI) / 30) * 8),
    uvIndex: Number(Math.max(0.5, 9 - absLat * 0.11).toFixed(1)),
    weatherCode: 2,
    conditionTr: 'Parçalı Bulutlu (Tahmini)',
    updatedAt: new Date().toISOString(),
    source: 'fallback',
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawLatParam = searchParams.get('lat');
  const rawLngParam = searchParams.get('lng');
  const lat = rawLatParam != null && rawLatParam.trim() !== '' ? Number(rawLatParam) : NaN;
  const lng = rawLngParam != null && rawLngParam.trim() !== '' ? Number(rawLngParam) : NaN;
  const rawLabel = searchParams.get('label')?.trim();

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: 'Geçersiz koordinat' }, { status: 400 });
  }

  const rLat = Number(lat.toFixed(2));
  const rLng = Number(lng.toFixed(2));
  const locationLabel =
    rawLabel || `${Math.abs(rLat).toFixed(2)}°${rLat >= 0 ? 'K' : 'G'}, ${Math.abs(rLng).toFixed(2)}°${rLng >= 0 ? 'D' : 'B'}`;

  const cacheKey = `weather:point:${rLat}:${rLng}`;
  const cached = getCached<PointWeatherData>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached.data, locationLabel, source: 'cache' });
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${rLat}&longitude=${rLng}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure,weather_code` +
    `&hourly=uv_index&forecast_days=1&timezone=auto`;

  try {
    const raw = await fetchJsonWithTimeout<OpenMeteoPointResponse>(url, 5000);
    const cur = raw.current;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      throw new Error('Empty Open-Meteo current weather');
    }

    // Open-Meteo `timezone=auto` ile hourly dizisini SORGULANAN yerin yerel saatine göre döner.
    // `cur.time` örn. "2026-12-28T02:00" -> saat dilimi kayması olmaması için yerel saati buradan oku.
    const localHourMatch = /T(\d{2}):/.exec(cur.time ?? '');
    const localHour = localHourMatch ? Number(localHourMatch[1]) : new Date().getUTCHours();
    const uvArr = raw.hourly?.uv_index ?? [];
    const uvVal = uvArr[localHour] ?? uvArr[12] ?? uvArr[0] ?? 0;
    const wmo = Number(cur.weather_code ?? 0);

    const data: PointWeatherData = {
      lat: rLat,
      lng: rLng,
      locationLabel,
      temperatureC: Number(cur.temperature_2m.toFixed(1)),
      apparentTemperatureC: Number((cur.apparent_temperature ?? cur.temperature_2m).toFixed(1)),
      humidityPct: Math.round(cur.relative_humidity_2m ?? 50),
      windSpeedKmh: Number((cur.wind_speed_10m ?? 0).toFixed(1)),
      windDirectionDeg: Math.round(cur.wind_direction_10m ?? 0),
      pressureHpa: Math.round(cur.surface_pressure ?? 1013),
      uvIndex: Number(Number(uvVal).toFixed(1)),
      weatherCode: wmo,
      conditionTr: describeWmoCodeTr(wmo),
      updatedAt: cur.time ?? new Date().toISOString(),
      source: 'live',
    };

    setCached(cacheKey, data, 10 * 60_000);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(buildFallbackPointWeather(rLat, rLng, locationLabel));
  }
}
