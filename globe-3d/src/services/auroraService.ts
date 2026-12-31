import type { AuroraForecast } from './types';

export async function fetchAuroraForecast(): Promise<AuroraForecast> {
  const res = await fetch('/api/aurora', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Aurora API hatası: ${res.status}`);
  return (await res.json()) as AuroraForecast;
}
