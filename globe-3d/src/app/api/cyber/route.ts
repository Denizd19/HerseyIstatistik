import { NextResponse } from 'next/server';
import type { CyberThreatArc } from '@/services/types';

export const dynamic = 'force-dynamic';

const HUBS = [
  { country: 'ABD', lat: 38.9, lng: -77.0 },
  { country: 'Almanya', lat: 50.1, lng: 8.7 },
  { country: 'Türkiye', lat: 41.0, lng: 29.0 },
  { country: 'Rusya', lat: 55.7, lng: 37.6 },
  { country: 'Çin', lat: 31.2, lng: 121.5 },
  { country: 'Singapur', lat: 1.3, lng: 103.8 },
  { country: 'Brezilya', lat: -23.5, lng: -46.6 },
  { country: 'Birleşik Krallık', lat: 51.5, lng: -0.1 },
  { country: 'Japonya', lat: 35.7, lng: 139.7 },
  { country: 'Hindistan', lat: 19.1, lng: 72.9 },
];

const TYPES: CyberThreatArc['attackType'][] = [
  'DDoS L3/L4',
  'HTTP L7',
  'BGP Anomali',
  'Kesinti',
];

export async function GET() {
  const bucket = Math.floor(Date.now() / 6000);
  const items: CyberThreatArc[] = [];

  for (let i = 0; i < 12; i++) {
    const src = HUBS[(bucket + i * 3) % HUBS.length]!;
    const dst = HUBS[(bucket + i * 5 + 2) % HUBS.length]!;
    if (src.country === dst.country) continue;
    const type = TYPES[(bucket + i) % TYPES.length]!;
    const gbps = Math.round(80 + ((bucket * 17 + i * 91) % 620));
    const severity: CyberThreatArc['severity'] =
      gbps > 500 ? 'critical' : gbps > 280 ? 'high' : 'medium';

    items.push({
      id: `cyb-${bucket}-${i}`,
      attackType: type,
      sourceCountry: src.country,
      targetCountry: dst.country,
      startLat: src.lat,
      startLng: src.lng,
      endLat: dst.lat,
      endLng: dst.lng,
      gbps,
      severity,
      timestamp: Date.now() - i * 4000,
    });
  }

  return NextResponse.json({
    source: 'fallback',
    updatedAt: Date.now(),
    items,
  });
}
