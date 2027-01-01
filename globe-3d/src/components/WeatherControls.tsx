'use client';

import React, { useEffect } from 'react';
import {
  Cloud,
  CloudRain,
  Pause,
  Play,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { LayerSourceMode } from '@/services/types';
import { fetchOwmStatus } from '@/services/weather/owmService';
import {
  useWeatherStore,
  type CloudSatelliteSource,
  type WeatherLayerKey,
} from '@/store/useWeatherStore';

function MiniStatusDot({ mode }: { mode: LayerSourceMode }) {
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

function formatRadarTimeTr(unixSec: number | undefined): string {
  if (!unixSec) return '—';
  return new Date(unixSec * 1000).toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface WeatherRowCfg {
  key: WeatherLayerKey;
  label: string;
  sub: string;
  icon: React.ElementType;
  accent: string;
}

const WEATHER_ROWS: WeatherRowCfg[] = [
  {
    key: 'rainRadar',
    label: 'Yağış Radarı (RainViewer)',
    sub: 'Son 2 saat • 10 dk kareler',
    icon: CloudRain,
    accent: 'text-sky-400',
  },
  {
    key: 'clouds',
    label: 'Uydu Bulutları (GIBS / NOAA)',
    sub: 'Küresel kızılötesi örtü',
    icon: Cloud,
    accent: 'text-slate-200',
  },
  {
    key: 'windParticles',
    label: 'Rüzgar Akışı (Parçacıklar)',
    sub: 'Canlı akım çizgileri',
    icon: Wind,
    accent: 'text-teal-300',
  },
  {
    key: 'temperature',
    label: 'Sıcaklık / Basınç',
    sub: 'Küresel termal & izobar',
    icon: Thermometer,
    accent: 'text-amber-400',
  },
];

export default function WeatherControls() {
  const layers = useWeatherStore((s) => s.layers);
  const radarFrames = useWeatherStore((s) => s.radarFrames);
  const radarFrameIndex = useWeatherStore((s) => s.radarFrameIndex);
  const isRadarPlaying = useWeatherStore((s) => s.isRadarPlaying);
  const radarStatus = useWeatherStore((s) => s.radarStatus);
  const opacity = useWeatherStore((s) => s.opacity);
  const cloudSource = useWeatherStore((s) => s.cloudSource);
  const tempMetric = useWeatherStore((s) => s.tempMetric);
  const owmAvailable = useWeatherStore((s) => s.owmAvailable);
  const sourceStatus = useWeatherStore((s) => s.sourceStatus);

  const toggleWeatherLayer = useWeatherStore((s) => s.toggleWeatherLayer);
  const setRadarFrameIndex = useWeatherStore((s) => s.setRadarFrameIndex);
  const toggleRadarPlaying = useWeatherStore((s) => s.toggleRadarPlaying);
  const setOpacity = useWeatherStore((s) => s.setOpacity);
  const setCloudSource = useWeatherStore((s) => s.setCloudSource);
  const setTempMetric = useWeatherStore((s) => s.setTempMetric);
  const setOwmAvailable = useWeatherStore((s) => s.setOwmAvailable);

  // Detect optional server-side OWM_API_KEY once
  useEffect(() => {
    let cancelled = false;
    fetchOwmStatus().then((st) => {
      if (!cancelled) setOwmAvailable(st.owmAvailable);
    });
    return () => {
      cancelled = true;
    };
  }, [setOwmAvailable]);

  const anyActive = Object.values(layers).some(Boolean);
  const activeFrame = radarFrames[radarFrameIndex];

  const cloudSources: Array<{ id: CloudSatelliteSource; label: string }> = [
    { id: 'gibs', label: 'NASA GIBS' },
    { id: 'noaa', label: 'NOAA IR' },
    ...(owmAvailable ? [{ id: 'owm' as const, label: 'OWM' }] : []),
  ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[9px] font-bold uppercase tracking-widest text-sky-400/90">
          Atmosfer &amp; Hava Durumu
        </span>
        {anyActive && (
          <span className="font-mono text-[9px] text-cyan-300">
            %{Math.round(opacity * 100)}
          </span>
        )}
      </div>

      {WEATHER_ROWS.map((row) => {
        const Icon = row.icon;
        const active = layers[row.key];
        return (
          <div
            key={row.key}
            className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2"
          >
            <button
              type="button"
              onClick={() => toggleWeatherLayer(row.key)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${active ? row.accent : 'text-slate-600'}`}
                />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-semibold text-slate-100">
                    {row.label}
                  </div>
                  <div className="truncate text-[9px] text-slate-500">{row.sub}</div>
                </div>
              </div>
              <span
                className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${
                  active ? 'bg-sky-500/85' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                    active ? 'left-3.5' : 'left-0.5'
                  }`}
                />
              </span>
            </button>

            {active && (
              <div className="mt-1 flex justify-end">
                <MiniStatusDot mode={sourceStatus[row.key]} />
              </div>
            )}

            {/* RainViewer Mini Timeline */}
            {row.key === 'rainRadar' && active && (
              <div className="mt-1.5 space-y-1 border-t border-white/10 pt-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleRadarPlaying}
                    aria-label={isRadarPlaying ? 'Radarı duraklat' : 'Radarı oynat'}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-sky-500/20 text-sky-200 hover:bg-sky-500/35"
                  >
                    {isRadarPlaying ? (
                      <Pause className="h-3 w-3" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, radarFrames.length - 1)}
                    step={1}
                    value={radarFrameIndex}
                    disabled={radarFrames.length <= 1}
                    onChange={(e) => setRadarFrameIndex(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                  <span className="w-10 shrink-0 text-right font-mono text-[9px] text-sky-200 tabular-nums">
                    {formatRadarTimeTr(activeFrame?.time)}
                  </span>
                </div>
                <div className="text-[9px] text-slate-500">
                  {radarStatus === 'UNAVAILABLE'
                    ? 'RainViewer geçici olarak erişilemiyor (UNAVAILABLE)'
                    : radarFrames.length > 0
                    ? `Kare ${radarFrameIndex + 1}/${radarFrames.length} • Son 2 saat gözlem`
                    : 'RainViewer kareleri yükleniyor...'}
                </div>
              </div>
            )}

            {/* Satellite Clouds Source Selector */}
            {row.key === 'clouds' && active && (
              <div className="mt-1.5 space-y-1.5 border-t border-white/10 pt-1.5">
                <div className="flex gap-1">
                  {cloudSources.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setCloudSource(src.id)}
                      className={`flex-1 rounded py-0.5 text-[9px] font-semibold ${
                        cloudSource === src.id
                          ? 'border border-cyan-400/45 bg-cyan-500/20 text-cyan-200'
                          : 'bg-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>
                {cloudSource === 'gibs' && (
                  <div className="rounded bg-amber-500/10 px-1.5 py-1 text-[8.5px] leading-snug text-amber-200/90">
                    Not: NASA Terra gözlemleri 1 Aralık 2026&apos;da sona erdi; canlı bulut için Aqua/NOAA IR aktiftir.
                  </div>
                )}
              </div>
            )}

            {/* Temperature / Pressure Sub-mode */}
            {row.key === 'temperature' && active && (
              <div className="mt-1.5 grid grid-cols-2 gap-1 border-t border-white/10 pt-1.5">
                <button
                  type="button"
                  onClick={() => setTempMetric('temp')}
                  className={`rounded py-0.5 text-[9px] font-semibold ${
                    tempMetric === 'temp'
                      ? 'border border-amber-400/45 bg-amber-500/20 text-amber-200'
                      : 'bg-white/5 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Sıcaklık (°C)
                </button>
                <button
                  type="button"
                  onClick={() => setTempMetric('pressure')}
                  className={`rounded py-0.5 text-[9px] font-semibold ${
                    tempMetric === 'pressure'
                      ? 'border border-violet-400/45 bg-violet-500/20 text-violet-200'
                      : 'bg-white/5 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Basınç (hPa)
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Shared Opacity Slider (20% - 90%) */}
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2">
        <label className="block text-[9px] text-slate-400">
          <div className="mb-1 flex justify-between">
            <span>Katman Şeffaflığı</span>
            <span className="font-mono text-sky-300 tabular-nums">
              %{Math.round(opacity * 100)}
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={0.9}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="w-full accent-sky-400"
          />
        </label>
      </div>
    </div>
  );
}
