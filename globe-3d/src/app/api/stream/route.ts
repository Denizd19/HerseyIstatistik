import { generateSimulatedFlights } from '@/lib/fallbackData';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // stream already closed
        }
      };

      send('flights', {
        source: 'fallback',
        updatedAt: Date.now(),
        items: generateSimulatedFlights(),
      });

      const interval = setInterval(() => {
        send('flights', {
          source: 'fallback',
          updatedAt: Date.now(),
          items: generateSimulatedFlights(),
        });
      }, 3500);

      request.signal.addEventListener('abort', () => {
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          // ignore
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
