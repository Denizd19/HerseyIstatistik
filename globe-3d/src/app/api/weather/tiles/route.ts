import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const OWM_ALLOWED_LAYERS = new Set([
  'clouds_new',
  'precipitation_new',
  'temp_new',
  'wind_new',
  'pressure_new',
]);

const NOAA_ALLOWED_LAYERS = new Set([
  'global_longwave_imagery_mosaic',
  'conus_base_reflectivity_mosaic',
]);

function getUtcDateOffset(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

async function fetchImageWithTimeout(url: string, timeoutMs = 7000): Promise<Response | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'image/png,image/*;q=0.8' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('image')) return null;
    return res;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const owmKey = process.env.OWM_API_KEY || '';

  // Status endpoint for checking OWM availability without exposing server key
  if (searchParams.get('status') === '1') {
    return NextResponse.json({
      owmAvailable: Boolean(owmKey),
      owmLayers: Array.from(OWM_ALLOWED_LAYERS),
      noaaLayers: Array.from(NOAA_ALLOWED_LAYERS),
    });
  }

  const provider = searchParams.get('provider') || 'gibs';

  // 1) Optional OpenWeatherMap Weather Maps 1.0 tile proxy
  if (provider === 'owm') {
    if (!owmKey) {
      return NextResponse.json({ error: 'OWM API key not configured' }, { status: 503 });
    }
    const layer = searchParams.get('layer') || 'clouds_new';
    const z = Number(searchParams.get('z') ?? '2');
    const x = Number(searchParams.get('x') ?? '0');
    const y = Number(searchParams.get('y') ?? '0');

    const maxTile = 2 ** z;
    if (
      !OWM_ALLOWED_LAYERS.has(layer) ||
      !Number.isInteger(z) ||
      z < 0 ||
      z > 7 ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= maxTile ||
      y >= maxTile
    ) {
      return NextResponse.json({ error: 'Invalid OWM tile parameters' }, { status: 400 });
    }

    const url = `https://tile.openweathermap.org/map/${layer}/${z}/${x}/${y}.png?appid=${encodeURIComponent(owmKey)}`;
    const imgRes = await fetchImageWithTimeout(url, 6000);
    if (!imgRes) {
      return NextResponse.json({ error: 'OWM tile unavailable' }, { status: 502 });
    }

    const buf = await imgRes.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=600',
        'X-Weather-Source': 'owm',
      },
    });
  }

  // 2) NOAA nowCOAST WMS (global_longwave_imagery_mosaic / conus_base_reflectivity_mosaic)
  if (provider === 'noaa') {
    const rawLayer = searchParams.get('layer') || 'global_longwave_imagery_mosaic';
    const layer = NOAA_ALLOWED_LAYERS.has(rawLayer)
      ? rawLayer
      : 'global_longwave_imagery_mosaic';
    const servicePath =
      layer === 'conus_base_reflectivity_mosaic'
        ? 'observations/weather_radar/ows'
        : 'observations/satellite/ows';

    const noaaUrl =
      `https://nowcoast.noaa.gov/geoserver/${servicePath}` +
      `?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layer}` +
      `&STYLES=&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=1024&HEIGHT=512&FORMAT=image/png&TRANSPARENT=true`;

    const imgRes = await fetchImageWithTimeout(noaaUrl, 8500);
    if (!imgRes) {
      return NextResponse.json({ error: 'NOAA nowCOAST WMS unavailable' }, { status: 502 });
    }

    const buf = await imgRes.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=600',
        'X-Weather-Source': 'noaa',
      },
    });
  }

  // 3) NASA GIBS WMS (keyless global cloud fraction / VIIRS NOAA-20; MODIS Terra retired Dec 1, 2026)
  const rawDate = searchParams.get('date');
  const validDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
  const candidateDates = validDate
    ? [validDate]
    : [getUtcDateOffset(1), getUtcDateOffset(2), getUtcDateOffset(3)];

  const gibsLayers = [
    'MODIS_Aqua_Cloud_Fraction_Day',
    'VIIRS_NOAA20_CorrectedReflectance_TrueColor',
  ];

  for (const date of candidateDates) {
    for (const gibsLayer of gibsLayers) {
      const gibsUrl =
        `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi` +
        `?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${gibsLayer}` +
        `&STYLES=&FORMAT=image/png&TRANSPARENT=true&WIDTH=1024&HEIGHT=512&CRS=EPSG:4326&BBOX=-90,-180,90,180&TIME=${date}`;

      const imgRes = await fetchImageWithTimeout(gibsUrl, 7500);
      if (imgRes) {
        const buf = await imgRes.arrayBuffer();
        if (buf.byteLength > 1200) {
          return new NextResponse(buf, {
            status: 200,
            headers: {
              'Content-Type': 'image/png',
              'Cache-Control': 'public, max-age=1800',
              'X-Weather-Source': 'gibs',
            },
          });
        }
      }
    }
  }

  return NextResponse.json({ error: 'NASA GIBS imagery unavailable' }, { status: 502 });
}
