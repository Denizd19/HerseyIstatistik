'use client';

import React, { useState } from 'react';
import { Check, Globe2, Map as MapIcon, Sparkles } from 'lucide-react';
import type { ProjectionMode } from '@/services/types';

export const PROJECTION_PREF_KEY = 'hersey:projectionMode:v1';

interface LandingModePickerProps {
  onSelect: (mode: ProjectionMode, remember: boolean) => void;
}

export default function LandingModePicker({ onSelect }: LandingModePickerProps) {
  const [remember, setRemember] = useState(true);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Görünüm Modu Seçimi"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/85 p-4 backdrop-blur-xl"
    >
      <div className="glass-hud relative w-full max-w-2xl overflow-hidden rounded-3xl border border-cyan-400/30 p-6 shadow-2xl shadow-cyan-950/50 sm:p-8">
        {/* Ambient Accent Glow */}
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="relative text-center">
          <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            <Sparkles className="h-3 w-3" />
            HerŞeyİstatistik • Küresel Canlı Platform
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Hangi Harita Görünümüyle Başlamak İstersiniz?
          </h1>
          <p className="mt-1.5 text-xs text-slate-400 sm:text-sm">
            İstediğiniz zaman üst çubuktaki <b className="text-slate-200">3D Küre / 2D Harita</b>{' '}
            düğmesiyle odağınızı ve katmanlarınızı kaybetmeden geçiş yapabilirsiniz.
          </p>
        </div>

        <div className="relative mt-6 grid gap-4 sm:grid-cols-2">
          {/* Option 1: 3D Globe */}
          <button
            type="button"
            onClick={() => onSelect('3d', remember)}
            className="group flex flex-col items-start rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-cyan-500/15 via-slate-900/75 to-slate-950/90 p-5 text-left transition hover:-translate-y-0.5 hover:border-cyan-300/70 hover:shadow-lg hover:shadow-cyan-500/15"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/20 text-cyan-300 transition group-hover:scale-105">
              <Globe2 className="h-6 w-6" />
            </div>
            <div className="mt-4 flex items-center gap-2">
              <span className="text-base font-bold text-white">3D Dünya Küresi</span>
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                WebGL
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Etkileşimli 3D WebGL küre, gece/gündüz güneş terminatörü, uydu yörüngeleri, 3D canlı
              uçuşlar ve küresel afet halkaları.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-cyan-300 group-hover:text-cyan-200">
              3D Küre ile Başla →
            </span>
          </button>

          {/* Option 2: 2D Flat Map */}
          <button
            type="button"
            onClick={() => onSelect('2d', remember)}
            className="group flex flex-col items-start rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/10 via-slate-900/75 to-slate-950/90 p-5 text-left transition hover:-translate-y-0.5 hover:border-emerald-300/65 hover:shadow-lg hover:shadow-emerald-500/15"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/20 text-emerald-300 transition group-hover:scale-105">
              <MapIcon className="h-6 w-6" />
            </div>
            <div className="mt-4 flex items-center gap-2">
              <span className="text-base font-bold text-white">2D Düz Harita</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
                HAFİF
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Tüm dünyayı tek bakışta izleme, akıcı yakınlaştırma/yatay kaydırma ve düşük GPU /
              sistem tüketimi.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-300 group-hover:text-emerald-200">
              2D Harita ile Başla →
            </span>
          </button>
        </div>

        {/* Remember Preference Checkbox */}
        <div className="relative mt-5 flex items-center justify-center">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300 select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={remember}
              onClick={() => setRemember((v) => !v)}
              className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                remember
                  ? 'border-cyan-400 bg-cyan-500/30 text-cyan-200'
                  : 'border-white/25 bg-white/5 text-transparent'
              }`}
            >
              <Check className="h-3 w-3" />
            </button>
            <span>Tercihimi hatırla (bir sonraki girişte doğrudan seçili modda aç)</span>
          </label>
        </div>
      </div>
    </div>
  );
}
