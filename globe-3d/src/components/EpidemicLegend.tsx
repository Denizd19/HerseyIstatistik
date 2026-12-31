'use client';

import React from 'react';
import { DISEASE_VISUAL_META } from '@/layers/epidemicLayer';
import type { EpidemicDiseasePayload } from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';

interface EpidemicLegendProps {
  epidemicData: EpidemicDiseasePayload | null;
}

export default function EpidemicLegend({ epidemicData }: EpidemicLegendProps) {
  const isEnabled = useEpidemicStore((s) => s.isEnabled);
  const selectedDisease = useEpidemicStore((s) => s.selectedDisease);

  if (!isEnabled) return null;

  const meta = DISEASE_VISUAL_META[selectedDisease];
  const hotspotCount = epidemicData?.hotspots.length ?? 0;

  return (
    <div
      aria-label="Salgın Haritası Renk Skalası"
      className="glass-hud pointer-events-auto flex w-[290px] max-w-[90vw] flex-col gap-1.5 rounded-2xl p-2.5 text-[10px] tabular-nums"
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] font-bold uppercase tracking-wider text-rose-300">
          {meta.icon} {meta.labelTr}
        </span>
        <span className="font-mono text-[9px] text-slate-400">
          {epidemicData?.unitLabel ?? meta.unitTr}
        </span>
      </div>

      <div
        className="h-2 w-full rounded-full"
        style={{
          background: `linear-gradient(90deg, ${meta.palette[0]} 0%, ${meta.palette[1]} 34%, ${meta.palette[2]} 68%, ${meta.palette[3]} 100%)`,
        }}
      />

      <div className="flex justify-between font-mono text-[8px] text-slate-400">
        <span>Düşük</span>
        <span>Orta</span>
        <span>Yüksek</span>
        <span>Kritik</span>
      </div>

      <div className="flex items-center justify-between border-t border-white/10 pt-1 text-[9px] text-slate-400">
        <span>Aktif Salgın Odağı</span>
        <span className="font-mono font-bold text-rose-300">{hotspotCount} bölge</span>
      </div>
    </div>
  );
}
