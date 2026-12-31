import { NextResponse } from 'next/server';
import { cacheGet, cacheSet } from '@/lib/redisPubSub';
import type { LayerSourceMode } from '@/services/types';

export const dynamic = 'force-dynamic';

export type CloudflareRadarCategory =
  | 'ai'
  | 'annotations'
  | 'bgp'
  | 'bots'
  | 'ct'
  | 'cves'
  | 'geolocations'
  | 'http'
  | 'netflows'
  | 'deprecated';

interface RadarEndpointDef {
  category: CloudflareRadarCategory;
  labelTr: string;
  path: string;
  deprecated?: boolean;
  descriptionTr: string;
}

const ENDPOINT_MAP: Record<CloudflareRadarCategory, RadarEndpointDef> = {
  ai: {
    category: 'ai',
    labelTr: 'AI Inference & Bots',
    path: '/ai/bots/summary/user_agent?dateRange=1d',
    descriptionTr: 'AI bot ve markdown/inference trafik özeti',
  },
  annotations: {
    category: 'annotations',
    labelTr: 'Ağ Kesinti Notları',
    path: '/annotations/outages?limit=6&dateRange=7d',
    descriptionTr: 'Doğrulanmış küresel internet kesinti kayıtları',
  },
  bgp: {
    category: 'bgp',
    labelTr: 'BGP Rotalama',
    path: '/bgp/top/ases?limit=6&dateRange=1d',
    descriptionTr: 'BGP rota duyuru ve anomali lider AS listesi',
  },
  bots: {
    category: 'bots',
    labelTr: 'Bot & Crawler',
    path: '/bots/summary?dateRange=1d',
    descriptionTr: 'Doğrulanmış bot ve tarayıcı trafik dağılımı',
  },
  ct: {
    category: 'ct',
    labelTr: 'Certificate Transparency',
    path: '/ct/summary/validation_level?dateRange=7d',
    descriptionTr: 'Sertifika şeffaflığı (CT) doğrulama seviyeleri',
  },
  cves: {
    category: 'cves',
    labelTr: 'CVE & Zafiyetler',
    path: '/attacks/layer7/top/attacks?limit=5&dateRange=1d',
    descriptionTr: 'Aktif L7 saldırı ve zafiyet vektörleri',
  },
  geolocations: {
    category: 'geolocations',
    labelTr: 'Coğrafi Trafik',
    path: '/http/top/locations?limit=6&dateRange=1d',
    descriptionTr: 'Ülkelere göre küresel HTTP trafik payı',
  },
  http: {
    category: 'http',
    labelTr: 'HTTP Protokolü',
    path: '/http/summary/http_protocol?dateRange=1d',
    descriptionTr: 'HTTP/1.1, HTTP/2 ve HTTP/3 küresel dağılımı',
  },
  netflows: {
    category: 'netflows',
    labelTr: 'NetFlows (Top ASes)',
    path: '/netflows/top/ases?limit=6&dateRange=1d',
    descriptionTr: 'Küresel NetFlows en yoğun otonom sistemler (top/ases)',
  },
  deprecated: {
    category: 'deprecated',
    labelTr: 'İzole Legacy / Deprecated',
    path: '/leaked_credential_checks/summary/bot_class?dateRange=7d',
    deprecated: true,
    descriptionTr: 'İzole edilmiş DNS / HTTP / leaked_credential_checks özet uç noktası',
  },
};

const VALID_CATEGORIES = new Set<string>(Object.keys(ENDPOINT_MAP));

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawCat = searchParams.get('category') ?? 'netflows';
  const category: CloudflareRadarCategory = VALID_CATEGORIES.has(rawCat)
    ? (rawCat as CloudflareRadarCategory)
    : 'netflows';
  const def = ENDPOINT_MAP[category];

  const cacheKey = `cf-radar:${category}`;
  const cached = await cacheGet<{ summary: unknown; note: string }>(cacheKey);
  if (cached) {
    return NextResponse.json({
      source: 'cache' as LayerSourceMode,
      category,
      labelTr: def.labelTr,
      deprecated: Boolean(def.deprecated),
      descriptionTr: def.descriptionTr,
      updatedAt: cached.storedAt,
      note: cached.data.note,
      summary: cached.data.summary,
    });
  }

  const token = process.env.CLOUDFLARE_RADAR_TOKEN || process.env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    return NextResponse.json({
      source: 'fallback' as LayerSourceMode,
      category,
      labelTr: def.labelTr,
      deprecated: Boolean(def.deprecated),
      descriptionTr: def.descriptionTr,
      updatedAt: Date.now(),
      note: 'CLOUDFLARE_RADAR_TOKEN tanımlı değil — sahte veri üretilmedi (x-api-token / Bearer gerekli).',
      summary: null,
      availableCategories: Object.values(ENDPOINT_MAP).map((e) => ({
        category: e.category,
        labelTr: e.labelTr,
        deprecated: Boolean(e.deprecated),
      })),
    });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/radar${def.path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-api-token': token,
        Accept: 'application/json',
      },
      signal: ctrl.signal,
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json({
        source: 'fallback' as LayerSourceMode,
        category,
        labelTr: def.labelTr,
        deprecated: Boolean(def.deprecated),
        descriptionTr: def.descriptionTr,
        updatedAt: Date.now(),
        note: `Cloudflare Radar HTTP ${res.status} döndü — kota veya yetki kontrol edilmeli.`,
        summary: null,
      });
    }

    const json = (await res.json()) as { result?: unknown };
    const note = def.deprecated
      ? 'Cloudflare Radar canlı (Deprecated/İzole uç nokta)'
      : 'Cloudflare Radar API v4 canlı yanıtı';
    await cacheSet(cacheKey, { summary: json.result ?? null, note }, 180_000);

    return NextResponse.json({
      source: 'live' as LayerSourceMode,
      category,
      labelTr: def.labelTr,
      deprecated: Boolean(def.deprecated),
      descriptionTr: def.descriptionTr,
      updatedAt: Date.now(),
      note,
      summary: json.result ?? null,
    });
  } catch {
    return NextResponse.json({
      source: 'fallback' as LayerSourceMode,
      category,
      labelTr: def.labelTr,
      deprecated: Boolean(def.deprecated),
      descriptionTr: def.descriptionTr,
      updatedAt: Date.now(),
      note: 'Cloudflare Radar erişim zaman aşımı — sahte veri üretilmedi.',
      summary: null,
    });
  } finally {
    clearTimeout(timer);
  }
}
