/**
 * Shared live-update gating helpers: visibility + user pause + SSE backoff.
 * Kept pure so regression tests can cover them without a DOM.
 */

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

/** Human-readable "X sn önce" age label for the last successful sync. */
export function formatSyncAge(ageSec: number): string {
  if (!Number.isFinite(ageSec) || ageSec < 0) return '—';
  if (ageSec < 60) return `${Math.floor(ageSec)} sn önce`;
  const min = Math.floor(ageSec / 60);
  if (min < 60) return `${min} dk önce`;
  return `${Math.floor(min / 60)} sa önce`;
}
