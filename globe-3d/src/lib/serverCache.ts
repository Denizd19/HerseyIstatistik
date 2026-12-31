interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  cachedAt: number;
}

const memoryStore = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const MAX_CACHE_ENTRIES = 1_000;

export function getCached<T>(key: string): { data: T; cachedAt: number } | null {
  const entry = memoryStore.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return { data: entry.data, cachedAt: entry.cachedAt };
}

/**
 * Singleflight TTL cache: coalesces concurrent cold-cache requests for the same key
 * into a single upstream fetch to prevent thundering-herd bursts.
 */
export async function getOrFetchCached<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cachedAt: number; fromCache: boolean }> {
  const hit = getCached<T>(key);
  if (hit) {
    return { data: hit.data, cachedAt: hit.cachedAt, fromCache: true };
  }

  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    const data = await existing;
    return { data, cachedAt: Date.now(), fromCache: true };
  }

  const promise = (async () => {
    try {
      const data = await fetcher();
      setCached(key, data, ttlMs);
      return data;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  const data = await promise;
  return { data, cachedAt: Date.now(), fromCache: false };
}

export interface SwrResult<T> {
  data: T;
  cachedAt: number;
  /** true when served from cache (fresh or stale) */
  fromCache: boolean;
  /** true when the entry was past its TTL but within the stale window */
  stale: boolean;
}

/**
 * Returns a cache entry even when expired, as long as it is younger than
 * `maxStaleMs`. Returns null on true miss or when the entry is too old.
 */
export function getStaleCached<T>(
  key: string,
  maxStaleMs = 6 * 60 * 60 * 1000
): { data: T; cachedAt: number; isFresh: boolean } | null {
  const entry = memoryStore.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  const now = Date.now();
  const age = now - entry.cachedAt;
  if (age > maxStaleMs) {
    memoryStore.delete(key);
    return null;
  }
  return { data: entry.data, cachedAt: entry.cachedAt, isFresh: now <= entry.expiresAt };
}

/**
 * Stale-While-Revalidate fetch:
 * - fresh cache hit  -> returns instantly, no upstream call
 * - stale cache hit  -> returns stale data instantly AND kicks a singleflight
 *                       background refresh (never blocks the response)
 * - cold miss        -> awaits the fetcher (coalesced via inFlightRequests)
 */
export async function swrFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  maxStaleMs = 6 * 60 * 60 * 1000
): Promise<SwrResult<T>> {
  const hit = getStaleCached<T>(key, maxStaleMs);
  if (hit) {
    if (!hit.isFresh) {
      // Background singleflight refresh — response is NOT blocked
      if (!inFlightRequests.has(key)) {
        const promise = fetcher()
          .then((data) => {
            setCached(key, data, ttlMs);
            return data;
          })
          .catch(() => {
            // keep serving stale data; upstream failure must not break reads
          })
          .finally(() => {
            inFlightRequests.delete(key);
          });
        inFlightRequests.set(key, promise);
      }
    }
    return { data: hit.data, cachedAt: hit.cachedAt, fromCache: true, stale: !hit.isFresh };
  }

  // Cold miss: coalesce concurrent requests for the same key
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  const promise =
    existing ??
    (async () => {
      try {
        const data = await fetcher();
        setCached(key, data, ttlMs);
        return data;
      } finally {
        inFlightRequests.delete(key);
      }
    })();
  if (!existing) inFlightRequests.set(key, promise);

  const data = await promise;
  return { data, cachedAt: Date.now(), fromCache: false, stale: false };
}

/** Fire-and-forget warm-up: populates the cache without blocking callers. */
export function warmCache<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): void {
  if (getCached<T>(key)) return;
  void swrFetch(key, ttlMs, fetcher).catch(() => {});
}

/** Cache-Control header value aligned with the server-side TTL. */
export function swrCacheControl(ttlSec: number, staleWhileRevalidateSec = ttlSec * 4): string {
  return `public, s-maxage=${ttlSec}, stale-while-revalidate=${staleWhileRevalidateSec}`;
}

const jsonStringCache = new Map<string, string>();
const JSON_STRING_CACHE_MAX = 200;

/**
 * Returns a Response with a memoized JSON.stringify result. Pass a key that
 * changes whenever the payload changes (e.g. `${cacheKey}:${cachedAt}`) so
 * warm/SWR hits skip serialization entirely — critical for multi-MB payloads.
 */
export function cachedJsonResponse(
  key: string,
  body: unknown,
  init?: { status?: number; headers?: Record<string, string> }
): Response {
  let s = jsonStringCache.get(key);
  if (s === undefined) {
    s = JSON.stringify(body);
    if (jsonStringCache.size >= JSON_STRING_CACHE_MAX) {
      const oldest = jsonStringCache.keys().next().value;
      if (oldest !== undefined) jsonStringCache.delete(oldest);
    }
    jsonStringCache.set(key, s);
  }
  return new Response(s, {
    status: init?.status ?? 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...init?.headers,
    },
  });
}

export function setCached<T>(key: string, data: T, ttlMs: number): void {
  // Aynı anahtar yeniden yazılıyorsa eski sıradan çıkar, böylece Map sırası LRU gibi davranır
  memoryStore.delete(key);
  if (memoryStore.size >= MAX_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, entry] of memoryStore) {
      if (now > entry.expiresAt) memoryStore.delete(k);
    }
    while (memoryStore.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = memoryStore.keys().next().value as string | undefined;
      if (oldestKey == null) break;
      memoryStore.delete(oldestKey);
    }
  }
  memoryStore.set(key, {
    data,
    cachedAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
  });
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 5000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
