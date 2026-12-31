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

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  const pubsub = getPubSubStatus();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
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
        connectedAt: Date.now(),
      });

      // Hydrate immediately from shared Redis/memory cache if warm
      const warm = await cacheGet<{ items: FlightTrack[]; provider: string }>(
        'opensky:global:all:v3'
      );
      if (warm && warm.data.items.length > 0) {
        send('flights', {
          source: 'cache' as LayerSourceMode,
          provider: warm.data.provider,
          updatedAt: warm.storedAt,
          items: warm.data.items,
        });
      }

      const unsubscribe = subscribeChannel<FlightBroadcastEvent>('flights:global', (evt) => {
        send('flights', evt);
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
