import { NextResponse } from 'next/server';
import {
  clampRadarTileCoords,
  isValidRainViewerPath,
  RAINVIEWER_MAX_ZOOM,
  TRANSPARENT_1X1_PNG_BYTES,
} from '@/lib/radarUtils';
import { getCached, setCached } from '@/lib/serverCache';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const TILE_CACHE_TTL_MS = 10 * 60_000; // 10 minutes
const RAINVIEWER_TILE_HOST = 'https://tilecache.rainviewer.com';

function emptyTileResponse(reason: string): NextResponse {
  return new NextResponse(TRANSPARENT_1X1_PNG_BYTES, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=60',
      'X-Radar-Tile-Status': reason,
    },
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') ?? '';
  const rawZ = Number(searchParams.get('z'));
  const rawX = Number(searchParams.get('x'));
  const rawY = Number(searchParams.get('y'));

  // Strict SSRF protection: only accept verified RainViewer /v2/radar/<ts> paths
  if (!isValidRainViewerPath(path)) {
    return NextResponse.json(
      { error: 'Geçersiz radar path parametresi.' },
      { status: 400 }
    );
  }

  const coords = clampRadarTileCoords(rawZ, rawX, rawY, RAINVIEWER_MAX_ZOOM);
  if (!coords) {
    return NextResponse.json(
      { error: 'Geçersiz karo koordinatı (z/x/y).' },
      { status: 400 }
    );
  }

  const cacheKey = `radar:tile:v2:${path}:${coords.z}:${coords.x}:${coords.y}`;
  const hit = getCached<Uint8Array>(cacheKey);
  if (hit) {
    return new NextResponse(new Uint8Array(hit.data), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=600',
        'X-Radar-Tile-Status': 'cache',
        'X-Radar-Native-Zoom': String(coords.z),
      },
    });
  }

  // Always use 256px tiles with color scheme 2 (Universal Blue) and smooth+snow (1_1)
  const upstreamUrl = `${RAINVIEWER_TILE_HOST}${path}/256/${coords.z}/${coords.x}/${coords.y}/2/1_1.png`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const upstream = await fetch(upstreamUrl, {
      signal: ctrl.signal,
      headers: { Accept: 'image/png' },
    });

    if (!upstream.ok) {
      return emptyTileResponse(`upstream-${upstream.status}`);
    }

    const buf = new Uint8Array(await upstream.arrayBuffer());
    if (buf.byteLength < 60) {
      return emptyTileResponse('empty-body');
    }

    setCached(cacheKey, buf, TILE_CACHE_TTL_MS);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=600',
        'X-Radar-Tile-Status': 'live',
        'X-Radar-Native-Zoom': String(coords.z),
      },
    });
  } catch {
    return emptyTileResponse('timeout-or-error');
  } finally {
    clearTimeout(timer);
  }
}
