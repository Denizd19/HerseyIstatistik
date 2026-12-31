/**
 * Server-start cache warm-up: fires the slow upstream-backed endpoints once in
 * the background so the first real user request is served from SWR cache.
 * Invoked from instrumentation.ts register() — server runtime only.
 */

let scheduled = false;

async function warmEndpoint(
  importer: () => Promise<{ GET: (req: Request) => Promise<Response> | Response }>,
  path: string
): Promise<void> {
  try {
    const mod = await importer();
    const req = new Request(`http://cache-warmup.local${path}`);
    await mod.GET(req);
  } catch {
    // warm-up is best-effort; never crash the server boot
  }
}

async function warmAll(): Promise<void> {
  await Promise.allSettled([
    warmEndpoint(() => import('@/app/api/news/route'), '/api/news'),
    warmEndpoint(() => import('@/app/api/eonet/route'), '/api/eonet'),
    warmEndpoint(() => import('@/app/api/satellites/route'), '/api/satellites'),
    warmEndpoint(() => import('@/app/api/flights/route'), '/api/flights'),
    warmEndpoint(() => import('@/app/api/fx/route'), '/api/fx?base=USD'),
    warmEndpoint(() => import('@/app/api/population/route'), '/api/population'),
    warmEndpoint(() => import('@/app/api/connectivity/route'), '/api/connectivity'),
  ]);
}

export function scheduleCacheWarmup(delayMs = 2500): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    void warmAll();
  }, delayMs);
}
