import { EventEmitter } from 'node:events';

interface CacheRecord<T> {
  value: T;
  storedAt: number;
  expiresAt: number;
}

type Subscriber = (payload: unknown) => void;

const globalStore = globalThis as unknown as {
  __herseyRedisMemCache?: Map<string, CacheRecord<unknown>>;
  __herseyPubSubBus?: EventEmitter;
};

const memCache =
  globalStore.__herseyRedisMemCache ?? new Map<string, CacheRecord<unknown>>();
if (!globalStore.__herseyRedisMemCache) {
  globalStore.__herseyRedisMemCache = memCache;
}

const bus = globalStore.__herseyPubSubBus ?? new EventEmitter();
bus.setMaxListeners(100);
if (!globalStore.__herseyPubSubBus) {
  globalStore.__herseyPubSubBus = bus;
}

export interface PubSubStatus {
  backend: 'redis-rest' | 'memory-pubsub';
  configuredRedisUrl: boolean;
}

export function getPubSubStatus(): PubSubStatus {
  const hasRedis = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
  return {
    backend: hasRedis ? 'redis-rest' : 'memory-pubsub',
    configuredRedisUrl: hasRedis,
  };
}

/**
 * Shared server cache with optional Upstash/Redis REST write-through and in-memory fallback.
 */
export async function cacheGet<T>(key: string): Promise<{ data: T; storedAt: number } | null> {
  const local = memCache.get(key);
  if (local && local.expiresAt > Date.now()) {
    return { data: local.value as T, storedAt: local.storedAt };
  }
  if (local) memCache.delete(key);

  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (restUrl && restToken) {
    try {
      const res = await fetch(`${restUrl.replace(/\/$/, '')}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${restToken}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) {
          const parsed = JSON.parse(json.result) as { value: T; storedAt: number };
          memCache.set(key, {
            value: parsed.value,
            storedAt: parsed.storedAt,
            expiresAt: Date.now() + 20_000,
          });
          return { data: parsed.value, storedAt: parsed.storedAt };
        }
      }
    } catch {
      // Fall through cleanly to caller
    }
  }
  return null;
}

export async function cacheSet<T>(key: string, value: T, ttlMs: number): Promise<void> {
  const now = Date.now();
  memCache.set(key, { value, storedAt: now, expiresAt: now + ttlMs });

  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (restUrl && restToken) {
    const ttlSec = Math.max(5, Math.round(ttlMs / 1000));
    try {
      await fetch(
        `${restUrl.replace(/\/$/, '')}/set/${encodeURIComponent(key)}?EX=${ttlSec}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${restToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ value, storedAt: now }),
          cache: 'no-store',
        }
      );
    } catch {
      // In-memory cache remains active
    }
  }
}

/**
 * Stale-while-revalidate lookup: returns the in-memory entry even when its TTL
 * has expired (up to `maxStaleMs` old). Redis-only deployments return null —
 * callers then fall back to the normal cold path. Expired entries are evicted.
 */
export async function cacheGetStale<T>(
  key: string,
  maxStaleMs = 10 * 60_000
): Promise<{ data: T; storedAt: number; stale: boolean } | null> {
  const local = memCache.get(key);
  if (!local) return null;
  const now = Date.now();
  if (now - local.storedAt > maxStaleMs) {
    memCache.delete(key);
    return null;
  }
  return { data: local.value as T, storedAt: local.storedAt, stale: now > local.expiresAt };
}

/**
 * Publishes a live telemetry event to all subscribed SSE clients.
 */
export function publishChannel<T>(channel: string, payload: T): void {
  bus.emit(channel, payload);
}

/**
 * Subscribes to a telemetry pub/sub channel and returns an unsubscribe cleanup function.
 */
export function subscribeChannel<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped: Subscriber = (payload) => listener(payload as T);
  bus.on(channel, wrapped);
  return () => {
    bus.off(channel, wrapped);
  };
}
