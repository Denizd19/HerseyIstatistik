import type { FlightEnrichmentData, FlightTrack, LayerSourceMode } from './types';

const MAX_FLIGHTS = 10_500;

export type StreamConnectionStatus = 'live' | 'reconnecting' | 'fallback';

export interface FlightBatch {
  source: LayerSourceMode;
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
 * Connects to an optional WebSocket feed (NEXT_PUBLIC_FLIGHT_WS_URL) with
 * exponential backoff, or polls the 50s-cached global `/api/flights` endpoint
 * (OpenSky global -> adsb.lol -> 720-flight corridor fallback).
 * Supports 10,000+ aircraft without overwriting global telemetry with small SSE mocks.
 */
export function subscribeToFlights(
  onBatch: (batch: FlightBatch) => void,
  onStatusChange?: (status: StreamConnectionStatus) => void
): () => void {
  let closed = false;
  let ws: WebSocket | null = null;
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

  const connectWs = () => {
    if (!wsUrl || closed) {
      startPolling();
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
      startPolling();
    }
  };

  connectWs();

  return () => {
    closed = true;
    if (pollTimer) clearInterval(pollTimer);
    if (retryTimer) clearTimeout(retryTimer);
    ws?.close();
  };
}
