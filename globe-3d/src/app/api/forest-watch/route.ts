import { NextResponse } from 'next/server';
import { getCached, setCached } from '@/lib/serverCache';
import type { ForestHotspot } from '@/services/types';

export const dynamic = 'force-dynamic';

const FOREST_HOTSPOTS: ForestHotspot[] = [
  { id: 'fw-amz-1', region: 'Brezilya Amazon (Pará)', country: 'Brezilya', lat: -5.2, lng: -54.8, lossHa: 482000, fireConfidence: 92, baseYear: 2024 },
  { id: 'fw-amz-2', region: 'Mato Grosso Orman Sınırı', country: 'Brezilya', lat: -11.6, lng: -56.4, lossHa: 315000, fireConfidence: 88, baseYear: 2024 },
  { id: 'fw-amz-3', region: 'Loreto Havzası', country: 'Peru', lat: -4.1, lng: -73.2, lossHa: 148000, fireConfidence: 76, baseYear: 2024 },
  { id: 'fw-con-1', region: 'Kongo Havzası (Équateur)', country: 'Kongo DC', lat: -0.4, lng: 21.8, lossHa: 512000, fireConfidence: 84, baseYear: 2024 },
  { id: 'fw-con-2', region: 'Kasai Doğu Koridoru', country: 'Kongo DC', lat: -5.4, lng: 23.6, lossHa: 244000, fireConfidence: 80, baseYear: 2024 },
  { id: 'fw-bor-1', region: 'Kalimantan (Borneo)', country: 'Endonezya', lat: -1.1, lng: 113.8, lossHa: 268000, fireConfidence: 86, baseYear: 2024 },
  { id: 'fw-sum-1', region: 'Riau & Sumatra', country: 'Endonezya', lat: 0.5, lng: 101.6, lossHa: 192000, fireConfidence: 83, baseYear: 2024 },
  { id: 'fw-sib-1', region: 'Yakutistan Tayga', country: 'Rusya', lat: 63.2, lng: 129.4, lossHa: 640000, fireConfidence: 94, baseYear: 2024 },
  { id: 'fw-sib-2', region: 'Krasnoyarsk Boreal', country: 'Rusya', lat: 58.6, lng: 96.2, lossHa: 390000, fireConfidence: 89, baseYear: 2024 },
  { id: 'fw-can-1', region: 'Kuzey Alberta Boreal', country: 'Kanada', lat: 56.8, lng: -115.2, lossHa: 430000, fireConfidence: 91, baseYear: 2024 },
  { id: 'fw-tr-1', region: 'Muğla / Antalya Akdeniz', country: 'Türkiye', lat: 36.95, lng: 29.15, lossHa: 18500, fireConfidence: 79, baseYear: 2024 },
  { id: 'fw-med-1', region: 'Evia & Mora Yarımadası', country: 'Yunanistan', lat: 38.6, lng: 23.6, lossHa: 24000, fireConfidence: 77, baseYear: 2024 },
  { id: 'fw-chc-1', region: 'Gran Chaco', country: 'Paraguay', lat: -21.8, lng: -60.4, lossHa: 228000, fireConfidence: 85, baseYear: 2024 },
  { id: 'fw-bol-1', region: 'Santa Cruz Chiquitano', country: 'Bolivya', lat: -17.3, lng: -61.8, lossHa: 295000, fireConfidence: 90, baseYear: 2024 },
  { id: 'fw-aus-1', region: 'Queensland Okaliptüs', country: 'Avustralya', lat: -22.5, lng: 146.3, lossHa: 174000, fireConfidence: 82, baseYear: 2024 },
  { id: 'fw-mad-1', region: 'Doğu Madagaskar', country: 'Madagaskar', lat: -18.9, lng: 48.2, lossHa: 132000, fireConfidence: 78, baseYear: 2024 },
];

export async function GET() {
  const cacheKey = 'gfw:hotspots';
  const cached = getCached<ForestHotspot[]>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache',
      updatedAt: cached.cachedAt,
      items: cached.data,
    });
  }

  setCached(cacheKey, FOREST_HOTSPOTS, 60 * 60_000);
  return NextResponse.json({
    source: 'fallback',
    updatedAt: Date.now(),
    items: FOREST_HOTSPOTS,
  });
}
