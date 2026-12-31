'use client';

import React, { useRef } from 'react';
import { HeartPulse } from 'lucide-react';
import { ALL_DISEASE_IDS, DISEASE_VISUAL_META } from '@/layers/epidemicLayer';
import type { LayerSourceMode } from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore } from '@/store/useGlobeStore';

function StatusDot({ mode }: { mode: LayerSourceMode }) {
  const cls =
    mode === 'live'
      ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]'
      : mode === 'cache'
      ? 'bg-cyan-400'
      : 'bg-amber-400';
  const txt = mode === 'live' ? 'Canlı' : mode === 'cache' ? 'Önbellek' : 'Yedek';
  return (
    <span className="inline-flex items-center gap-1 text-[9px] text-slate-400">
      <span className={`h-1.5 w-1.5 rounded-full ${cls}`} />
      {txt}
    </span>
  );
}

export default function EpidemicControls() {
  const isEnabled = useEpidemicStore((s) => s.isEnabled);
  const selectedDisease = useEpidemicStore((s) => s.selectedDisease);
  const sourceStatus = useEpidemicStore((s) => s.sourceStatus);
  const toggleLayer = useEpidemicStore((s) => s.toggleLayer);
  const setDisease = useEpidemicStore((s) => s.setDisease);

  const activeMeta = DISEASE_VISUAL_META[selectedDisease];

  const autoDisabledPopRef = useRef<boolean>(false);

  const handleToggle = () => {
    const popStore = useGlobeStore.getState();
    if (!isEnabled) {
      // Salgın açılırken nüfus katmanını geçici olarak kapat; kapatırken geri yükle
      if (popStore.layers.population) {
        popStore.toggleLayer('population');
        autoDisabledPopRef.current = true;
      } else {
        autoDisabledPopRef.current = false;
      }
    } else if (autoDisabledPopRef.current && !useGlobeStore.getState().layers.population) {
      useGlobeStore.getState().toggleLayer('population');
      autoDisabledPopRef.current = false;
    }
    toggleLayer();
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[9px] font-bold uppercase tracking-widest text-rose-400/90">
          Salgın &amp; Sağlık Haritası
        </span>
        {isEnabled && (
          <span
            className="font-mono text-[9px] font-semibold"
            style={{ color: activeMeta.accentHex }}
          >
            {activeMeta.shortTr}
          </span>
        )}
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2">
        <button
          type="button"
          onClick={handleToggle}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex min-w-0 items-center gap-2">
            <HeartPulse
              className={`h-3.5 w-3.5 shrink-0 ${
                isEnabled ? 'text-rose-400' : 'text-slate-600'
              }`}
            />
            <div className="min-w-0">
              <div className="truncate text-[11px] font-semibold text-slate-100">
                Küresel Salgın Haritası
              </div>
              <div className="truncate text-[9px] text-slate-500">
                WHO GHO • Hastalık &amp; odak filtresi
              </div>
            </div>
          </div>
          <span
            className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${
              isEnabled ? 'bg-rose-500/85' : 'bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                isEnabled ? 'left-3.5' : 'left-0.5'
              }`}
            />
          </span>
        </button>

        {isEnabled && (
          <>
            <div className="mt-1 flex justify-end">
              <StatusDot mode={sourceStatus} />
            </div>

            <div className="mt-1.5 grid grid-cols-3 gap-1 border-t border-white/10 pt-1.5">
              {ALL_DISEASE_IDS.map((id) => {
                const m = DISEASE_VISUAL_META[id];
                const selected = selectedDisease === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDisease(id)}
                    className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[9px] font-semibold transition-colors ${
                      selected
                        ? 'border border-rose-400/50 bg-rose-500/20 text-white'
                        : 'bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                    style={
                      selected
                        ? {
                            borderColor: `${m.accentHex}88`,
                            backgroundColor: `${m.accentHex}28`,
                          }
                        : undefined
                    }
                  >
                    <span>{m.icon}</span>
                    <span className="truncate">{m.shortTr}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
