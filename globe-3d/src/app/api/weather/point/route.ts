import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type {
  PointAirQualitySnapshot,
  PointWeatherData,
  PointWeatherHourlyPoint,
} from '@/services/types';

export const dynamic = 'force-dynamic';

interface OpenMeteoPointResponse {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    pressure_msl?: number;
    surface_pressure?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
    precipitation?: number;
    cloud_cover?: number;
    visibility?: number;
    weather_code?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    pressure_msl?: number[];
    uv_index?: number[];
    precipitation_probability?: number[];
  };
  daily?: {
    sunrise?: string[];
    sunset?: string[];
  };
}

interface OpenMeteoCamsResponse {
  current?: {
    pm2_5?: number;
    pm10?: number;
    ozone?: number;
    nitrogen_dioxide?: number;
    sulphur_dioxide?: number;
    carbon_monoxide?: number;
    european_aqi?: number;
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
  const pressure = Math.round(1013 + Math.cos((absLat * Math.PI) / 30) * 8);
  const nowIso = new Date().toISOString();

  return {
    lat,
    lng,
    locationLabel: label,
    temperatureC: Number(baseTemp.toFixed(1)),
    apparentTemperatureC: Number((baseTemp - wind * 0.08).toFixed(1)),
    humidityPct: Math.round(52 + Math.cos((lat * Math.PI) / 90) * 24),
    windSpeedKmh: Number(wind.toFixed(1)),
    windDirectionDeg: Math.round(((lng + 180) * 1.7) % 360),
    windGustsKmh: Number((wind * 1.35).toFixed(1)),
    pressureMslHpa: pressure,
    pressureHpa: pressure,
    precipitationMm: 0,
    cloudCoverPct: 35,
    visibilityKm: 16,
    uvIndex: Number(Math.max(0.5, 9 - absLat * 0.11).toFixed(1)),
    timezone: 'UTC',
    weatherCode: 2,
    conditionTr: 'Parçalı Bulutlu (Yedek Model)',
    hourly: [],
    airQuality: null,
    updatedAt: nowIso,
    fetchedAtUtc: nowIso,
    sourceName: 'Yerel İklim Modeli (Yedek)',
    source: 'fallback',
    errorNote: 'Open-Meteo canlı API yanıt vermedi; tahmini enlem modeli gösteriliyor.',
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

  const cacheKey = `weather:point:v2:${rLat}:${rLng}`;
  const cached = getCached<PointWeatherData>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached.data, locationLabel, source: 'cache' });
  }

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${rLat}&longitude=${rLng}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover,visibility,weather_code` +
    `&hourly=temperature_2m,pressure_msl,uv_index,precipitation_probability` +
    `&daily=sunrise,sunset` +
    `&forecast_days=1&timezone=auto`;

  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality` +
    `?latitude=${rLat}&longitude=${rLng}` +
    `&current=pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,european_aqi`;

  try {
    const [rawWeather, rawAq] = await Promise.all([
      fetchJsonWithTimeout<OpenMeteoPointResponse>(weatherUrl, 5500),
      fetchJsonWithTimeout<OpenMeteoCamsResponse>(aqUrl, 4500).catch(() => null),
    ]);

    const cur = rawWeather.current;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      throw new Error('Empty Open-Meteo current weather');
    }

    const localHourMatch = /T(\d{2}):/.exec(cur.time ?? '');
    const localHour = localHourMatch ? Number(localHourMatch[1]) : new Date().getUTCHours();
    const uvArr = rawWeather.hourly?.uv_index ?? [];
    const uvVal = uvArr[localHour] ?? uvArr[12] ?? uvArr[0] ?? 0;
    const wmo = Number(cur.weather_code ?? 0);

    // Normalize 24-hour series sampled every 2 hours (12 clean points for SVG chart)
    const times = rawWeather.hourly?.time ?? [];
    const temps = rawWeather.hourly?.temperature_2m ?? [];
    const pressArr = rawWeather.hourly?.pressure_msl ?? [];
    const precipArr = rawWeather.hourly?.precipitation_probability ?? [];
    const hourly: PointWeatherHourlyPoint[] = [];
    for (let i = 0; i < times.length; i += 2) {
      const hh = /T(\d{2}:\d{2})/.exec(times[i] ?? '')?.[1] ?? `${String(i).padStart(2, '0')}:00`;
      if (typeof temps[i] === 'number') {
        hourly.push({
          hour: hh,
          tempC: Number(temps[i]!.toFixed(1)),
          pressureHpa: Math.round(pressArr[i] ?? cur.pressure_msl ?? cur.surface_pressure ?? 1013),
          uvIndex: Number((uvArr[i] ?? 0).toFixed(1)),
          precipProbPct: Math.round(precipArr[i] ?? 0),
        });
      }
    }

    let airQuality: PointAirQualitySnapshot | null = null;
    if (rawAq?.current) {
      const aq = rawAq.current;
      airQuality = {
        pm25: typeof aq.pm2_5 === 'number' ? Number(aq.pm2_5.toFixed(1)) : null,
        pm10: typeof aq.pm10 === 'number' ? Number(aq.pm10.toFixed(1)) : null,
        o3: typeof aq.ozone === 'number' ? Number(aq.ozone.toFixed(1)) : null,
        no2: typeof aq.nitrogen_dioxide === 'number' ? Number(aq.nitrogen_dioxide.toFixed(1)) : null,
        so2: typeof aq.sulphur_dioxide === 'number' ? Number(aq.sulphur_dioxide.toFixed(1)) : null,
        co: typeof aq.carbon_monoxide === 'number' ? Number(aq.carbon_monoxide.toFixed(0)) : null,
        aqi: typeof aq.european_aqi === 'number' ? Math.round(aq.european_aqi) : null,
        sourceName: 'Open-Meteo CAMS',
      };
    }

    const pressureMsl = Math.round(cur.pressure_msl ?? cur.surface_pressure ?? 1013);
    const fetchedAtUtc = new Date().toISOString();

    const data: PointWeatherData = {
      lat: rLat,
      lng: rLng,
      locationLabel,
      temperatureC: Number(cur.temperature_2m.toFixed(1)),
      apparentTemperatureC: Number((cur.apparent_temperature ?? cur.temperature_2m).toFixed(1)),
      humidityPct: Math.round(cur.relative_humidity_2m ?? 50),
      windSpeedKmh: Number((cur.wind_speed_10m ?? 0).toFixed(1)),
      windDirectionDeg: Math.round(cur.wind_direction_10m ?? 0),
      windGustsKmh: typeof cur.wind_gusts_10m === 'number' ? Number(cur.wind_gusts_10m.toFixed(1)) : null,
      pressureMslHpa: pressureMsl,
      pressureHpa: Math.round(cur.surface_pressure ?? pressureMsl),
      precipitationMm: Number((cur.precipitation ?? 0).toFixed(1)),
      cloudCoverPct: Math.round(cur.cloud_cover ?? 0),
      visibilityKm:
        typeof cur.visibility === 'number' ? Number((cur.visibility / 1000).toFixed(1)) : null,
      uvIndex: Number(Number(uvVal).toFixed(1)),
      timezone: rawWeather.timezone ?? 'UTC',
      sunrise: rawWeather.daily?.sunrise?.[0] ?? null,
      sunset: rawWeather.daily?.sunset?.[0] ?? null,
      weatherCode: wmo,
      conditionTr: describeWmoCodeTr(wmo),
      hourly,
      airQuality,
      updatedAt: cur.time ?? fetchedAtUtc,
      fetchedAtUtc,
      sourceName: airQuality ? 'Open-Meteo + CAMS' : 'Open-Meteo',
      source: 'live',
    };

    setCached(cacheKey, data, 10 * 60_000);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(buildFallbackPointWeather(rLat, rLng, locationLabel));
  }
}
