import electionsRaw from '@/data/elections-2027.json';
import type { Election2027Record } from '@/services/types';

export const ELECTIONS_2027: Election2027Record[] = electionsRaw as Election2027Record[];

const byIso3 = new Map<string, Election2027Record>(
  ELECTIONS_2027.map((e) => [e.countryIso3.toUpperCase(), e])
);

const byIso2 = new Map<string, Election2027Record>(
  ELECTIONS_2027.map((e) => [e.countryIso2.toUpperCase(), e])
);

export function getElection2027ForCountry(iso3?: string | null, iso2?: string | null): Election2027Record | null {
  if (iso3) {
    const hit = byIso3.get(iso3.toUpperCase());
    if (hit) return hit;
  }
  if (iso2) {
    const hit = byIso2.get(iso2.toUpperCase());
    if (hit) return hit;
  }
  return null;
}

export function getActive2027Elections(): Election2027Record[] {
  return ELECTIONS_2027.filter((e) => e.hasElectionIn2027);
}
