'use client';

import React from 'react';
import { useWeatherStore } from '@/store/useWeatherStore';

export default function WeatherLegend() {
  const layers = useWeatherStore((s) => s.layers);
  const tempMetric = useWeatherStore((s) => s.tempMetric);

  const anyActive =
    layers.rainRadar || layers.temperature || layers.windParticles || layers.clouds;
  if (!anyActive) return null;

  return (
    <div
      aria-label="Hava Durumu Renk Skalası"
      className="glass-hud pointer-events-auto flex w-[290px] max-w-[90vw] flex-col gap-2 rounded-2xl p-2.5 text-[10px] tabular-nums"
    >
      <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
        Hava Durumu Lejantı
      </div>

      {layers.rainRadar && (
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] text-slate-300">
            <span>Yağış Radarı</span>
            <span className="font-mono text-sky-300">dBZ / mm/sa</span>
          </div>
          <div
            className="h-2 w-full rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #38bdf8 0%, #22c55e 32%, #eab308 60%, #ef4444 82%, #d946ef 100%)',
            }}
          />
          <div className="flex justify-between font-mono text-[8px] text-slate-400">
            <span>0.5</span>
            <span>5</span>
            <span>20</span>
            <span>50+</span>
            <span>Kar</span>
          </div>
        </div>
      )}

      {layers.temperature && tempMetric === 'temp' && (
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] text-slate-300">
            <span>Sıcaklık</span>
            <span className="font-mono text-amber-300">°C</span>
          </div>
          <div
            className="h-2 w-full rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #4f46e5 0%, #06b6d4 28%, #10b981 52%, #f59e0b 76%, #ef4444 100%)',
            }}
          />
          <div className="flex justify-between font-mono text-[8px] text-slate-400">
            <span>-30°</span>
            <span>-5°</span>
            <span>10°</span>
            <span>26°</span>
            <span>44°</span>
          </div>
        </div>
      )}

      {layers.temperature && tempMetric === 'pressure' && (
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] text-slate-300">
            <span>Basınç</span>
            <span className="font-mono text-violet-300">hPa</span>
          </div>
          <div
            className="h-2 w-full rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #9333ea 0%, #3b82f6 30%, #14b8a6 55%, #f59e0b 78%, #ef4444 100%)',
            }}
          />
          <div className="flex justify-between font-mono text-[8px] text-slate-400">
            <span>975</span>
            <span>995</span>
            <span>1013</span>
            <span>1026</span>
            <span>1040</span>
          </div>
        </div>
      )}

      {layers.windParticles && (
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] text-slate-300">
            <span>Rüzgar Hızı</span>
            <span className="font-mono text-teal-300">km/sa</span>
          </div>
          <div
            className="h-2 w-full rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #38bdf8 0%, #34d399 35%, #fbbf24 70%, #f43f5e 100%)',
            }}
          />
          <div className="flex justify-between font-mono text-[8px] text-slate-400">
            <span>0</span>
            <span>30</span>
            <span>60</span>
            <span>85+</span>
          </div>
        </div>
      )}

      {layers.clouds && (
        <div className="space-y-1">
          <div className="flex justify-between text-[9px] text-slate-300">
            <span>Uydu Bulut Örtüsü</span>
            <span className="font-mono text-slate-300">IR %</span>
          </div>
          <div
            className="h-2 w-full rounded-full border border-white/10"
            style={{
              background:
                'linear-gradient(90deg, rgba(148,163,184,0.15) 0%, rgba(226,232,240,0.65) 55%, #ffffff 100%)',
            }}
          />
          <div className="flex justify-between font-mono text-[8px] text-slate-400">
            <span>Açık</span>
            <span>Parçalı</span>
            <span>Yoğun</span>
          </div>
        </div>
      )}
    </div>
  );
}
