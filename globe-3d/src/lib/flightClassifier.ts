import type { FlightCategory } from '@/services/types';

export interface FlightCategoryVisual {
  id: FlightCategory;
  labelTr: string;
  colorHex: string;
  scale: number;
}

export const FLIGHT_CATEGORY_META: Record<FlightCategory, FlightCategoryVisual> = {
  commercial: {
    id: 'commercial',
    labelTr: 'Ticari Yolcu',
    colorHex: '#38bdf8',
    scale: 1.0,
  },
  cargo: {
    id: 'cargo',
    labelTr: 'Kargo',
    colorHex: '#f59e0b',
    scale: 1.15,
  },
  private: {
    id: 'private',
    labelTr: 'Özel / Genel',
    colorHex: '#a78bfa',
    scale: 0.82,
  },
  military: {
    id: 'military',
    labelTr: 'Askeri',
    colorHex: '#f43f5e',
    scale: 1.08,
  },
  helicopter: {
    id: 'helicopter',
    labelTr: 'Helikopter',
    colorHex: '#34d399',
    scale: 0.85,
  },
};

const CARGO_PREFIXES = [
  'FDX',
  'UPS',
  'GTI',
  'CLX',
  'DHL',
  'BOX',
  'BCS',
  'GEC',
  'ABX',
  'ATN',
  'CKS',
  'KZR',
  'MNB',
  'SQC',
];

const MILITARY_PREFIXES = [
  'RCH',
  'EVAC',
  'NAVY',
  'ARMY',
  'REACH',
  'CNV',
  'DUKE',
  'PAT',
  'TUAF',
  'RRR',
  'GAF',
  'FAF',
  'IAM',
  'SAM',
];

const HELI_TOKENS = ['PHI', 'ERA', 'HELI', 'HLC', 'MEDEVAC', 'LIFEGUARD'];

/**
 * Classifies an aircraft purely from its callsign with zero extra API calls.
 */
export function classifyFlightCallsign(rawCallsign: string): FlightCategory {
  const cs = rawCallsign.trim().toUpperCase();
  if (!cs) return 'commercial';

  if (HELI_TOKENS.some((tok) => cs.startsWith(tok) || cs.includes('HELI'))) {
    return 'helicopter';
  }
  if (MILITARY_PREFIXES.some((p) => cs.startsWith(p))) {
    return 'military';
  }
  if (CARGO_PREFIXES.some((p) => cs.startsWith(p))) {
    return 'cargo';
  }
  // US N-numbers (e.g. N80SL, N12345) or tail registrations with hyphen
  if (/^N[1-9][0-9A-Z]{1,4}$/.test(cs) || /^[A-Z]{1,2}-[A-Z0-9]{3,4}$/.test(cs)) {
    return 'private';
  }
  // Standard 3-letter ICAO airline code + flight number (e.g. THY123, AAL100)
  if (/^[A-Z]{3}\d{1,4}[A-Z]?$/.test(cs)) {
    return 'commercial';
  }
  return 'private';
}
