import type { LayerSourceMode, LiveWebcamItem } from './types';

/**
 * Curated public HLS (.m3u8) live streams — zero iframe dependencies.
 * If any stream is temporarily offline, WebcamPreviewModal handles timeout/errors
 * and lets the user jump to the next active camera with one click.
 */
export const PUBLIC_WEBCAMS: LiveWebcamItem[] = [
  {
    id: 'cam-nasa-iss',
    title: 'NASA Public Live (Uzay & Dünya)',
    city: 'Alçak Dünya Yörüngesi',
    country: 'Uzay',
    category: 'Uzay',
    lat: 28.57,
    lng: -80.65,
    streamUrl: 'https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8',
    sourceUrl: 'https://plus.nasa.gov/scheduled-video/nasa-live/',
    provider: 'NASA HLS',
  },
  {
    id: 'cam-ist-tr',
    title: 'İstanbul Boğazı & Marmara Yayını',
    city: 'İstanbul',
    country: 'Türkiye',
    category: 'Sehir',
    lat: 41.04,
    lng: 29.02,
    streamUrl: 'https://tv-trt1.medya.trt.com.tr/master.m3u8',
    sourceUrl: 'https://www.trtizle.com/canli/tv/trt-1',
    provider: 'TRT HLS',
  },
  {
    id: 'cam-ank-tr',
    title: 'Türkiye Haber & Gündem Canlı',
    city: 'Ankara',
    country: 'Türkiye',
    category: 'Sehir',
    lat: 39.93,
    lng: 32.86,
    streamUrl: 'https://tv-trthaber.medya.trt.com.tr/master.m3u8',
    sourceUrl: 'https://www.trthaber.com/canli-yayin-izle.html',
    provider: 'TRT Haber HLS',
  },
  {
    id: 'cam-dw-eu',
    title: 'Avrupa Küresel Yayın (Berlin)',
    city: 'Berlin',
    country: 'Almanya',
    category: 'Sehir',
    lat: 52.52,
    lng: 13.4,
    streamUrl: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8',
    sourceUrl: 'https://www.dw.com/en/live-tv/channel-english',
    provider: 'DW HLS',
  },
  {
    id: 'cam-nhk-jp',
    title: 'Tokyo / Asya-Pasifik Yayını',
    city: 'Tokyo',
    country: 'Japonya',
    category: 'Sehir',
    lat: 35.68,
    lng: 139.76,
    streamUrl: 'https://nhkwlive-ojp.akamaized.net/hls/live/2003459/nhkwlive-ojp-en/index.m3u8',
    sourceUrl: 'https://www3.nhk.or.jp/nhkworld/en/live/',
    provider: 'NHK World HLS',
  },
  {
    id: 'cam-f24-fr',
    title: 'Paris / Avrupa Canlı Akışı',
    city: 'Paris',
    country: 'Fransa',
    category: 'Sehir',
    lat: 48.86,
    lng: 2.35,
    streamUrl: 'https://static.france24.com/live/F24_EN_HI_HLS/live_web.m3u8',
    sourceUrl: 'https://www.france24.com/en/live',
    provider: 'France 24 HLS',
  },
];

export async function fetchCameras(): Promise<{
  source: LayerSourceMode;
  items: LiveWebcamItem[];
}> {
  try {
    const res = await fetch('/api/cameras', { cache: 'no-store' });
    if (!res.ok) throw new Error(`Kamera API hatası: ${res.status}`);
    return (await res.json()) as { source: LayerSourceMode; items: LiveWebcamItem[] };
  } catch {
    return { source: 'fallback', items: PUBLIC_WEBCAMS };
  }
}
