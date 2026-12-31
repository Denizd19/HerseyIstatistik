import type { ConnectivityPayload } from '@/services/types';

export async function fetchConnectivityData(): Promise<ConnectivityPayload> {
  const res = await fetch('/api/connectivity', { cache: 'no-store' });
  if (!res.ok) throw new Error(`4.5G/5G bağlantı API hatası: ${res.status}`);
  return (await res.json()) as ConnectivityPayload;
}
