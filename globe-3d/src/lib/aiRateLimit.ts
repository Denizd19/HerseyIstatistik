export const AI_INPUT_MIN_CHARS = 8;
export const AI_INPUT_MAX_CHARS = 6000;

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

const globalBuckets = globalThis as unknown as {
  __herseyAiRateBuckets?: Map<string, BucketEntry>;
};

const buckets = globalBuckets.__herseyAiRateBuckets ?? new Map<string, BucketEntry>();
if (!globalBuckets.__herseyAiRateBuckets) {
  globalBuckets.__herseyAiRateBuckets = buckets;
}

/**
 * Simple fixed-window IP/session rate limiter (default: 10 requests / 60 seconds).
 */
export function checkAiRateLimit(
  clientKey: string,
  maxRequests = 10,
  windowMs = 60_000,
  now = Date.now()
): RateLimitDecision {
  const existing = buckets.get(clientKey);
  if (!existing || existing.resetAt <= now) {
    buckets.set(clientKey, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSec: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function validateAiInput(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Analiz edilecek metin geçerli bir metin olmalıdır.' };
  }
  const text = raw.trim();
  if (text.length === 0) {
    return { ok: false, error: 'Lütfen analiz etmek için bir ülke, haber veya istatistik metni girin.' };
  }
  if (text.length < AI_INPUT_MIN_CHARS) {
    return {
      ok: false,
      error: `Girdi çok kısa (en az ${AI_INPUT_MIN_CHARS} karakter gerekli).`,
    };
  }
  if (text.length > AI_INPUT_MAX_CHARS) {
    return {
      ok: false,
      error: `Girdi çok uzun (en fazla ${AI_INPUT_MAX_CHARS.toLocaleString('tr-TR')} karakter desteklenir).`,
    };
  }
  return { ok: true, text };
}
