interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  cachedAt: number;
}

const memoryStore = new Map<string, CacheEntry<unknown>>();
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
