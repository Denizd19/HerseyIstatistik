import type { PointWeatherData } from '@/services/types';

export async function fetchPointWeather(
  lat: number,
  lng: number,
  label?: string,
  signal?: AbortSignal
): Promise<PointWeatherData> {
  const params = new URLSearchParams({
    lat: lat.toFixed(3),
    lng: lng.toFixed(3),
  });
  if (label) params.set('label', label);

  const res = await fetch(`/api/weather/point?${params.toString()}`, {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(`Noktasal hava durumu hatası: ${res.status}`);
  return (await res.json()) as PointWeatherData;
}
