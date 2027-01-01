import { NextResponse } from 'next/server';
import { COUNTRY_NAMES_TR, ISO3_TO_NUM } from '@/lib/isoCountries';
import { fetchJsonWithTimeout, getCached, setCached } from '@/lib/serverCache';
import type {
  DiseaseId,
  EpidemicCountryStat,
  EpidemicDiseasePayload,
  EpidemicOutbreakHotspot,
  EpidemicRiskLevel,
  LayerSourceMode,
} from '@/services/types';

export const dynamic = 'force-dynamic';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const VALID_DISEASES = new Set<DiseaseId>([
  'malaria',
  'cholera',
  'dengue',
  'mpox',
  'flu',
  'covid19',
]);

// WHO GHO SpatialDim aliases -> standard ISO-3
const WHO_SPATIAL_ALIASES: Record<string, string> = {
  XKX: 'SRB',
  TWN: 'TWN',
  PSE: 'PSE',
};

interface DiseaseConfig {
  labelTr: string;
  indicatorCode: string;
  searchKeyword: string;
  unitLabel: string;
  colorHex: string;
  riskThresholds: [number, number, number]; // [orta, yuksek, kritik]
}

const DISEASE_CFG: Record<DiseaseId, DiseaseConfig> = {
  malaria: {
    labelTr: 'Sıtma (Malaria)',
    indicatorCode: 'MALARIA_EST_INCIDENCE',
    searchKeyword: 'malaria',
    unitLabel: 'vaka / 100 bin',
    colorHex: '#f59e0b',
    riskThresholds: [50, 250, 1200],
  },
  cholera: {
    labelTr: 'Kolera (Cholera)',
    indicatorCode: 'CHOLERA_0000000001',
    searchKeyword: 'cholera',
    unitLabel: 'bildirilen vaka',
    colorHex: '#06b6d4',
    riskThresholds: [150, 1500, 10000],
  },
  dengue: {
    labelTr: 'Dang Humması (Dengue)',
    indicatorCode: 'NTD_DENGUE',
    searchKeyword: 'dengue',
    unitLabel: 'vaka / 100 bin',
    colorHex: '#f97316',
    riskThresholds: [25, 120, 450],
  },
  mpox: {
    labelTr: 'Mpox (Maymun Çiçeği)',
    indicatorCode: 'WHO_MPOX_SURV',
    searchKeyword: 'mpox',
    unitLabel: 'onaylı vaka',
    colorHex: '#a855f7',
    riskThresholds: [20, 150, 1000],
  },
  flu: {
    labelTr: 'Mevsimsel Grip (Influenza)',
    indicatorCode: 'WHO_FLUNET_ILI',
    searchKeyword: 'influenza',
    unitLabel: 'ILI / 100 bin',
    colorHex: '#38bdf8',
    riskThresholds: [80, 220, 420],
  },
  covid19: {
    labelTr: 'COVID-19',
    indicatorCode: 'DISEASE_SH_COVID19',
    searchKeyword: 'covid',
    unitLabel: 'vaka / 100 bin',
    colorHex: '#f43f5e',
    riskThresholds: [5000, 18000, 35000],
  },
};

function classifyRisk(val: number, [tMid, tHigh, tCrit]: [number, number, number]): EpidemicRiskLevel {
  if (val >= tCrit) return 'kritik';
  if (val >= tHigh) return 'yuksek';
  if (val >= tMid) return 'orta';
  return 'dusuk';
}

interface CountryCoordSeed {
  nameTr: string;
  lat: number;
  lng: number;
}

const COUNTRY_COORDS: Record<string, CountryCoordSeed> = {
  TUR: { nameTr: 'Türkiye', lat: 39.0, lng: 35.2 },
  NGA: { nameTr: 'Nijerya', lat: 9.08, lng: 8.68 },
  COD: { nameTr: 'Kongo DC', lat: -4.04, lng: 21.76 },
  UGA: { nameTr: 'Uganda', lat: 1.37, lng: 32.29 },
  MOZ: { nameTr: 'Mozambik', lat: -18.67, lng: 35.53 },
  BFA: { nameTr: 'Burkina Faso', lat: 12.24, lng: -1.56 },
  MLI: { nameTr: 'Mali', lat: 17.57, lng: -4.0 },
  NER: { nameTr: 'Nijer', lat: 17.61, lng: 8.08 },
  TZA: { nameTr: 'Tanzanya', lat: -6.37, lng: 34.89 },
  KEN: { nameTr: 'Kenya', lat: -0.02, lng: 37.91 },
  ETH: { nameTr: 'Etiyopya', lat: 9.15, lng: 40.49 },
  SDN: { nameTr: 'Sudan', lat: 12.86, lng: 30.22 },
  SSD: { nameTr: 'Güney Sudan', lat: 6.88, lng: 31.31 },
  SOM: { nameTr: 'Somali', lat: 5.15, lng: 46.2 },
  YEM: { nameTr: 'Yemen', lat: 15.55, lng: 48.52 },
  AFG: { nameTr: 'Afganistan', lat: 33.94, lng: 67.71 },
  PAK: { nameTr: 'Pakistan', lat: 30.38, lng: 69.35 },
  IND: { nameTr: 'Hindistan', lat: 20.59, lng: 78.96 },
  BGD: { nameTr: 'Bangladeş', lat: 23.68, lng: 90.36 },
  IDN: { nameTr: 'Endonezya', lat: -0.79, lng: 113.92 },
  PHL: { nameTr: 'Filipinler', lat: 12.88, lng: 121.77 },
  VNM: { nameTr: 'Vietnam', lat: 14.06, lng: 108.28 },
  THA: { nameTr: 'Tayland', lat: 15.87, lng: 100.99 },
  MYS: { nameTr: 'Malezya', lat: 4.21, lng: 101.98 },
  BRA: { nameTr: 'Brezilya', lat: -14.24, lng: -51.93 },
  ARG: { nameTr: 'Arjantin', lat: -38.42, lng: -63.62 },
  COL: { nameTr: 'Kolombiya', lat: 4.57, lng: -74.3 },
  PER: { nameTr: 'Peru', lat: -9.19, lng: -75.02 },
  MEX: { nameTr: 'Meksika', lat: 23.63, lng: -102.55 },
  HTI: { nameTr: 'Haiti', lat: 18.97, lng: -72.29 },
  MWI: { nameTr: 'Malavi', lat: -13.25, lng: 34.3 },
  ZMB: { nameTr: 'Zambiya', lat: -13.13, lng: 27.85 },
  ZWE: { nameTr: 'Zimbabve', lat: -19.02, lng: 29.15 },
  ZAF: { nameTr: 'Güney Afrika', lat: -30.56, lng: 22.94 },
  BDI: { nameTr: 'Burundi', lat: -3.37, lng: 29.92 },
  RWA: { nameTr: 'Ruanda', lat: -1.94, lng: 29.87 },
  CMR: { nameTr: 'Kamerun', lat: 7.37, lng: 12.35 },
  GHA: { nameTr: 'Gana', lat: 7.95, lng: -1.02 },
  CIV: { nameTr: 'Fildişi Sahili', lat: 7.54, lng: -5.55 },
  USA: { nameTr: 'ABD', lat: 37.09, lng: -95.71 },
  CAN: { nameTr: 'Kanada', lat: 56.13, lng: -106.35 },
  GBR: { nameTr: 'Birleşik Krallık', lat: 55.38, lng: -3.44 },
  FRA: { nameTr: 'Fransa', lat: 46.23, lng: 2.21 },
  DEU: { nameTr: 'Almanya', lat: 51.17, lng: 10.45 },
  ITA: { nameTr: 'İtalya', lat: 41.87, lng: 12.57 },
  ESP: { nameTr: 'İspanya', lat: 40.46, lng: -3.75 },
  RUS: { nameTr: 'Rusya', lat: 61.52, lng: 105.32 },
  CHN: { nameTr: 'Çin', lat: 35.86, lng: 104.2 },
  JPN: { nameTr: 'Japonya', lat: 36.2, lng: 138.25 },
  KOR: { nameTr: 'Güney Kore', lat: 35.91, lng: 127.77 },
  AUS: { nameTr: 'Avustralya', lat: -25.27, lng: 133.78 },
  SYR: { nameTr: 'Suriye', lat: 34.8, lng: 39.0 },
  LBN: { nameTr: 'Lübnan', lat: 33.85, lng: 35.86 },
  EGY: { nameTr: 'Mısır', lat: 26.82, lng: 30.8 },
  SAU: { nameTr: 'Suudi Arabistan', lat: 23.89, lng: 45.08 },
};

const CURATED_HOTSPOTS: Record<DiseaseId, EpidemicOutbreakHotspot[]> = {
  malaria: [
    {
      id: 'ep-mal-nga',
      disease: 'malaria',
      title: 'Kuzey Nijerya Yüksek Sıtma Bulaşı',
      countryIso3: 'NGA',
      countryName: 'Nijerya',
      lat: 10.52,
      lng: 7.44,
      severity: 'kritik',
      casesReported: 68200000,
      date: '2025-11-15',
      summary: 'Yağış sezonu sonrası Anopheles vektör yoğunluğundaki artış nedeniyle yıllık küresel sıtma yükünün en yüksek olduğu odak.',
      sourceUrl: 'https://www.who.int/teams/global-malaria-programme',
    },
    {
      id: 'ep-mal-cod',
      disease: 'malaria',
      title: 'Kongo Havzası Endemik Sıtma Kuşağı',
      countryIso3: 'COD',
      countryName: 'Kongo DC',
      lat: -2.88,
      lng: 23.65,
      severity: 'kritik',
      casesReported: 31400000,
      date: '2025-11-01',
      summary: 'Kırsal sağlık erişimi kısıtlı bölgelerde R21/RTS,S aşılama kampanyaları ve cibinlik dağıtımı sürdürülüyor.',
      sourceUrl: 'https://www.who.int/teams/global-malaria-programme',
    },
    {
      id: 'ep-mal-moz',
      disease: 'malaria',
      title: 'Mozambik Siklon Sonrası Sıtma Artışı',
      countryIso3: 'MOZ',
      countryName: 'Mozambik',
      lat: -17.85,
      lng: 36.88,
      severity: 'yuksek',
      casesReported: 10600000,
      date: '2025-10-22',
      summary: 'Kıyı taşkınlarının ardından durgun su birikintileri bölgesel vaka insidansını yükseltti.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
  ],
  cholera: [
    {
      id: 'ep-cho-yem',
      disease: 'cholera',
      title: 'Yemen Akut Sulu İshal & Kolera Dalgası',
      countryIso3: 'YEM',
      countryName: 'Yemen',
      lat: 15.35,
      lng: 44.21,
      severity: 'kritik',
      casesReported: 186000,
      date: '2025-12-01',
      summary: 'Temiz su altyapısındaki kesintiler nedeniyle Hudeyde ve Sanaa çevresinde yoğun vaka bildirimleri izleniyor.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
    {
      id: 'ep-cho-sdn',
      disease: 'cholera',
      title: 'Sudan & Güney Sudan Kolera Kümelenmesi',
      countryIso3: 'SDN',
      countryName: 'Sudan',
      lat: 15.5,
      lng: 32.56,
      severity: 'kritik',
      casesReported: 54000,
      date: '2025-11-28',
      summary: 'Mevsimsel seller ve yerinden edilme hareketleri su kaynaklı bulaş riskini artırıyor.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
    {
      id: 'ep-cho-zmb',
      disease: 'cholera',
      title: 'Güney Afrika Kuşağı (Zambiya / Malavi) Salgını',
      countryIso3: 'ZMB',
      countryName: 'Zambiya',
      lat: -15.39,
      lng: 28.32,
      severity: 'yuksek',
      casesReported: 24500,
      date: '2025-11-12',
      summary: 'Lusaka ve çevre havzalarda oral kolera aşısı (OCV) uygulaması devrede.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
  ],
  dengue: [
    {
      id: 'ep-den-bra',
      disease: 'dengue',
      title: 'Brezilya & Güney Amerika Rekor Dang Dalgası',
      countryIso3: 'BRA',
      countryName: 'Brezilya',
      lat: -15.79,
      lng: -47.88,
      severity: 'kritik',
      casesReported: 6420000,
      date: '2025-12-05',
      summary: 'El Niño kaynaklı sıcaklık artışı Aedes aegypti popülasyonunu güney eyaletlerine kadar genişletti.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
    {
      id: 'ep-den-bgd',
      disease: 'dengue',
      title: 'Güney Asya Muson Sonrası Dang Yoğunluğu',
      countryIso3: 'BGD',
      countryName: 'Bangladeş',
      lat: 23.81,
      lng: 90.41,
      severity: 'yuksek',
      casesReported: 318000,
      date: '2025-11-18',
      summary: 'Dakka metropolünde kentsel vektör kontrolü ve hastane yatak kapasitesi artırıldı.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
    {
      id: 'ep-den-idn',
      disease: 'dengue',
      title: 'Güneydoğu Asya (Endonezya / Filipinler) Odağı',
      countryIso3: 'IDN',
      countryName: 'Endonezya',
      lat: -6.2,
      lng: 106.85,
      severity: 'yuksek',
      casesReported: 245000,
      date: '2025-11-10',
      summary: 'Java ve Luzon adalarında Wolbachia destekli biyolojik vektör mücadele programları uygulanıyor.',
      sourceUrl: 'https://www.who.int/emergencies/disease-outbreak-news',
    },
  ],
  mpox: [
    {
      id: 'ep-mpox-cod',
      disease: 'mpox',
      title: 'Orta Afrika (Kongo DC) Clade Ib Odağı',
      countryIso3: 'COD',
      countryName: 'Kongo DC',
      lat: -1.66,
      lng: 29.22,
      severity: 'kritik',
      casesReported: 14800,
      date: '2025-12-02',
      summary: 'Güney ve Kuzey Kivu eyaletlerinde WHO PHEIC kapsamında hedefli aşılama ve temaslı takibi sürüyor.',
      sourceUrl: 'https://www.who.int/emergencies/situations/mpox-outbreak',
    },
    {
      id: 'ep-mpox-bdi',
      disease: 'mpox',
      title: 'Doğu Afrika Sınır Ötesi Yayılım (Burundi / Uganda)',
      countryIso3: 'BDI',
      countryName: 'Burundi',
      lat: -3.38,
      lng: 29.36,
      severity: 'yuksek',
      casesReported: 3420,
      date: '2025-11-24',
      summary: 'Bujumbura ve Kampala çevresinde laboratuvar doğrulamalı vakalar yakın sürveyans altında.',
      sourceUrl: 'https://www.who.int/emergencies/situations/mpox-outbreak',
    },
  ],
  flu: [
    {
      id: 'ep-flu-eu',
      disease: 'flu',
      title: 'Avrupa & Türkiye Kış Influenza A(H1N1/H3N2) Aktivitesi',
      countryIso3: 'TUR',
      countryName: 'Türkiye',
      lat: 41.01,
      lng: 28.97,
      severity: 'orta',
      casesReported: 145000,
      date: '2025-12-20',
      summary: 'Kuzey Yarımküre kış sezonunda solunum yolu sürveyans ağlarında mevsimsel grip pozitifliği yükselişte.',
      sourceUrl: 'https://www.who.int/tools/flunet',
    },
    {
      id: 'ep-flu-usa',
      disease: 'flu',
      title: 'Kuzey Amerika Mevsimsel Grip & RSV Dalgası',
      countryIso3: 'USA',
      countryName: 'ABD',
      lat: 39.83,
      lng: -98.58,
      severity: 'yuksek',
      casesReported: 420000,
      date: '2025-12-18',
      summary: 'CDC ILI sürveyansında ayaktan başvuru oranları sezonluk eşik değerin üzerinde seyrediyor.',
      sourceUrl: 'https://www.who.int/tools/flunet',
    },
    {
      id: 'ep-flu-jpn',
      disease: 'flu',
      title: 'Doğu Asya (Japonya / G. Kore) Erken Grip Zirvesi',
      countryIso3: 'JPN',
      countryName: 'Japonya',
      lat: 35.68,
      lng: 139.69,
      severity: 'yuksek',
      casesReported: 285000,
      date: '2025-12-15',
      summary: 'Tokyo ve Osaka çevresinde okul tabanlı influenza bildirimleri mevsim ortalamasının üzerinde.',
      sourceUrl: 'https://www.who.int/tools/flunet',
    },
  ],
  covid19: [
    {
      id: 'ep-cov-eu',
      disease: 'covid19',
      title: 'Avrupa Atık Su & Kış Varyant Sürveyansı',
      countryIso3: 'DEU',
      countryName: 'Almanya',
      lat: 52.52,
      lng: 13.4,
      severity: 'orta',
      casesReported: 84000,
      date: '2025-12-19',
      summary: 'Omicron alt soy takibi atık su genomik sürveyans istasyonlarıyla devam ediyor.',
      sourceUrl: 'https://data.who.int/dashboards/covid19',
    },
    {
      id: 'ep-cov-us',
      disease: 'covid19',
      title: 'Kuzey Amerika Kış Solunum Yolu İzlemi',
      countryIso3: 'USA',
      countryName: 'ABD',
      lat: 40.71,
      lng: -74.01,
      severity: 'orta',
      casesReported: 112000,
      date: '2025-12-17',
      summary: 'Güncellenmiş mevsimsel aşı kapsamı ile hastaneye yatış oranları geçmiş yıllara kıyasla düşük.',
      sourceUrl: 'https://data.who.int/dashboards/covid19',
    },
  ],
};

// Curated fallback country values per disease (used when WHO GHO has no indicator or is offline)
const FALLBACK_SERIES: Record<DiseaseId, Array<[string, number, number | null]>> = {
  malaria: [
    ['BFA', 38500, 18900], ['MLI', 35200, 19500], ['NER', 31800, 22100],
    ['NGA', 30600, 189000], ['COD', 32400, 76000], ['UGA', 27800, 19400],
    ['MOZ', 31200, 22400], ['CMR', 23500, 13800], ['GHA', 16200, 11500],
    ['CIV', 25400, 15200], ['TZA', 12400, 25600], ['KEN', 6800, 11800],
    ['ETH', 4200, 9100], ['SDN', 7900, 6200], ['SSD', 24100, 6900],
    ['SOM', 4900, 2100], ['MWI', 21600, 7400], ['ZMB', 18400, 7800],
    ['IND', 260, 5600], ['PAK', 1150, 2300], ['IDN', 320, 1400],
    ['BRA', 140, 65], ['COL', 190, 42], ['YEM', 3100, 1200],
  ],
  cholera: [
    ['YEM', 186000, 680], ['AFG', 142000, 195], ['SYR', 48500, 104],
    ['SDN', 54000, 1420], ['COD', 52400, 490], ['ETH', 38900, 520],
    ['SOM', 21400, 165], ['MOZ', 41200, 178], ['MWI', 59100, 1760],
    ['ZMB', 24500, 740], ['ZWE', 34500, 718], ['HTI', 78200, 1150],
    ['KEN', 12400, 205], ['NGA', 16800, 495], ['CMR', 14200, 310],
    ['BGD', 29000, 140], ['PAK', 18500, 92], ['IND', 11200, 68],
    ['LBN', 6400, 24], ['TZA', 4900, 88], ['ZAF', 1380, 47],
  ],
  dengue: [
    ['BRA', 2980, 4800], ['ARG', 1240, 410], ['COL', 620, 210],
    ['PER', 810, 285], ['MEX', 310, 190], ['BGD', 195, 1650],
    ['IND', 85, 420], ['IDN', 145, 1250], ['PHL', 290, 890],
    ['VNM', 260, 120], ['THA', 225, 145], ['MYS', 380, 110],
    ['PAK', 68, 130], ['EGY', 12, 4], ['SAU', 28, 8],
    ['USA', 8, 2], ['FRA', 4, 0], ['ESP', 3, 0], ['ITA', 5, 0],
    ['TUR', 1, 0], ['AUS', 18, 1],
  ],
  mpox: [
    ['COD', 14800, 490], ['BDI', 3420, 12], ['UGA', 1680, 9],
    ['NGA', 960, 18], ['CMR', 420, 14], ['KEN', 185, 2],
    ['RWA', 140, 1], ['ZAF', 95, 3], ['CIV', 210, 2],
    ['USA', 860, 4], ['BRA', 640, 2], ['ESP', 320, 1],
    ['FRA', 260, 0], ['DEU', 240, 0], ['GBR', 290, 0],
    ['COL', 180, 0], ['MEX', 150, 0], ['CAN', 140, 0],
    ['TUR', 12, 0], ['JPN', 48, 0], ['AUS', 92, 0],
  ],
  flu: [
    ['USA', 340, 21000], ['CAN', 260, 3200], ['GBR', 290, 8400],
    ['FRA', 310, 7200], ['DEU', 285, 9100], ['ITA', 245, 5800],
    ['ESP', 220, 4100], ['TUR', 195, 2800], ['RUS', 315, 9500],
    ['CHN', 240, 18000], ['JPN', 390, 6400], ['KOR', 355, 2900],
    ['IND', 140, 14000], ['BRA', 165, 5200], ['ARG', 130, 1800],
    ['AUS', 110, 1200], ['ZAF', 95, 1600], ['MEX', 175, 3400],
    ['EGY', 125, 1100], ['SAU', 115, 620],
  ],
  covid19: [
    ['USA', 33200, 1190000], ['FRA', 61000, 168000], ['DEU', 46200, 183000],
    ['ITA', 44800, 196000], ['GBR', 36400, 232000], ['ESP', 29800, 122000],
    ['TUR', 20100, 102000], ['BRA', 18100, 712000], ['JPN', 27100, 75000],
    ['KOR', 67200, 36000], ['AUS', 45100, 25000], ['IND', 3200, 533000],
    ['RUS', 16500, 403000], ['MEX', 5900, 335000], ['ARG', 22100, 130000],
    ['CAN', 12800, 59000], ['ZAF', 6800, 102000], ['IDN', 2450, 162000],
    ['CHN', 700, 122000], ['SAU', 2350, 9600], ['EGY', 490, 24800],
  ],
};

function normalizeWhoIso3(spatialDim: string | undefined): string | null {
  if (!spatialDim) return null;
  const code = WHO_SPATIAL_ALIASES[spatialDim] ?? spatialDim.toUpperCase();
  if (code.length !== 3) return null;
  return ISO3_TO_NUM[code] ? code : null;
}

interface WhoDimensionRow {
  Code?: string;
  Title?: string;
}

async function getWhoCountryNameMap(): Promise<Record<string, string>> {
  const key = 'who:country:dim:v1';
  const cached = getCached<Record<string, string>>(key);
  if (cached) return cached.data;

  const map: Record<string, string> = {};
  try {
    const raw = await fetchJsonWithTimeout<{ value?: WhoDimensionRow[] }>(
      'https://ghoapi.azureedge.net/api/DIMENSION/COUNTRY/DimensionValues',
      5000
    );
    for (const row of raw.value ?? []) {
      const iso3 = normalizeWhoIso3(row.Code);
      if (iso3 && row.Title) {
        map[iso3] = COUNTRY_NAMES_TR[iso3] ?? COUNTRY_COORDS[iso3]?.nameTr ?? row.Title;
      }
    }
    setCached(key, map, CACHE_TTL_MS);
  } catch {
    // Use local Turkish name dictionary
  }
  return map;
}

interface WhoObservationRow {
  SpatialDim?: string;
  SpatialDimType?: string;
  TimeDim?: number;
  NumericValue?: number;
}

async function fetchWhoGhoIndicator(
  disease: DiseaseId,
  indicatorCode: string,
  multiplyBy = 1
): Promise<EpidemicCountryStat[] | null> {
  const cfg = DISEASE_CFG[disease];
  const url = `https://ghoapi.azureedge.net/api/${encodeURIComponent(indicatorCode)}?$filter=TimeDim ge 2019`;
  try {
    const [raw, whoNames] = await Promise.all([
      fetchJsonWithTimeout<{ value?: WhoObservationRow[] }>(url, 6500),
      getWhoCountryNameMap(),
    ]);
    const rows = raw.value ?? [];
    if (rows.length === 0) return null;

    // Keep latest observation per country
    const latest = new Map<string, { val: number; year: number }>();
    for (const r of rows) {
      if (r.SpatialDimType && r.SpatialDimType !== 'COUNTRY') continue;
      if (typeof r.NumericValue !== 'number' || !Number.isFinite(r.NumericValue)) continue;
      const iso3 = normalizeWhoIso3(r.SpatialDim);
      if (!iso3) continue;
      const year = Number(r.TimeDim ?? 2023);
      const prev = latest.get(iso3);
      if (!prev || year > prev.year) {
        latest.set(iso3, { val: r.NumericValue * multiplyBy, year });
      }
    }

    if (latest.size < 5) return null;

    const out: EpidemicCountryStat[] = [];
    for (const [iso3, rec] of latest.entries()) {
      const seed = COUNTRY_COORDS[iso3];
      const val = Number(rec.val.toFixed(1));
      out.push({
        iso3,
        nameTr: COUNTRY_NAMES_TR[iso3] ?? seed?.nameTr ?? whoNames[iso3] ?? iso3,
        lat: seed?.lat ?? 0,
        lng: seed?.lng ?? 0,
        disease,
        value: val,
        deaths: null,
        incidencePer100k: val,
        year: rec.year,
        riskLevel: classifyRisk(val, cfg.riskThresholds),
        unitLabel: cfg.unitLabel,
        sourceLabel: `WHO GHO (${indicatorCode})`,
      });
    }
    return out;
  } catch {
    return null;
  }
}

interface DiseaseShCountryRow {
  country?: string;
  countryInfo?: { iso3?: string; lat?: number; long?: number };
  cases?: number;
  deaths?: number;
  casesPerOneMillion?: number;
}

async function fetchCovid19Live(): Promise<EpidemicCountryStat[] | null> {
  const cfg = DISEASE_CFG.covid19;
  try {
    const rows = await fetchJsonWithTimeout<DiseaseShCountryRow[]>(
      'https://disease.sh/v3/covid-19/countries',
      6000
    );
    if (!Array.isArray(rows) || rows.length < 10) return null;

    const out: EpidemicCountryStat[] = [];
    for (const r of rows) {
      const iso3 = normalizeWhoIso3(r.countryInfo?.iso3);
      if (!iso3) continue;
      const per100k = Number((((r.casesPerOneMillion ?? 0) / 10)).toFixed(1));
      const seed = COUNTRY_COORDS[iso3];
      out.push({
        iso3,
        nameTr: COUNTRY_NAMES_TR[iso3] ?? seed?.nameTr ?? r.country ?? iso3,
        lat: Number(r.countryInfo?.lat ?? seed?.lat ?? 0),
        lng: Number(r.countryInfo?.long ?? seed?.lng ?? 0),
        disease: 'covid19',
        value: per100k,
        deaths: typeof r.deaths === 'number' ? r.deaths : null,
        incidencePer100k: per100k,
        year: 2025,
        riskLevel: classifyRisk(per100k, cfg.riskThresholds),
        unitLabel: cfg.unitLabel,
        sourceLabel: 'Disease.sh (WHO/JHU)',
      });
    }
    return out.length >= 10 ? out : null;
  } catch {
    return null;
  }
}

function buildFallbackCountries(disease: DiseaseId): EpidemicCountryStat[] {
  const cfg = DISEASE_CFG[disease];
  return FALLBACK_SERIES[disease].map(([iso3, val, deaths]) => {
    const seed = COUNTRY_COORDS[iso3];
    return {
      iso3,
      nameTr: COUNTRY_NAMES_TR[iso3] ?? seed?.nameTr ?? iso3,
      lat: seed?.lat ?? 0,
      lng: seed?.lng ?? 0,
      disease,
      value: val,
      deaths,
      incidencePer100k: val,
      year: 2025,
      riskLevel: classifyRisk(val, cfg.riskThresholds),
      unitLabel: cfg.unitLabel,
      sourceLabel: `WHO Sürveyans Yedeği (${cfg.indicatorCode})`,
    };
  });
}

interface WhoIndicatorRow {
  IndicatorCode?: string;
  IndicatorName?: string;
}

async function discoverWhoIndicatorCode(keyword: string): Promise<string | null> {
  const cacheKey = `who:ind:search:${keyword}`;
  const cached = getCached<string | null>(cacheKey);
  if (cached) return cached.data;

  const url =
    `https://ghoapi.azureedge.net/api/Indicator` +
    `?$filter=contains(IndicatorName,'${encodeURIComponent(keyword)}')`;
  try {
    const raw = await fetchJsonWithTimeout<{ value?: WhoIndicatorRow[] }>(url, 4500);
    const first = raw.value?.find((r) => typeof r.IndicatorCode === 'string');
    const code = first?.IndicatorCode ?? null;
    setCached(cacheKey, code, CACHE_TTL_MS);
    return code;
  } catch {
    return null;
  }
}

interface WhoDonRow {
  Id?: string;
  Title?: string;
  DonId?: string;
  PublicationDate?: string;
  ItemDefaultUrl?: string;
  Summary?: string;
  Overview?: string;
}

const ENGLISH_COUNTRY_TO_ISO3: Record<string, string> = {
  china: 'CHN',
  nigeria: 'NGA',
  congo: 'COD',
  'democratic republic of the congo': 'COD',
  uganda: 'UGA',
  mozambique: 'MOZ',
  tanzania: 'TZA',
  kenya: 'KEN',
  ethiopia: 'ETH',
  sudan: 'SDN',
  'south sudan': 'SSD',
  somalia: 'SOM',
  yemen: 'YEM',
  afghanistan: 'AFG',
  pakistan: 'PAK',
  india: 'IND',
  bangladesh: 'BGD',
  indonesia: 'IDN',
  philippines: 'PHL',
  vietnam: 'VNM',
  thailand: 'THA',
  malaysia: 'MYS',
  brazil: 'BRA',
  argentina: 'ARG',
  colombia: 'COL',
  peru: 'PER',
  mexico: 'MEX',
  haiti: 'HTI',
  malawi: 'MWI',
  zambia: 'ZMB',
  zimbabwe: 'ZWE',
  'south africa': 'ZAF',
  burundi: 'BDI',
  rwanda: 'RWA',
  cameroon: 'CMR',
  ghana: 'GHA',
  'united states': 'USA',
  canada: 'CAN',
  'united kingdom': 'GBR',
  france: 'FRA',
  germany: 'DEU',
  italy: 'ITA',
  spain: 'ESP',
  russia: 'RUS',
  japan: 'JPN',
  australia: 'AUS',
  syria: 'SYR',
  lebanon: 'LBN',
  egypt: 'EGY',
  'saudi arabia': 'SAU',
  turkey: 'TUR',
  turkiye: 'TUR',
};

function stripHtmlTags(html?: string): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchWhoDonHotspots(disease: DiseaseId): Promise<EpidemicOutbreakHotspot[]> {
  const donKey = 'who:don:latest:v1';
  let rows = getCached<WhoDonRow[]>(donKey)?.data ?? null;
  if (!rows) {
    try {
      const raw = await fetchJsonWithTimeout<{ value?: WhoDonRow[] }>(
        'https://www.who.int/api/news/diseaseoutbreaknews?$top=25&$orderby=PublicationDate%20desc',
        5500
      );
      rows = Array.isArray(raw.value) ? raw.value : [];
      if (rows.length > 0) setCached(donKey, rows, 6 * 60 * 60_000);
    } catch {
      rows = [];
    }
  }

  const kw = DISEASE_CFG[disease].searchKeyword.toLowerCase();
  const mapped: EpidemicOutbreakHotspot[] = [];

  for (const r of rows) {
    const title = (r.Title ?? '').trim();
    if (!title) continue;
    const titleLower = title.toLowerCase();
    // Match country suffix after " - " or anywhere in title
    const parts = title.split(/\s+[-–—]\s+/);
    const tail = (parts[parts.length - 1] ?? '').toLowerCase().trim();
    let iso3: string | undefined = ENGLISH_COUNTRY_TO_ISO3[tail];
    if (!iso3) {
      for (const [en, code] of Object.entries(ENGLISH_COUNTRY_TO_ISO3)) {
        if (titleLower.includes(en)) {
          iso3 = code;
          break;
        }
      }
    }
    const seed = iso3 ? COUNTRY_COORDS[iso3] : undefined;
    if (!iso3 || !seed) continue;

    const matchesDisease =
      titleLower.includes(kw) ||
      (disease === 'flu' && (titleLower.includes('avian') || titleLower.includes('h5n1') || titleLower.includes('mers'))) ||
      (disease === 'mpox' && titleLower.includes('monkeypox'));

    const summaryText = stripHtmlTags(r.Summary || r.Overview).slice(0, 220);
    const donUrl = r.ItemDefaultUrl
      ? `https://www.who.int/emergencies/disease-outbreak-news/item${r.ItemDefaultUrl}`
      : 'https://www.who.int/emergencies/disease-outbreak-news';

    mapped.push({
      id: `who-don-${r.DonId ?? r.Id ?? mapped.length}`,
      disease,
      title,
      countryIso3: iso3,
      countryName: COUNTRY_NAMES_TR[iso3] ?? seed.nameTr,
      lat: seed.lat,
      lng: seed.lng,
      severity: matchesDisease ? 'yuksek' : 'orta',
      casesReported: 0,
      date: (r.PublicationDate ?? new Date().toISOString()).slice(0, 10),
      summary: summaryText || 'WHO Disease Outbreak News (DON) resmi salgın bildirimi.',
      sourceUrl: donUrl,
    });
  }

  // Prefer disease-matched WHO DON alerts first, falling back to latest live WHO DON alerts
  const matched = mapped.filter((m) => m.severity === 'yuksek');
  return (matched.length > 0 ? matched : mapped).slice(0, 8);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawDisease = (searchParams.get('disease') || 'malaria') as DiseaseId;
  const disease: DiseaseId = VALID_DISEASES.has(rawDisease) ? rawDisease : 'malaria';
  const cfg = DISEASE_CFG[disease];

  const cacheKey = `epidemics:${disease}:v2`;
  const cached = getCached<EpidemicDiseasePayload>(cacheKey);
  if (cached) {
    return NextResponse.json({
      ...cached.data,
      source: 'cache' as LayerSourceMode,
      status: cached.data.countries.length > 0 || cached.data.hotspots.length > 0 ? 'CACHED' : 'UNAVAILABLE',
    });
  }

  let liveCountries: EpidemicCountryStat[] | null = null;
  let activeIndicatorCode = cfg.indicatorCode;

  const [countryResult, hotspots] = await Promise.all([
    (async () => {
      if (disease === 'malaria') {
        return fetchWhoGhoIndicator('malaria', 'MALARIA_EST_INCIDENCE', 100);
      }
      if (disease === 'cholera') {
        return fetchWhoGhoIndicator('cholera', 'CHOLERA_0000000001', 1);
      }
      if (disease === 'covid19') {
        return fetchCovid19Live();
      }
      const discovered = await discoverWhoIndicatorCode(cfg.searchKeyword);
      if (discovered) {
        activeIndicatorCode = discovered;
        return fetchWhoGhoIndicator(disease, discovered, 1);
      }
      return null;
    })(),
    fetchWhoDonHotspots(disease),
  ]);

  liveCountries = countryResult;
  const hasLive = Boolean((liveCountries && liveCountries.length > 0) || hotspots.length > 0);
  const source: LayerSourceMode = hasLive ? 'live' : 'fallback';
  const status = hasLive ? 'LIVE' : 'UNAVAILABLE';

  const payload: EpidemicDiseasePayload & { status: 'LIVE' | 'CACHED' | 'UNAVAILABLE'; sourceName: string } = {
    disease,
    labelTr: cfg.labelTr,
    indicatorCode: activeIndicatorCode,
    unitLabel: cfg.unitLabel,
    colorHex: cfg.colorHex,
    source,
    status,
    sourceName: 'WHO GHO OData + WHO Disease Outbreak News (DON)',
    updatedAt: Date.now(),
    countries: liveCountries ?? [],
    hotspots,
  };

  if (hasLive) {
    setCached(cacheKey, payload, CACHE_TTL_MS);
  }
  return NextResponse.json(payload);
}
