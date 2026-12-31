import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type {
  CityDetailPayload,
  CityInfo,
  EarthquakeEvent,
  FlightTrack,
  GeopoliticalNewsItem,
  LiveWebcamItem,
  PointWeatherData,
  PointWeatherHourlyPoint,
} from '@/services/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DETAIL_TTL_MS = 8 * 60_000;
const FLIGHT_RADIUS_KM = 150;
const QUAKE_RADIUS_KM = 300;
const CAMERA_RADIUS_KM = 150;

let catalogCache: CityInfo[] | null = null;

function getCatalog(): CityInfo[] {
  if (!catalogCache) {
    const file = path.join(process.cwd(), 'public', 'data', 'cities.json');
    catalogCache = JSON.parse(readFileSync(file, 'utf8')) as CityInfo[];
  }
  return catalogCache;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function findCity(
  id: string | null,
  lat: number | null,
  lng: number | null
): CityInfo | null {
  const catalog = getCatalog();
  if (id) {
    const hit = catalog.find((c) => c.id === id);
    if (hit) return hit;
  }
  if (lat != null && lng != null) {
    let best: CityInfo | null = null;
    let bestKm = Infinity;
    for (const c of catalog) {
      const d = haversineKm(lat, lng, c.lat, c.lng);
      if (d < bestKm) {
        bestKm = d;
        best = c;
      }
    }
    if (best && bestKm <= 120) return best;
  }
  return null;
}

interface OmForecast {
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
    precipitation_probability?: number[];
    uv_index?: number[];
  };
  daily?: { sunrise?: string[]; sunset?: string[] };
}

interface OmAq {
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

async function fetchPointWeather(
  city: CityInfo
): Promise<PointWeatherData | null> {
  const rLat = Number(city.lat.toFixed(2));
  const rLng = Number(city.lng.toFixed(2));
  const label = `${city.name}, ${city.countryName}`;
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${rLat}&longitude=${rLng}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover,visibility,weather_code` +
    `&hourly=temperature_2m,precipitation_probability,uv_index&forecast_days=1&timezone=auto`;
  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${rLat}&longitude=${rLng}` +
    `&current=pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,european_aqi`;

  const [rawW, rawAq] = await Promise.all([
    fetchJsonWithTimeout<OmForecast>(weatherUrl, 6000),
    fetchJsonWithTimeout<OmAq>(aqUrl, 5000).catch(() => null),
  ]);
  const cur = rawW.current;
  if (!cur || typeof cur.temperature_2m !== 'number') return null;

  const times = rawW.hourly?.time ?? [];
  const temps = rawW.hourly?.temperature_2m ?? [];
  const precip = rawW.hourly?.precipitation_probability ?? [];
  const uvArr = rawW.hourly?.uv_index ?? [];
  const localHourMatch = /T(\d{2}):/.exec(cur.time ?? '');
  const localHour = localHourMatch ? Number(localHourMatch[1]) : 12;
  const uvIndex = Number((uvArr[localHour] ?? uvArr[12] ?? uvArr[0] ?? 0).toFixed(1));
  const hourly: PointWeatherHourlyPoint[] = [];
  for (let i = 0; i < Math.min(times.length, 24); i++) {
    const hh = /T(\d{2}:\d{2})/.exec(times[i] ?? '')?.[1] ?? `${String(i).padStart(2, '0')}:00`;
    if (typeof temps[i] === 'number') {
      hourly.push({
        hour: hh,
        tempC: Number(temps[i]!.toFixed(1)),
        pressureHpa: Math.round(cur.pressure_msl ?? cur.surface_pressure ?? 1013),
        uvIndex: Number((uvArr[i] ?? 0).toFixed(1)),
        precipProbPct: Math.round(precip[i] ?? 0),
      });
    }
  }

  const aq = rawAq?.current;
  const pressureMsl = Math.round(cur.pressure_msl ?? cur.surface_pressure ?? 1013);
  const fetchedAtUtc = new Date().toISOString();
  const wmo = Number(cur.weather_code ?? 0);

  return {
    lat: rLat,
    lng: rLng,
    locationLabel: label,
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
    visibilityKm: typeof cur.visibility === 'number' ? Number((cur.visibility / 1000).toFixed(1)) : null,
    uvIndex,
    timezone: rawW.timezone ?? city.timezone,
    sunrise: rawW.daily?.sunrise?.[0] ?? null,
    sunset: rawW.daily?.sunset?.[0] ?? null,
    weatherCode: wmo,
    conditionTr: describeWmoCodeTr(wmo),
    hourly,
    airQuality: aq
      ? {
          pm25: typeof aq.pm2_5 === 'number' ? Number(aq.pm2_5.toFixed(1)) : null,
          pm10: typeof aq.pm10 === 'number' ? Number(aq.pm10.toFixed(1)) : null,
          o3: typeof aq.ozone === 'number' ? Number(aq.ozone.toFixed(1)) : null,
          no2: typeof aq.nitrogen_dioxide === 'number' ? Number(aq.nitrogen_dioxide.toFixed(1)) : null,
          so2: typeof aq.sulphur_dioxide === 'number' ? Number(aq.sulphur_dioxide.toFixed(1)) : null,
          co: typeof aq.carbon_monoxide === 'number' ? Number(aq.carbon_monoxide.toFixed(0)) : null,
          aqi: typeof aq.european_aqi === 'number' ? Math.round(aq.european_aqi) : null,
          sourceName: 'Open-Meteo CAMS',
        }
      : null,
    updatedAt: cur.time ?? fetchedAtUtc,
    fetchedAtUtc,
    sourceName: 'Open-Meteo',
    source: 'live',
  };
}

async function fetchElevation(city: CityInfo): Promise<number | null> {
  try {
    const data = await fetchJsonWithTimeout<{ elevation?: number[] }>(
      `https://api.open-meteo.com/v1/elevation?latitude=${city.lat}&longitude=${city.lng}`,
      4000
    );
    const v = data.elevation?.[0];
    return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null;
  } catch {
    return null;
  }
}

function localTimeFor(city: CityInfo): string | null {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: city.timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return null;
  }
}

async function selfGet<T>(origin: string, apiPath: string, timeoutMs = 9000): Promise<T | null> {
  try {
    const res = await fetch(`${origin}${apiPath}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchNearbyFlights(
  origin: string,
  city: CityInfo
): Promise<{ count: number; top: CityDetailPayload['nearby']['flights'] }> {
  const data = await selfGet<{ items?: FlightTrack[] }>(
    origin,
    `/api/flights?lat=${city.lat.toFixed(2)}&lng=${city.lng.toFixed(2)}&dist=${Math.round(FLIGHT_RADIUS_KM / 1.852)}`
  );
  const items = data?.items ?? [];
  const withDist = items
    .map((f) => ({
      id: f.id,
      callsign: f.callsign,
      lat: f.lat,
      lng: f.lng,
      altitudeM: f.altitudeM,
      velocityMs: f.velocityMs,
      headingDeg: f.headingDeg,
      distanceKm: haversineKm(city.lat, city.lng, f.lat, f.lng),
    }))
    .filter((f) => f.distanceKm <= FLIGHT_RADIUS_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm);
  return { count: withDist.length, top: withDist.slice(0, 3) };
}

async function fetchNearbyQuakes(
  origin: string,
  city: CityInfo
): Promise<EarthquakeEvent[]> {
  const data = await selfGet<{ items?: EarthquakeEvent[] }>(
    origin,
    '/api/earthquakes?feed=all_week',
    12_000
  );
  return (data?.items ?? [])
    .map((e) => ({ e, d: haversineKm(city.lat, city.lng, e.lat, e.lng) }))
    .filter((x) => x.d <= QUAKE_RADIUS_KM)
    .sort((a, b) => b.e.time - a.e.time)
    .slice(0, 5)
    .map((x) => x.e);
}

async function fetchCityCameras(
  origin: string,
  city: CityInfo
): Promise<LiveWebcamItem[]> {
  const data = await selfGet<{ items?: LiveWebcamItem[] }>(origin, '/api/cameras', 12_000);
  const items = data?.items ?? [];
  const sameCountry = items.filter(
    (c) =>
      c.countryName === city.countryName ||
      c.city.toLocaleLowerCase('tr-TR') === city.name.toLocaleLowerCase('tr-TR')
  );
  const nearby = items
    .map((c) => ({ c, d: haversineKm(city.lat, city.lng, c.lat, c.lng) }))
    .filter((x) => x.d <= CAMERA_RADIUS_KM)
    .map((x) => x.c);
  const merged = new Map<string, LiveWebcamItem>();
  for (const c of [...sameCountry, ...nearby]) merged.set(c.id, c);
  return Array.from(merged.values()).slice(0, 6);
}

async function fetchCityNews(
  origin: string,
  city: CityInfo
): Promise<GeopoliticalNewsItem[]> {
  const data = await selfGet<{ items?: GeopoliticalNewsItem[] }>(
    origin,
    `/api/news?countryIso3=${city.countryIso3}`
  );
  return (data?.items ?? []).slice(0, 5);
}

async function fetchWikiSummary(
  city: CityInfo
): Promise<CityDetailPayload['wikipedia']> {
  for (const lang of ['tr', 'en'] as const) {
    try {
      const title = lang === 'tr' ? city.name : city.asciiName || city.name;
      const data = await fetchJsonWithTimeout<{
        title?: string;
        extract?: string;
        thumbnail?: { source?: string };
      }>(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        4000
      );
      if (data?.extract) {
        return {
          title: data.title ?? title,
          extract: data.extract.slice(0, 600),
          thumbnailUrl: data.thumbnail?.source ?? null,
        };
      }
    } catch {
      // try next language
    }
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id')?.trim() || null;
  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const parsedLat = latParam != null && latParam !== '' ? Number(latParam) : null;
  const parsedLng = lngParam != null && lngParam !== '' ? Number(lngParam) : null;
  const lat = parsedLat != null && Number.isFinite(parsedLat) ? parsedLat : null;
  const lng = parsedLng != null && Number.isFinite(parsedLng) ? parsedLng : null;

  const city = findCity(id, lat, lng);
  if (!city) {
    return NextResponse.json({ error: 'Şehir bulunamadı' }, { status: 404 });
  }

  const cacheKey = `cities:detail:v1:${city.id}`;
  const cached = getCached<CityDetailPayload>(cacheKey);
  if (cached) {
    return NextResponse.json({
      ...cached.data,
      localTime: localTimeFor(city),
      source: 'cache' as const,
    });
  }

  const origin = new URL(request.url).origin;

  const [weather, elevationM, flightsRes, earthquakes, cameras, news, wikipedia] =
    await Promise.all([
      fetchPointWeather(city).catch(() => null),
      fetchElevation(city),
      fetchNearbyFlights(origin, city).catch(() => ({ count: 0, top: [] })),
      fetchNearbyQuakes(origin, city).catch(() => [] as EarthquakeEvent[]),
      fetchCityCameras(origin, city).catch(() => [] as LiveWebcamItem[]),
      fetchCityNews(origin, city).catch(() => [] as GeopoliticalNewsItem[]),
      fetchWikiSummary(city).catch(() => null),
    ]);

  const payload: CityDetailPayload = {
    city,
    elevationM,
    localTime: localTimeFor(city),
    weather,
    nearby: {
      flightCount: flightsRes.count,
      flights: flightsRes.top,
      earthquakes,
      cameras,
      news,
    },
    wikipedia,
    source: weather ? 'live' : 'fallback',
    updatedAt: Date.now(),
  };

  setCached(cacheKey, payload, weather ? DETAIL_TTL_MS : 60_000);
  return NextResponse.json(payload);
}
