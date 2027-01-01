import type { AdsbProviderId } from '@/lib/adsbProviders';
import {
  applyEntityDiff,
  nextReconnectDelayMs,
  type EntityDiff,
} from '@/lib/liveRefresh';
import type { FlightEnrichmentData, FlightTrack, LayerSourceMode } from './types';

const MAX_FLIGHTS = 10_500;

export type StreamConnectionStatus = 'live' | 'reconnecting' | 'fallback';
export type StreamTransport = 'sse' | 'poll' | 'ws' | 'none';

export interface FlightBatch {
  source: LayerSourceMode;
  provider?: AdsbProviderId | 'fallback';
  providerName?: string;
  cacheBackend?: 'redis-rest' | 'memory-pubsub';
  statusNote?: string;
  updatedAt: number;
  items: FlightTrack[];
}

export async function fetchFlightsRest(
  region?: {
    lat: number;
    lng: number;
    dist?: number;
  },
  signal?: AbortSignal
): Promise<FlightBatch> {
  const url = region
    ? `/api/flights?lat=${region.lat.toFixed(2)}&lng=${region.lng.toFixed(2)}&dist=${region.dist ?? 250}`
    : '/api/flights';
  const res = await fetch(url, { cache: 'no-store', signal });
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
  callsign: string,
  signal?: AbortSignal
): Promise<FlightEnrichmentData | null> {
  try {
    const params = new URLSearchParams({ icao24, callsign });
    const res = await fetch(`/api/flights/enrich?${params.toString()}`, {
      cache: 'no-store',
      signal,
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
  onStatusChange?: (status: StreamConnectionStatus) => void,
  onTransportChange?: (transport: StreamTransport) => void,
  pollIntervalMs = 15_000
): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
  let es: EventSource | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let sseRetryTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlightAbort: AbortController | null = null;
  let currentItems: FlightTrack[] = [];
  let wsAttempt = 0;
  let sseAttempt = 0;

  const wsUrl = process.env.NEXT_PUBLIC_FLIGHT_WS_URL;

  const emitStatus = (st: StreamConnectionStatus) => {
    if (!closed) onStatusChange?.(st);
  };

  const emitTransport = (t: StreamTransport) => {
    if (!closed) onTransportChange?.(t);
  };

  const deliver = (payload: FlightBatch) => {
    if (closed) return;
    const items = (payload.items ?? []).slice(0, MAX_FLIGHTS);
    currentItems = items;
    onBatch({ ...payload, items });
    emitStatus(payload.source === 'live' || payload.source === 'cache' ? 'live' : 'fallback');
  };

  const pollGlobal = async () => {
    if (closed) return;
    inFlightAbort?.abort();
    const ctrl = new AbortController();
    inFlightAbort = ctrl;
    try {
      const batch = await fetchFlightsRest(undefined, ctrl.signal);
      if (closed || ctrl.signal.aborted) return;
      emitTransport('poll');
      deliver(batch);
    } catch {
      if (!closed && !ctrl.signal.aborted) emitStatus('reconnecting');
    }
  };

  const startPolling = () => {
    if (closed || pollTimer) return;
    void pollGlobal();
    pollTimer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void pollGlobal();
    }, Math.max(5_000, pollIntervalMs));
  };

  const connectSseOnce = () => {
    if (closed || typeof EventSource === 'undefined') {
      startPolling();
      return;
    }
    try {
      es = new EventSource('/api/flights/stream');
      es.onopen = () => {
        sseAttempt = 0;
        emitTransport('sse');
      };
      es.addEventListener('flights', (evt) => {
        sseAttempt = 0;
        try {
          const payload = JSON.parse(String((evt as MessageEvent).data)) as FlightBatch;
          if (payload.items && payload.items.length > 0) {
            deliver(payload);
          }
        } catch {
          // ignore malformed event
        }
      });
      es.addEventListener('flights_diff', (evt) => {
        sseAttempt = 0;
        try {
          const payload = JSON.parse(String((evt as MessageEvent).data)) as Omit<
            FlightBatch,
            'items'
          > & { diff: EntityDiff<FlightTrack> };
          if (payload.diff && currentItems.length > 0) {
            const merged = applyEntityDiff(currentItems, payload.diff);
            deliver({ ...payload, items: merged });
          }
        } catch {
          // ignore malformed diff event
        }
      });
      es.onerror = () => {
        if (closed) return;
        emitStatus('reconnecting');
        try {
          es?.close();
        } catch {
          // ignore close errors
        }
        es = null;
        sseAttempt += 1;
        const delay = nextReconnectDelayMs(sseAttempt);
        sseRetryTimer = setTimeout(connectSseOnce, delay);
      };
    } catch {
      // Fall back silently to REST polling
    }
  };

  const connectSse = () => {
    connectSseOnce();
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
        emitTransport('ws');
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
    inFlightAbort?.abort();
    inFlightAbort = null;
    if (pollTimer) clearInterval(pollTimer);
    if (retryTimer) clearTimeout(retryTimer);
    if (sseRetryTimer) clearTimeout(sseRetryTimer);
    ws?.close();
    es?.close();
  };
}
