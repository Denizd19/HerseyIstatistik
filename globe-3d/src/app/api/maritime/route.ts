import { NextResponse } from 'next/server';
import type { MaritimePort, MaritimeVessel } from '@/services/types';

export const dynamic = 'force-dynamic';

const MAJOR_PORTS: MaritimePort[] = [
  { id: 'port-ist', name: 'Ambarlı / İstanbul', country: 'Türkiye', lat: 40.97, lng: 28.69, annualTeuM: 3.4 },
  { id: 'port-mer', name: 'Mersin Limanı', country: 'Türkiye', lat: 36.79, lng: 34.63, annualTeuM: 2.0 },
  { id: 'port-rot', name: 'Rotterdam', country: 'Hollanda', lat: 51.92, lng: 4.48, annualTeuM: 14.4 },
  { id: 'port-sin', name: 'Singapur', country: 'Singapur', lat: 1.26, lng: 103.82, annualTeuM: 39.0 },
  { id: 'port-sha', name: 'Şanghay', country: 'Çin', lat: 31.23, lng: 121.49, annualTeuM: 49.1 },
  { id: 'port-dxb', name: 'Jebel Ali', country: 'BAE', lat: 25.01, lng: 55.06, annualTeuM: 14.5 },
  { id: 'port-suez', name: 'Port Said (Süveyş)', country: 'Mısır', lat: 31.26, lng: 32.30, annualTeuM: 4.3 },
  { id: 'port-lax', name: 'Los Angeles', country: 'ABD', lat: 33.74, lng: -118.27, annualTeuM: 9.9 },
  { id: 'port-nyc', name: 'New York / NJ', country: 'ABD', lat: 40.67, lng: -74.05, annualTeuM: 8.5 },
  { id: 'port-san', name: 'Santos', country: 'Brezilya', lat: -23.96, lng: -46.31, annualTeuM: 4.9 },
  { id: 'port-bus', name: 'Busan', country: 'Güney Kore', lat: 35.10, lng: 129.04, annualTeuM: 22.8 },
  { id: 'port-dur', name: 'Durban', country: 'Güney Afrika', lat: -29.87, lng: 31.02, annualTeuM: 2.7 },
];

interface ShippingLane {
  name: string;
  type: MaritimeVessel['vesselType'];
  flag: string;
  origin: string;
  dest: string;
  knots: number;
  waypoints: Array<[number, number]>;
  phase: number;
  cycleSec: number;
}

const LANES: ShippingLane[] = [
  { name: 'MSC ANADOLU', type: 'Konteyner', flag: 'TR', origin: 'İstanbul', dest: 'Rotterdam', knots: 19, waypoints: [[40.9, 28.7], [38.2, 24.4], [36.5, 14.2], [35.9, -5.6], [43.8, -9.8], [50.2, -1.8], [51.9, 4.4]], phase: 0.12, cycleSec: 5400 },
  { name: 'EVER GLOBE', type: 'Konteyner', flag: 'PA', origin: 'Şanghay', dest: 'Port Said', knots: 20, waypoints: [[31.2, 121.5], [22.1, 114.2], [1.3, 103.8], [5.8, 80.2], [12.8, 45.0], [29.9, 32.5]], phase: 0.45, cycleSec: 6400 },
  { name: 'MAERSK BOSPHORUS', type: 'Konteyner', flag: 'DK', origin: 'Mersin', dest: 'Jebel Ali', knots: 18, waypoints: [[36.7, 34.6], [31.3, 32.3], [21.5, 38.8], [12.6, 43.4], [22.5, 59.8], [25.0, 55.1]], phase: 0.68, cycleSec: 4600 },
  { name: 'CMA CGM ATLAS', type: 'Konteyner', flag: 'FR', origin: 'Rotterdam', dest: 'New York', knots: 21, waypoints: [[51.9, 4.5], [49.8, -6.2], [47.2, -32.0], [42.5, -58.0], [40.6, -74.0]], phase: 0.28, cycleSec: 4800 },
  { name: 'PACIFIC STAR', type: 'Tanker', flag: 'LR', origin: 'Busan', dest: 'Los Angeles', knots: 16, waypoints: [[35.1, 129.0], [36.5, 142.0], [41.0, 170.0], [38.0, -145.0], [33.7, -118.2]], phase: 0.54, cycleSec: 6800 },
  { name: 'QATARI LNG-7', type: 'LNG', flag: 'QA', origin: 'Ras Laffan', dest: 'Singapur', knots: 17, waypoints: [[25.9, 51.6], [26.2, 56.4], [18.5, 68.0], [6.0, 79.8], [1.3, 103.8]], phase: 0.19, cycleSec: 4900 },
  { name: 'CAPE HORIZON', type: 'Kargo', flag: 'GR', origin: 'Singapur', dest: 'Santos', knots: 15, waypoints: [[1.3, 103.8], [-12.0, 76.0], [-29.9, 31.0], [-34.6, 18.2], [-28.0, -14.0], [-23.9, -46.3]], phase: 0.72, cycleSec: 7200 },
  { name: 'EGE PIONEER', type: 'Tanker', flag: 'TR', origin: 'Novorossiysk', dest: 'İzmir', knots: 14, waypoints: [[44.7, 37.7], [42.4, 31.8], [41.1, 29.0], [39.8, 25.9], [38.4, 26.8]], phase: 0.36, cycleSec: 2800 },
  { name: 'ATLANTIC VOYAGER', type: 'Konteyner', flag: 'US', origin: 'New York', dest: 'Santos', knots: 19, waypoints: [[40.6, -74.0], [25.0, -68.0], [4.0, -45.0], [-12.0, -37.0], [-23.9, -46.3]], phase: 0.61, cycleSec: 5200 },
  { name: 'INDIAN TITAN', type: 'Tanker', flag: 'SA', origin: 'Jebel Ali', dest: 'Durban', knots: 15, waypoints: [[25.0, 55.1], [15.2, 54.4], [-2.0, 44.5], [-18.5, 39.2], [-29.8, 31.0]], phase: 0.83, cycleSec: 5100 },
  { name: 'PANAMA EXPRESS', type: 'Konteyner', flag: 'PA', origin: 'Los Angeles', dest: 'New York', knots: 20, waypoints: [[33.7, -118.2], [18.5, -104.5], [8.9, -79.5], [22.0, -74.0], [40.6, -74.0]], phase: 0.41, cycleSec: 4700 },
  { name: 'MALACCA GUARD', type: 'Kargo', flag: 'SG', origin: 'Singapur', dest: 'Şanghay', knots: 17, waypoints: [[1.3, 103.8], [9.5, 109.2], [19.2, 114.5], [31.2, 121.5]], phase: 0.08, cycleSec: 3900 },
];

function samplePolyline(pts: Array<[number, number]>, t: number): { lat: number; lng: number; heading: number } {
  const segCount = pts.length - 1;
  const scaled = Math.max(0, Math.min(0.9999, t)) * segCount;
  const i = Math.floor(scaled);
  const f = scaled - i;
  const a = pts[i]!;
  const b = pts[i + 1]!;
  const lat = a[0] + (b[0] - a[0]) * f;
  const lng = a[1] + (b[1] - a[1]) * f;
  const heading = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return { lat, lng, heading: (heading + 360) % 360 };
}

export async function GET() {
  const nowSec = Date.now() / 1000;
  const vessels: MaritimeVessel[] = LANES.map((lane, idx) => {
    const t = (nowSec / lane.cycleSec + lane.phase) % 1;
    const pos = samplePolyline(lane.waypoints, t);
    return {
      id: `ais-${idx}`,
      name: lane.name,
      vesselType: lane.type,
      lat: pos.lat,
      lng: pos.lng,
      headingDeg: pos.heading,
      speedKnots: lane.knots,
      originPort: lane.origin,
      destPort: lane.dest,
      flag: lane.flag,
    };
  });

  return NextResponse.json({
    source: 'fallback',
    updatedAt: Date.now(),
    vessels,
    ports: MAJOR_PORTS,
  });
}
