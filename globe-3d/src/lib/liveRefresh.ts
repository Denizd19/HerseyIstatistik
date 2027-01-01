/**
 * Shared live-update gating, tiered polling presets, and diff helpers.
 * Kept pure so regression tests can cover them without a DOM.
 */

export type RefreshRatePreset = 'fast' | 'normal' | 'eco';
export type RefreshTier = 'high' | 'medium' | 'low';

export const REFRESH_RATE_LABELS: Record<RefreshRatePreset, string> = {
  fast: 'Hızlı',
  normal: 'Normal',
  eco: 'Ekonomik',
};

const TIER_INTERVALS_MS: Record<RefreshTier, Record<RefreshRatePreset, number>> = {
  high: { fast: 8_000, normal: 15_000, eco: 30_000 },
  medium: { fast: 30_000, normal: 60_000, eco: 120_000 },
  low: { fast: 5 * 60_000, normal: 10 * 60_000, eco: 15 * 60_000 },
};

/** Returns polling interval (ms) for a given frequency tier and user preset. */
export function getLayerPollingMs(
  tier: RefreshTier,
  preset: RefreshRatePreset = 'normal'
): number {
  return TIER_INTERVALS_MS[tier][preset] ?? TIER_INTERVALS_MS[tier].normal;
}

/** Whether background live refreshes/polling may run right now. */
export function isLiveUpdateAllowed(hidden: boolean, paused: boolean): boolean {
  return !hidden && !paused;
}

/** Exponential backoff delay (ms) for stream reconnect attempts. */
export function nextReconnectDelayMs(
  attempt: number,
  baseMs = 1000,
  maxMs = 30_000
): number {
  const safeAttempt = Number.isFinite(attempt) && attempt > 0 ? Math.floor(attempt) : 1;
  return Math.min(maxMs, baseMs * 2 ** Math.min(safeAttempt, 5));
}

/**
 * Exponential backoff for polling timers on consecutive fetch errors.
 * Returns `baseMs` when `consecutiveErrors === 0`, then doubles up to `maxMs`.
 */
export function nextPollingBackoffMs(
  baseMs: number,
  consecutiveErrors: number,
  maxMs = 5 * 60_000
): number {
  const errs = Number.isFinite(consecutiveErrors)
    ? Math.max(0, Math.floor(consecutiveErrors))
    : 0;
  if (errs === 0) return baseMs;
  return Math.min(maxMs, baseMs * 2 ** Math.min(errs, 5));
}

/** Human-readable "X sn önce" age label for the last successful sync. */
export function formatSyncAge(ageSec: number): string {
  if (!Number.isFinite(ageSec) || ageSec < 0) return '—';
  if (ageSec < 60) return `${Math.floor(ageSec)} sn önce`;
  const min = Math.floor(ageSec / 60);
  if (min < 60) return `${min} dk önce`;
  return `${Math.floor(min / 60)} sa önce`;
}

export interface EntityDiff<T extends { id: string }> {
  added: T[];
  updated: T[];
  removedIds: string[];
  changedCount: number;
}

/**
 * Computes minimal delta (added / updated / removed) between two keyed snapshots.
 */
export function computeEntityDiff<T extends { id: string }>(
  prev: T[],
  next: T[],
  fingerprint: (item: T) => string
): EntityDiff<T> {
  const prevMap = new Map(prev.map((item) => [item.id, fingerprint(item)]));
  const nextIds = new Set<string>();
  const added: T[] = [];
  const updated: T[] = [];

  for (const item of next) {
    nextIds.add(item.id);
    const prevFp = prevMap.get(item.id);
    if (prevFp === undefined) {
      added.push(item);
    } else if (prevFp !== fingerprint(item)) {
      updated.push(item);
    }
  }

  const removedIds: string[] = [];
  for (const item of prev) {
    if (!nextIds.has(item.id)) removedIds.push(item.id);
  }

  return {
    added,
    updated,
    removedIds,
    changedCount: added.length + updated.length + removedIds.length,
  };
}

/** Applies an EntityDiff onto a previous array without mutating it. */
export function applyEntityDiff<T extends { id: string }>(
  prev: T[],
  diff: EntityDiff<T>
): T[] {
  if (diff.changedCount === 0) return prev;
  const removed = new Set(diff.removedIds);
  const updatedMap = new Map(diff.updated.map((item) => [item.id, item]));
  const out: T[] = [];
  for (const item of prev) {
    if (removed.has(item.id)) continue;
    out.push(updatedMap.get(item.id) ?? item);
  }
  out.push(...diff.added);
  return out;
}
