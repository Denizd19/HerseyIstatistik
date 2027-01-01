import { NextResponse } from 'next/server';
import { getServerCameraById, registerServerCameras } from '@/lib/cameraCatalog';

export const dynamic = 'force-dynamic';

async function refreshWindyPreviewUrl(cameraId: string): Promise<string | null> {
  const key = process.env.WINDY_API_KEY || process.env.WINDY_WEBCAMS_API_KEY;
  if (!key || !cameraId.startsWith('windy-')) return null;
  const webcamId = cameraId.slice('windy-'.length);
  if (!/^\d+$/.test(webcamId)) return null;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.windy.com/webcams/api/v3/webcams/${webcamId}?include=images`,
      {
        signal: ctrl.signal,
        headers: { 'x-windy-api-key': key, Accept: 'application/json' },
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { images?: { current?: { preview?: string } } };
    return json.images?.current?.preview ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Secure server-side camera frame proxy.
 * Resolves ONLY registered server camera IDs — never accepts arbitrary URLs.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Kamera kimliği (id) gerekli.' }, { status: 400 });
  }

  const cam = getServerCameraById(id);
  if (!cam) {
    return NextResponse.json({ error: 'Kayıtlı kamera bulunamadı.' }, { status: 404 });
  }

  const targetUrl = cam.previewUrl || (cam.streamType === 'still' ? cam.streamUrl : '');
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return NextResponse.json({ error: 'Bu kamera için anlık kare URL bulunmuyor.' }, { status: 404 });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    let res = await fetch(targetUrl, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'HerSeyIstatistik/1.0',
        Accept: 'image/jpeg,image/png,image/webp,image/*,*/*;q=0.8',
      },
      cache: 'no-store',
    });

    // Windy Webcams v3 tokens expire every ~10 minutes (HTTP 401/403) — auto-refresh once
    if ((res.status === 401 || res.status === 403) && cam.id.startsWith('windy-')) {
      const freshUrl = await refreshWindyPreviewUrl(cam.id);
      if (freshUrl && /^https?:\/\//i.test(freshUrl)) {
        registerServerCameras([{ ...cam, previewUrl: freshUrl, streamUrl: freshUrl }]);
        res = await fetch(freshUrl, {
          signal: ctrl.signal,
          headers: {
            'User-Agent': 'HerSeyIstatistik/1.0',
            Accept: 'image/jpeg,image/png,image/webp,image/*,*/*;q=0.8',
          },
          cache: 'no-store',
        });
      }
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Kamera kaynağı HTTP ${res.status} döndü.` },
        { status: 502 }
      );
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      return NextResponse.json(
        { error: 'Kamera kaynağı geçerli bir görüntü (image/*) döndürmedi.' },
        { status: 502 }
      );
    }

    const bytes = await res.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > 6 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'Kamera görüntüsü geçersiz veya boyut sınırını (6 MB) aşıyor.' },
        { status: 502 }
      );
    }

    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
        'X-Camera-Provider': cam.provider,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Kamera görüntüsü zaman aşımına uğradı.' },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }
}
