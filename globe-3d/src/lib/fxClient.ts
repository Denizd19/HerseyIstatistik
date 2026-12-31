/**
 * Shared client-side FX fetch: single in-flight promise + short TTL cache so
 * multiple drawer components never fire duplicate `/api/fx` requests.
 */

export interface FxApiResponse {
  source?: string;
  sourceName?: string;
  base?: string;
  date?: string | null;
  rates?: Record<string, number> | null;
  note?: string;
}

const FX_CLIENT_TTL_MS = 10 * 60_000;

let fxCache: { data: FxApiResponse; expiresAt: number } | null = null;
let fxInFlight: Promise<FxApiResponse | null> | null = null;

export function getSharedFxUsd(): Promise<FxApiResponse | null> {
  if (fxCache && fxCache.expiresAt > Date.now()) {
    return Promise.resolve(fxCache.data);
  }
  if (fxInFlight) return fxInFlight;

  fxInFlight = fetch('/api/fx?base=USD')
    .then((r) => (r.ok ? (r.json() as Promise<FxApiResponse>) : null))
    .then((data) => {
      if (data?.rates) {
        fxCache = { data, expiresAt: Date.now() + FX_CLIENT_TTL_MS };
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      fxInFlight = null;
    });

  return fxInFlight;
}

export function getSharedFxUsdRates(): Promise<Record<string, number> | null> {
  return getSharedFxUsd().then((d) => d?.rates ?? null);
}
