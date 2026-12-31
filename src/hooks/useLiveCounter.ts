import { useEffect, useRef } from 'react';
import { formatTrNumber } from '../utils/formatters';

interface UseLiveCounterOptions {
  baseValue: number;
  perSecondRate: number;
  precision?: number;
  prefix?: string;
  suffix?: string;
  /** Minimum interval between DOM writes in ms (default 150ms, pauses when tab hidden) */
  updateIntervalMs?: number;
}

/**
 * Anchor-based live counter hook:
 * Updates DOM textContent directly inside requestAnimationFrame with zero React
 * re-renders and automatically pauses when the browser tab is hidden.
 */
export function useLiveCounter({
  baseValue,
  perSecondRate,
  precision = 0,
  prefix = '',
  suffix = '',
  updateIntervalMs = 150,
}: UseLiveCounterOptions) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const baseTimestamp = Date.now();
    let lastTick = 0;
    let rafId = 0;

    const writeFormatted = () => {
      const elapsedSeconds = (Date.now() - baseTimestamp) / 1000;
      const currentValue = baseValue + elapsedSeconds * perSecondRate;
      el.textContent = `${prefix}${formatTrNumber(currentValue, precision)}${suffix}`;
    };

    writeFormatted();

    const step = (ts: number) => {
      if (document.visibilityState !== 'hidden' && ts - lastTick >= updateIntervalMs) {
        lastTick = ts;
        writeFormatted();
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [baseValue, perSecondRate, precision, prefix, suffix, updateIntervalMs]);

  return spanRef;
}
