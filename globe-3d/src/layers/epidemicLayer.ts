import { scaleSequentialSqrt } from 'd3-scale';
import { interpolateRgbBasis } from 'd3-interpolate';
import type {
  DiseaseId,
  EpidemicCountryStat,
  EpidemicOutbreakHotspot,
} from '@/services/types';

export interface DiseaseVisualMeta {
  id: DiseaseId;
  shortTr: string;
  labelTr: string;
  icon: string;
  accentHex: string;
  palette: [string, string, string, string];
  unitTr: string;
}

export const DISEASE_VISUAL_META: Record<DiseaseId, DiseaseVisualMeta> = {
  malaria: {
    id: 'malaria',
    shortTr: 'Sıtma',
    labelTr: 'Sıtma (Malaria)',
    icon: '🦟',
    accentHex: '#f59e0b',
    palette: [
      'rgba(15, 23, 42, 0.45)',
      'rgba(234, 179, 8, 0.55)',
      'rgba(249, 115, 22, 0.75)',
      'rgba(239, 68, 68, 0.88)',
    ],
    unitTr: 'vaka / 100 bin',
  },
  cholera: {
    id: 'cholera',
    shortTr: 'Kolera',
    labelTr: 'Kolera (Cholera)',
    icon: '💧',
    accentHex: '#06b6d4',
    palette: [
      'rgba(15, 23, 42, 0.45)',
      'rgba(14, 165, 233, 0.55)',
      'rgba(6, 182, 212, 0.78)',
      'rgba(244, 63, 94, 0.88)',
    ],
    unitTr: 'bildirilen vaka',
  },
  dengue: {
    id: 'dengue',
    shortTr: 'Dang',
    labelTr: 'Dang Humması (Dengue)',
    icon: '🦟',
    accentHex: '#f97316',
    palette: [
      'rgba(15, 23, 42, 0.45)',
      'rgba(251, 146, 60, 0.52)',
      'rgba(249, 115, 22, 0.76)',
      'rgba(225, 29, 72, 0.88)',
    ],
    unitTr: 'vaka / 100 bin',
  },
  mpox: {
    id: 'mpox',
    shortTr: 'Mpox',
    labelTr: 'Mpox (Maymun Çiçeği)',
    icon: '🧬',
    accentHex: '#a855f7',
    palette: [
      'rgba(15, 23, 42, 0.45)',
      'rgba(139, 92, 246, 0.54)',
      'rgba(168, 85, 247, 0.78)',
      'rgba(244, 63, 94, 0.88)',
    ],
    unitTr: 'onaylı vaka',
  },
  flu: {
    id: 'flu',
    shortTr: 'Grip',
    labelTr: 'Mevsimsel Grip (Influenza)',
    icon: '🌡️',
    accentHex: '#38bdf8',
    palette: [
      'rgba(15, 23, 42, 0.45)',
      'rgba(56, 189, 248, 0.52)',
      'rgba(99, 102, 241, 0.74)',
      'rgba(244, 63, 94, 0.85)',
    ],
    unitTr: 'ILI / 100 bin',
  },
  covid19: {
    id: 'covid19',
    shortTr: 'COVID-19',
    labelTr: 'COVID-19',
    icon: '🦠',
    accentHex: '#f43f5e',
    palette: [
      'rgba(15, 23, 42, 0.45)',
      'rgba(251, 113, 133, 0.52)',
      'rgba(244, 63, 94, 0.76)',
      'rgba(190, 18, 60, 0.9)',
    ],
    unitTr: 'vaka / 100 bin',
  },
};

export const ALL_DISEASE_IDS: DiseaseId[] = [
  'malaria',
  'cholera',
  'dengue',
  'mpox',
  'flu',
  'covid19',
];

export interface EpidemicRingDatum {
  id: string;
  lat: number;
  lng: number;
  maxR: number;
  propagationSpeed: number;
  repeatPeriod: number;
  color: string;
}

export function createEpidemicColorScale(
  countries: EpidemicCountryStat[],
  disease: DiseaseId
) {
  const meta = DISEASE_VISUAL_META[disease];
  const maxVal = Math.max(10, ...countries.map((c) => c.value));
  return scaleSequentialSqrt<string>()
    .domain([0, maxVal])
    .interpolator(interpolateRgbBasis(meta.palette));
}

export function getEpidemicAltitude(
  stat: EpidemicCountryStat | undefined,
  maxVal: number
): number {
  if (!stat || maxVal <= 0) return 0.004;
  const ratio = Math.sqrt(Math.max(0, stat.value) / maxVal);
  return Math.min(0.072, 0.007 + ratio * 0.058);
}

export function buildEpidemicHotspotMarkers(
  hotspots: EpidemicOutbreakHotspot[],
  enabled: boolean
): EpidemicOutbreakHotspot[] {
  return enabled ? hotspots : [];
}

export function buildEpidemicHotspotRings(
  hotspots: EpidemicOutbreakHotspot[],
  enabled: boolean
): EpidemicRingDatum[] {
  if (!enabled) return [];
  return hotspots.map((h) => ({
    id: `ep-ring-${h.id}`,
    lat: h.lat,
    lng: h.lng,
    maxR: h.severity === 'kritik' ? 6.5 : h.severity === 'yuksek' ? 4.8 : 3.4,
    propagationSpeed: h.severity === 'kritik' ? 2.1 : 1.5,
    repeatPeriod: h.severity === 'kritik' ? 900 : 1350,
    color:
      h.severity === 'kritik'
        ? '#f43f5e'
        : h.severity === 'yuksek'
        ? '#f97316'
        : '#38bdf8',
  }));
}
