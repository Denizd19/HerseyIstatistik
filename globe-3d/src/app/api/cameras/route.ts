import { NextResponse } from 'next/server';
import { getCached, setCached } from '@/lib/serverCache';
import type { LayerSourceMode, LiveWebcamItem } from '@/services/types';
import { PUBLIC_WEBCAMS } from '@/services/webcamService';

export const dynamic = 'force-dynamic';

const CACHE_KEY = 'cameras:hls:v1';
const CACHE_TTL_MS = 15 * 60_000;

interface WindyWebcamResponse {
  webcams?: Array<{
    webcamId?: number;
    title?: string;
    location?: { city?: string; country?: string; latitude?: number; longitude?: number };
    player?: { live?: string; day?: string };
    urls?: { detail?: string };
  }>;
}

export async function GET() {
  const cached = getCached<{ source: LayerSourceMode; items: LiveWebcamItem[] }>(CACHE_KEY);
  if (cached) {
    return NextResponse.json({ ...cached.data, source: 'cache' as LayerSourceMode });
  }

  const windyKey = process.env.WINDY_WEBCAMS_API_KEY;
  if (windyKey) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(
        'https://api.windy.com/webcams/api/v3/webcams?limit=12&include=location,player,urls',
        {
          signal: ctrl.signal,
          headers: { 'x-windy-api-key': windyKey, Accept: 'application/json' },
          cache: 'no-store',
        }
      );
      if (!res.ok) throw new Error(`Windy HTTP ${res.status}`);
      const raw = (await res.json()) as WindyWebcamResponse;
      const windyItems: LiveWebcamItem[] = (raw.webcams ?? [])
        .filter(
          (w) =>
            w.location?.latitude != null &&
            w.location?.longitude != null &&
            typeof w.player?.live === 'string' &&
            w.player.live.includes('.m3u8')
        )
        .map((w) => ({
          id: `windy-${w.webcamId}`,
          title: w.title ?? 'Canlı Kamera',
          city: w.location?.city ?? 'Bilinmiyor',
          country: w.location?.country ?? '',
          category: 'Sehir',
          lat: Number(w.location!.latitude),
          lng: Number(w.location!.longitude),
          streamUrl: w.player!.live!,
          sourceUrl: w.urls?.detail ?? 'https://www.windy.com',
          provider: 'Windy Webcams',
        }));

      if (windyItems.length > 0) {
        const merged = [...windyItems, ...PUBLIC_WEBCAMS];
        setCached(CACHE_KEY, { source: 'live', items: merged }, CACHE_TTL_MS);
        return NextResponse.json({ source: 'live', items: merged });
      }
    } catch {
      // Fall back to curated public HLS streams
    } finally {
      clearTimeout(timer);
    }
  }

  return NextResponse.json({
    source: 'fallback' as LayerSourceMode,
    items: PUBLIC_WEBCAMS,
  });
}
