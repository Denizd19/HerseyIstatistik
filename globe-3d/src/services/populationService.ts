import type { CountryMacroStat, LayerSourceMode } from './types';

export interface PopulationResponse {
  source: LayerSourceMode;
  updatedAt: number;
  countries: CountryMacroStat[];
  world: {
    population: number;
    popYear: number;
    birthRate: number;
    deathRate: number;
  };
}

export async function fetchPopulationData(): Promise<PopulationResponse> {
  const res = await fetch('/api/population', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Nüfus API hatası: ${res.status}`);
  }
  return (await res.json()) as PopulationResponse;
}
