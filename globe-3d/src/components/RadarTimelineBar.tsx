'use client';

import React from 'react';
import { CloudRain, Pause, Play, RefreshCw } from 'lucide-react';
import { fetchRainViewerMetadata, radarStatusToLayerSource } from '@/services/weather/rainViewerService';
import { useWeatherStore } from '@/store/useWeatherStore';

function formatLocalTime(unixSec: number | undefined): string {
  if (!unixSec) return '--:--';
  return new Date(unixSec * 1000).toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatUtcTime(unixSec: number | undefined): string {
  if (!unixSec) return '--:-- UTC';
  const d = new Date(unixSec * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm} UTC`;
}

export default function RadarTimelineBar() {
  const rainRadarEnabled = useWeatherStore((s) => s.layers.rainRadar);
  const radarFrames = useWeatherStore((s) => s.radarFrames);
  const radarFrameIndex = useWeatherStore((s) => s.radarFrameIndex);
  const isRadarPlaying = useWeatherStore((s) => s.isRadarPlaying);
  const radarStatus = useWeatherStore((s) => s.radarStatus);
  const opacity = useWeatherStore((s) => s.opacity);

  const toggleRadarPlaying = useWeatherStore((s) => s.toggleRadarPlaying);
  const setRadarFrameIndex = useWeatherStore((s) => s.setRadarFrameIndex);
  const setOpacity = useWeatherStore((s) => s.setOpacity);
  const setRadarMeta = useWeatherStore((s) => s.setRadarMeta);
  const setWeatherSourceStatus = useWeatherStore((s) => s.setWeatherSourceStatus);

  if (!rainRadarEnabled) return null;

  const activeFrame = radarFrames[radarFrameIndex];
  const isUnavailable = radarStatus === 'UNAVAILABLE' || radarFrames.length === 0;

  const badgeCls =
    radarStatus === 'LIVE'
      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
      : radarStatus === 'CACHED'
      ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
      : 'border-rose-400/40 bg-rose-500/15 text-rose-200';

  const handleManualRefresh = () => {
    void fetchRainViewerMetadata()
      .then((meta) => {
        setRadarMeta(
          meta.host,
          meta.past,
          radarStatusToLayerSource(meta.status),
          meta.status,
          meta.updatedAt
        );
      })
      .catch(() => {
        setRadarMeta('https://tilecache.rainviewer.com', [], 'fallback', 'UNAVAILABLE');
        setWeatherSourceStatus('rainRadar', 'fallback');
      });
  };

  return (
    <div
      role="region"
      aria-label="Yağış Radarı Son 2 Saat Zaman Çizelgesi"
      className="glass-hud pointer-events-auto fixed bottom-[76px] left-1/2 z-20 flex w-[min(640px,calc(100vw-24px))] -translate-x-1/2 flex-col gap-2 rounded-2xl border border-sky-400/25 px-3.5 py-2.5 text-[11px] text-slate-100 shadow-2xl tabular-nums"
    >
      {/* Top Row: Source badge, exact observation time (Local + UTC), Opacity */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CloudRain className="h-4 w-4 text-sky-400" />
          <span className="font-semibold text-white">Yağış Radarı</span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-slate-300">
            Son 2 Saat · Gözlem
          </span>
          <span
            className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold ${badgeCls}`}
          >
            RainViewer · {radarStatus}
          </span>
          <button
            type="button"
            onClick={handleManualRefresh}
            title="Radar karelerini yenile"
            aria-label="Radar karelerini yenile"
            className="rounded-md border border-white/10 bg-white/5 p-1 text-slate-300 hover:border-sky-400/40 hover:text-sky-200"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          {!isUnavailable ? (
            <div className="font-mono text-[10.5px] text-sky-200">
              <span>{formatLocalTime(activeFrame?.time)}</span>
              <span className="mx-1 text-slate-500">·</span>
              <span className="text-slate-300">{formatUtcTime(activeFrame?.time)}</span>
            </div>
          ) : (
            <span className="font-mono text-[10px] text-rose-300">
              Veri alınamıyor (sahte yağış çizilmez)
            </span>
          )}

          <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
            <span>Opaklık</span>
            <input
              type="range"
              min={0.2}
              max={0.9}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              aria-label="Yağış radarı opaklığı"
              className="w-16 accent-sky-400"
            />
            <span className="w-7 text-right font-mono text-sky-200">
              %{Math.round(opacity * 100)}
            </span>
          </label>
        </div>
      </div>

      {/* Middle Row: Play/Pause + Scrubber */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggleRadarPlaying}
          disabled={radarFrames.length <= 1}
          aria-label={isRadarPlaying ? 'Radarı duraklat' : 'Radarı oynat'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/20 text-sky-100 transition hover:bg-sky-500/35 disabled:opacity-40"
        >
          {isRadarPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>

        <input
          type="range"
          min={0}
          max={Math.max(0, radarFrames.length - 1)}
          step={1}
          value={radarFrameIndex}
          disabled={radarFrames.length <= 1}
          onChange={(e) => setRadarFrameIndex(Number(e.target.value))}
          aria-label="Son 2 saat radar karesi"
          className="w-full accent-sky-400"
        />

        <span className="w-12 shrink-0 text-right font-mono text-[10px] text-slate-300">
          {radarFrames.length > 0 ? `${radarFrameIndex + 1}/${radarFrames.length}` : '0/0'}
        </span>
      </div>

      {/* Bottom Row: Rain Intensity Legend */}
      <div className="flex items-center gap-2 text-[9px] text-slate-400">
        <span className="shrink-0">Hafif</span>
        <div
          className="h-1.5 flex-1 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, #38bdf8 0%, #22c55e 30%, #eab308 58%, #ef4444 82%, #d946ef 100%)',
          }}
        />
        <span className="shrink-0">Şiddetli / Kar</span>
      </div>
    </div>
  );
}
