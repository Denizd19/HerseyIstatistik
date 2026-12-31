import rawWages from '@/data/minimum-wages.json';
import type { ProvenanceStatus } from '@/components/ProvenanceBadge';

export interface CountryMinimumWageRecord {
  iso3: string;
  iso2: string;
  monthlyAmount: number | null;
  hourlyAmount: number | null;
  currency: string;
  effectiveYear: number;
  status: Extract<ProvenanceStatus, 'MODEL' | 'UNAVAILABLE'>;
  sourceNote: string;
  whr2026Score?: number | null;
  gpi2026Score?: number | null;
}

const RECORDS = rawWages as CountryMinimumWageRecord[];
const BY_ISO3 = new Map(RECORDS.map((r) => [r.iso3.toUpperCase(), r]));
const BY_ISO2 = new Map(RECORDS.map((r) => [r.iso2.toUpperCase(), r]));

export function getCountryMinimumWage(
  iso3?: string | null,
  iso2?: string | null
): CountryMinimumWageRecord | null {
  if (iso3) {
    const hit = BY_ISO3.get(iso3.toUpperCase());
    if (hit) return hit;
  }
  if (iso2) {
    const hit = BY_ISO2.get(iso2.toUpperCase());
    if (hit) return hit;
  }
  return null;
}
