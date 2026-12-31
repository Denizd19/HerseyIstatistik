import type { AdsbProviderId } from '@/lib/adsbProviders';
import type { FlightEnrichmentData, FlightTrack, LayerSourceMode } from './types';

const MAX_FLIGHTS = 10_500;

export type StreamConnectionStatus = 'live' | 'reconnecting' | 'fallback';

export interface FlightBatch {
  source: LayerSourceMode;
  provider?: AdsbProviderId | 'fallback';
  providerName?: string;
  cacheBackend?: 'redis-rest' | 'memory-pubsub';
  statusNote?: string;
  updatedAt: number;
  items: FlightTrack[];
}

export async function fetchFlightsRest(region?: {
  lat: number;
  lng: number;
  dist?: number;
}): Promise<FlightBatch> {
  const url = region
    ? `/api/flights?lat=${region.lat.toFixed(2)}&lng=${region.lng.toFixed(2)}&dist=${region.dist ?? 250}`
    : '/api/flights';
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Uçuş API hatası: ${res.status}`);
  }
  const data = (await res.json()) as FlightBatch;
  return {
    ...data,
    items: (data.items ?? []).slice(0, MAX_FLIGHTS),
  };
}

export async function fetchFlightEnrichment(
  icao24: string,
  callsign: string
): Promise<FlightEnrichmentData | null> {
  try {
    const params = new URLSearchParams({ icao24, callsign });
    const res = await fetch(`/api/flights/enrich?${params.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as FlightEnrichmentData;
  } catch {
    return null;
  }
}

/**
 * Connects to `/api/flights/stream` (SSE backed by Redis/memory pub/sub) and
 * maintains a 50s REST refresh to keep global snapshots warm. Supports optional
 * custom WebSocket URL (NEXT_PUBLIC_FLIGHT_WS_URL) with exponential backoff.
 */
export function subscribeToFlights(
  onBatch: (batch: FlightBatch) => void,
  onStatusChange?: (status: StreamConnectionStatus) => void
): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
  let es: EventSource | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let wsAttempt = 0;

  const wsUrl = process.env.NEXT_PUBLIC_FLIGHT_WS_URL;

  const emitStatus = (st: StreamConnectionStatus) => {
    if (!closed) onStatusChange?.(st);
  };

  const deliver = (payload: FlightBatch) => {
    if (closed) return;
    const items = (payload.items ?? []).slice(0, MAX_FLIGHTS);
    onBatch({ ...payload, items });
    emitStatus(payload.source === 'live' || payload.source === 'cache' ? 'live' : 'fallback');
  };

  const pollGlobal = async () => {
    if (closed) return;
    try {
      const batch = await fetchFlightsRest();
      deliver(batch);
    } catch {
      emitStatus('reconnecting');
    }
  };

  const startPolling = () => {
    if (closed || pollTimer) return;
    void pollGlobal();
    pollTimer = setInterval(() => {
      void pollGlobal();
    }, 50_000);
  };

  const connectSse = () => {
    if (closed || typeof EventSource === 'undefined') {
      startPolling();
      return;
    }
    try {
      es = new EventSource('/api/flights/stream');
      es.addEventListener('flights', (evt) => {
        try {
          const payload = JSON.parse(String((evt as MessageEvent).data)) as FlightBatch;
          if (payload.items && payload.items.length > 0) {
            deliver(payload);
          }
        } catch {
          // ignore malformed event
        }
      });
      es.onerror = () => {
        if (!closed) emitStatus('reconnecting');
      };
    } catch {
      // Fall back silently to REST polling
    }
    startPolling();
  };

  const connectWs = () => {
    if (!wsUrl || closed) {
      connectSse();
      return;
    }
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        wsAttempt = 0;
        emitStatus('live');
      };
      ws.onmessage = (evt) => {
        try {
          const payload = JSON.parse(String(evt.data)) as FlightBatch;
          deliver(payload);
        } catch {
          // ignore malformed frame
        }
      };
      ws.onclose = () => {
        if (closed) return;
        wsAttempt += 1;
        emitStatus('reconnecting');
        const delay = Math.min(30_000, 1500 * 2 ** Math.min(wsAttempt, 4));
        startPolling();
        retryTimer = setTimeout(connectWs, delay);
      };
      ws.onerror = () => {
        ws?.close();
      };
    } catch {
      connectSse();
    }
  };

  connectWs();

  return () => {
    closed = true;
    if (pollTimer) clearInterval(pollTimer);
    if (retryTimer) clearTimeout(retryTimer);
    ws?.close();
    es?.close();
  };
}
