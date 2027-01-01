import { computeEntityDiff } from '@/lib/liveRefresh';
import { cacheGet, getPubSubStatus, subscribeChannel } from '@/lib/redisPubSub';
import type { FlightTrack, LayerSourceMode } from '@/services/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface FlightBroadcastEvent {
  source: LayerSourceMode;
  provider: string;
  updatedAt: number;
  items: FlightTrack[];
}

function flightFingerprint(f: FlightTrack): string {
  return `${f.lat.toFixed(3)},${f.lng.toFixed(3)},${Math.round(f.altitudeM)},${Math.round(f.headingDeg)},${Math.round(f.velocityMs)}`;
}

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  const pubsub = getPubSubStatus();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastItems: FlightTrack[] = [];

      const send = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      send('meta', {
        transport: 'sse',
        backend: pubsub.backend,
        diffSupported: true,
        connectedAt: Date.now(),
      });

      // Hydrate immediately from shared Redis/memory cache if warm
      const warm = await cacheGet<{ items: FlightTrack[]; provider: string }>(
        'opensky:global:all:v3'
      );
      if (warm && warm.data.items.length > 0) {
        lastItems = warm.data.items;
        send('flights', {
          source: 'cache' as LayerSourceMode,
          provider: warm.data.provider,
          updatedAt: warm.storedAt,
          items: warm.data.items,
        });
      }

      const unsubscribe = subscribeChannel<FlightBroadcastEvent>('flights:global', (evt) => {
        if (lastItems.length === 0) {
          lastItems = evt.items;
          send('flights', evt);
          return;
        }

        const diff = computeEntityDiff(lastItems, evt.items, flightFingerprint);
        lastItems = evt.items;
        if (diff.changedCount === 0) return;

        // Send minimal diff when smaller than full snapshot; otherwise full batch
        if (diff.added.length + diff.updated.length < evt.items.length * 0.65) {
          send('flights_diff', {
            source: evt.source,
            provider: evt.provider,
            updatedAt: evt.updatedAt,
            diff,
          });
        } else {
          send('flights', evt);
        }
      });

      const heartbeat = setInterval(() => {
        send('ping', { ts: Date.now() });
      }, 15_000);

      request.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
