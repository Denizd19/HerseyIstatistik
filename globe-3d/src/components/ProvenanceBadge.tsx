'use client';

import React from 'react';
import type { LayerSourceMode } from '@/services/types';

export type ProvenanceStatus = 'LIVE' | 'CACHED' | 'MODEL' | 'FALLBACK' | 'UNAVAILABLE';

export function mapSourceModeToProvenance(
  mode: LayerSourceMode | 'model' | 'unavailable'
): ProvenanceStatus {
  if (mode === 'live') return 'LIVE';
  if (mode === 'cache') return 'CACHED';
  if (mode === 'model') return 'MODEL';
  if (mode === 'unavailable') return 'UNAVAILABLE';
  return 'FALLBACK';
}

interface ProvenanceBadgeProps {
  sourceName: string;
  status: ProvenanceStatus;
  updatedAt?: string | number | null;
  note?: string;
}

export default function ProvenanceBadge({
  sourceName,
  status,
  updatedAt,
  note,
}: ProvenanceBadgeProps) {
  const pillCls =
    status === 'LIVE'
      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
      : status === 'CACHED'
      ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300'
      : status === 'MODEL'
      ? 'border-violet-400/40 bg-violet-500/15 text-violet-300'
      : status === 'UNAVAILABLE'
      ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
      : 'border-amber-400/45 bg-amber-500/15 text-amber-300';

  let timeStr = '';
  if (updatedAt) {
    const dt = typeof updatedAt === 'number' ? new Date(updatedAt) : new Date(updatedAt);
    if (!Number.isNaN(dt.getTime())) {
      timeStr = dt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + ' / UTC ' +
        dt.toISOString().slice(11, 16);
    }
  }

  return (
    <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 py-1.5 text-[10px]">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-slate-300">{sourceName}</span>
        <span
          className={`shrink-0 rounded border px-1.5 py-px font-mono text-[9px] font-bold tracking-wider ${pillCls}`}
        >
          {status}
        </span>
      </div>
      {timeStr && (
        <div className="mt-0.5 font-mono text-[9px] text-slate-500 tabular-nums">
          Güncelleme: {timeStr}
        </div>
      )}
      {note && (
        <div className="mt-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-200/90">
          {note}
        </div>
      )}
    </div>
  );
}
