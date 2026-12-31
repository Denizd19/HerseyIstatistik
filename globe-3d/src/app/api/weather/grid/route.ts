import { NextResponse } from 'next/server';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';

export const dynamic = 'force-dynamic';

export interface GlobalWeatherGridPayload {
  cols: number;
  rows: number;
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
  /** Eastward wind component (m/s) */
  u: number[];
  /** Northward wind component (m/s) */
  v: number[];
  /** 2m surface temperature (°C) */
  tempC: number[];
  /** Surface pressure (hPa) */
  pressureHpa: number[];
}

const COLS = 12; // -165 to +165 step 30°
const ROWS = 6;  // -75 to +75 step 30°
const LAT_MIN = -75;
const LAT_MAX = 75;
const LNG_MIN = -165;
const LNG_MAX = 165;

const CACHE_KEY = 'weather:grid:v1';
const CACHE_TTL_MS = 30 * 60_000;

interface OpenMeteoBatchItem {
  current?: {
    temperature_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    surface_pressure?: number;
  };
}

function buildSyntheticAtmosphereGrid(): GlobalWeatherGridPayload {
  const u: number[] = [];
  const v: number[] = [];
  const tempC: number[] = [];
  const pressureHpa: number[] = [];

  for (let r = 0; r < ROWS; r++) {
    const lat = LAT_MIN + (r / (ROWS - 1)) * (LAT_MAX - LAT_MIN);
    const latRad = (lat * Math.PI) / 180;
    const absLat = Math.abs(lat);

    for (let c = 0; c < COLS; c++) {
      const lng = LNG_MIN + (c / (COLS - 1)) * (LNG_MAX - LNG_MIN);
      const lngRad = (lng * Math.PI) / 180;

      // Global atmospheric circulation: Trade winds (easterlies) in tropics,
      // strong westerlies / jet stream in mid-latitudes, polar easterlies + Rossby eddies.
      let uVal = 0;
      if (absLat < 28) {
        uVal = -8.5 * Math.cos((absLat / 28) * (Math.PI / 2)) - 2.0;
      } else if (absLat < 62) {
        uVal = 13.5 * Math.sin(((absLat - 28) / 34) * Math.PI) + 3.0;
      } else {
        uVal = -5.5;
      }
      uVal += Math.sin(lngRad * 2 + latRad * 2) * 3.2;

      const vVal =
        Math.cos(lngRad * 3 - latRad) * 4.2 +
        (lat > 0 ? -1.4 : 1.4) * Math.sin(latRad * 2);

      // Realistic latitude-driven temperature + continental modulation
      const temp =
        29 -
        Math.pow(absLat / 90, 1.35) * 56 +
        Math.sin(lngRad * 2) * 4.5;

      // Subtropical high (~30°) & subpolar low (~60°) pressure belts
      const pressure =
        1013 +
        Math.cos(((absLat - 30) * Math.PI) / 30) * 9 -
        Math.exp(-Math.pow((absLat - 60) / 14, 2)) * 11 +
        Math.sin(lngRad * 2 + latRad) * 5;

      u.push(Number(uVal.toFixed(2)));
      v.push(Number(vVal.toFixed(2)));
      tempC.push(Number(temp.toFixed(1)));
      pressureHpa.push(Number(pressure.toFixed(1)));
    }
  }

  return {
    cols: COLS,
    rows: ROWS,
    latMin: LAT_MIN,
    latMax: LAT_MAX,
    lngMin: LNG_MIN,
    lngMax: LNG_MAX,
    u,
    v,
    tempC,
    pressureHpa,
  };
}

export async function GET() {
  const cached = getCached<GlobalWeatherGridPayload>(CACHE_KEY);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      updatedAt: cached.cachedAt,
      ...cached.data,
    });
  }

  const lats: number[] = [];
  const lngs: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    const lat = LAT_MIN + (r / (ROWS - 1)) * (LAT_MAX - LAT_MIN);
    for (let c = 0; c < COLS; c++) {
      const lng = LNG_MIN + (c / (COLS - 1)) * (LNG_MAX - LNG_MIN);
      lats.push(lat);
      lngs.push(lng);
    }
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lats.join(',')}&longitude=${lngs.join(',')}` +
    `&current=temperature_2m,wind_speed_10m,wind_direction_10m,surface_pressure&wind_speed_unit=ms`;

  try {
    const raw = await fetchJsonWithTimeout<OpenMeteoBatchItem[]>(url, 6500);
    if (!Array.isArray(raw) || raw.length !== lats.length) {
      throw new Error('Unexpected Open-Meteo grid response');
    }

    const fallback = buildSyntheticAtmosphereGrid();
    const u: number[] = [];
    const v: number[] = [];
    const tempC: number[] = [];
    const pressureHpa: number[] = [];

    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i]?.current;
      if (
        cur &&
        typeof cur.wind_speed_10m === 'number' &&
        typeof cur.wind_direction_10m === 'number'
      ) {
        // Meteorological wind direction is "coming from", so vector points to (dir + 180)
        const dirRad = (cur.wind_direction_10m * Math.PI) / 180;
        const speed = cur.wind_speed_10m;
        u.push(Number((-speed * Math.sin(dirRad)).toFixed(2)));
        v.push(Number((-speed * Math.cos(dirRad)).toFixed(2)));
      } else {
        u.push(fallback.u[i]!);
        v.push(fallback.v[i]!);
      }
      tempC.push(
        typeof cur?.temperature_2m === 'number'
          ? Number(cur.temperature_2m.toFixed(1))
          : fallback.tempC[i]!
      );
      pressureHpa.push(
        typeof cur?.surface_pressure === 'number'
          ? Number(cur.surface_pressure.toFixed(1))
          : fallback.pressureHpa[i]!
      );
    }

    const payload: GlobalWeatherGridPayload = {
      cols: COLS,
      rows: ROWS,
      latMin: LAT_MIN,
      latMax: LAT_MAX,
      lngMin: LNG_MIN,
      lngMax: LNG_MAX,
      u,
      v,
      tempC,
      pressureHpa,
    };

    setCached(CACHE_KEY, payload, CACHE_TTL_MS);
    return NextResponse.json({
      source: 'live',
      updatedAt: Date.now(),
      ...payload,
    });
  } catch {
    return NextResponse.json({
      source: 'fallback',
      updatedAt: Date.now(),
      ...buildSyntheticAtmosphereGrid(),
    });
  }
}
