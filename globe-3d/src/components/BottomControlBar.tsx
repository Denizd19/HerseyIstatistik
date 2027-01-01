'use client';

import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Cloud,
  Globe,
  Grid,
  Map as MapIcon,
  MapPin,
  Moon,
  Pause,
  Play,
  Radar,
  RotateCcw,
  RotateCw,
  Share2,
  Sun,
  Sunset,
} from 'lucide-react';
import { serializeSceneDeepLink } from '@/lib/deepLink';
import type { GlobeLightingMode } from '@/services/types';
import { PROJECTION_PREF_KEY } from './LandingModePicker';
import { useGlobeStore } from '@/store/useGlobeStore';

interface BottomControlBarProps {
  hubOpen?: boolean;
  onToggleHub?: () => void;
  onOpenSources?: () => void;
}

export default function BottomControlBar({
  hubOpen = false,
  onToggleHub,
  onOpenSources,
}: BottomControlBarProps) {
  const [copied, setCopied] = useState(false);

  const projectionMode = useGlobeStore((s) => s.projectionMode);
  const lightingMode = useGlobeStore((s) => s.lightingMode);
  const showClouds = useGlobeStore((s) => s.showClouds);
  const showGraticules = useGlobeStore((s) => s.showGraticules);
  const autoRotate = useGlobeStore((s) => s.autoRotate);
  const layerDensity = useGlobeStore((s) => s.layerDensity);
  const selectedYear = useGlobeStore((s) => s.selectedYear);
  const isPlayingTimeline = useGlobeStore((s) => s.isPlayingTimeline);
  const camera = useGlobeStore((s) => s.camera);
  const layers = useGlobeStore((s) => s.layers);
  const selectedEntity = useGlobeStore((s) => s.selectedEntity);
  const compareCountryIso3 = useGlobeStore((s) => s.compareCountryIso3);
  const activeDrawerTab = useGlobeStore((s) => s.activeDrawerTab);
  const activeWebcam = useGlobeStore((s) => s.activeWebcam);

  const toggleProjectionMode = useGlobeStore((s) => s.toggleProjectionMode);
  const setLightingMode = useGlobeStore((s) => s.setLightingMode);
  const toggleClouds = useGlobeStore((s) => s.toggleClouds);
  const toggleGraticules = useGlobeStore((s) => s.toggleGraticules);
  const toggleAutoRotate = useGlobeStore((s) => s.toggleAutoRotate);
  const setLayerDensity = useGlobeStore((s) => s.setLayerDensity);
  const setSelectedYear = useGlobeStore((s) => s.setSelectedYear);
  const togglePlayTimeline = useGlobeStore((s) => s.togglePlayTimeline);
  const resetCamera = useGlobeStore((s) => s.resetCamera);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const handleToggleProjection = () => {
    const nextMode = projectionMode === '3d' ? '2d' : '3d';
    toggleProjectionMode();
    try {
      window.localStorage.setItem(PROJECTION_PREF_KEY, nextMode);
    } catch {
      // ignore storage errors
    }
  };

  const handleShare = async () => {
    const url = new URL(window.location.href);
    const params = serializeSceneDeepLink(
      {
        mode: projectionMode,
        year: selectedYear,
        camera,
        layers,
        countryIso3: selectedEntity?.type === 'country' ? selectedEntity.data.iso3 : null,
        cityId: selectedEntity?.type === 'city' ? selectedEntity.data.id : null,
        compareIso3: compareCountryIso3,
        tab: activeDrawerTab,
        camId: activeWebcam?.id ?? null,
      },
      url.searchParams
    );
    url.search = params.toString();

    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      window.history.replaceState(null, '', url.toString());
    }
  };

  const lightBtns: Array<{ mode: GlobeLightingMode; label: string; icon: React.ElementType }> = [
    { mode: 'solar', label: 'Solar', icon: Sunset },
    { mode: 'day', label: 'Gündüz', icon: Sun },
    { mode: 'night', label: 'Gece', icon: Moon },
  ];

  return (
    <footer className="pointer-events-none fixed bottom-3 left-3 right-3 z-30 flex justify-center">
      <div className="glass-hud pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-2xl px-3 py-2 text-[11px]">
        {/* 3D Globe <-> 2D Mercator Switch */}
        <button
          type="button"
          onClick={handleToggleProjection}
          title="3D Küre / 2D Mercator görünüm geçişi"
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 font-bold transition-colors ${projectionMode === '2d'
            ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
            : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
            }`}
        >
          {projectionMode === '3d' ? (
            <>
              <MapIcon className="h-3.5 w-3.5" />
              <span>2D Harita</span>
            </>
          ) : (
            <>
              <Globe className="h-3.5 w-3.5" />
              <span>3D Küre</span>
            </>
          )}
        </button>

        {onToggleHub && (
          <button
            type="button"
            onClick={onToggleHub}
            title="Uçaklar, Depremler ve 2026 Kaynak Operasyon Merkezi"
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 font-bold transition-colors ${hubOpen
              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              : 'border-white/15 bg-white/[0.05] text-slate-200 hover:border-cyan-400/45 hover:text-cyan-200'
              }`}
          >
            <Radar className="h-3.5 w-3.5" />
            <span>Operasyon</span>
          </button>
        )}

        <div className="h-5 w-px shrink-0 bg-white/10" />

        {/* Historical Time-Lapse Slider (1990–2026) */}
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1">
          <button
            type="button"
            onClick={togglePlayTimeline}
            aria-label={isPlayingTimeline ? 'Zaman akışını duraklat' : 'Zaman akışını başlat'}
            className="flex h-5 w-5 items-center justify-center rounded-md bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/35"
          >
            {isPlayingTimeline ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <input
            type="range"
            min={1990}
            max={2026}
            step={1}
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            aria-label="Tarihsel yıl seçici"
            className="w-20 accent-cyan-400 sm:w-24"
          />
          <span className="w-9 font-mono text-[10px] font-bold text-cyan-200 tabular-nums">
            {selectedYear}
          </span>
        </div>

        <div className="h-5 w-px shrink-0 bg-white/10" />

        {/* Solar Terminator / Day / Night */}
        {projectionMode === '3d' && (
          <>
            <div className="flex shrink-0 items-center rounded-xl border border-white/10 bg-white/[0.04] p-0.5">
              {lightBtns.map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLightingMode(mode)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition-colors ${lightingMode === mode
                    ? 'bg-cyan-500/25 text-cyan-200'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleClouds}
              className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2 py-1.5 font-semibold transition-colors ${showClouds
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
                }`}
              title="Bulut katmanı"
            >
              <Cloud className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleGraticules}
              className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2 py-1.5 font-semibold transition-colors ${showGraticules
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
                }`}
              title="Enlem/boylam ızgarası"
            >
              <Grid className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleAutoRotate}
              className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2 py-1.5 font-semibold transition-colors ${autoRotate
                ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
                }`}
              title="Otomatik döndürme"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>

            <div className="h-5 w-px shrink-0 bg-white/10" />
          </>
        )}

        {/* Density Slider */}
        <label className="hidden shrink-0 items-center gap-1.5 text-[10px] text-slate-400 md:flex">
          <span>Yoğunluk</span>
          <input
            type="range"
            min={0.3}
            max={1}
            step={0.1}
            value={layerDensity}
            onChange={(e) => setLayerDensity(Number(e.target.value))}
            className="w-14 accent-cyan-400"
          />
          <span className="w-7 font-mono text-slate-200">%{Math.round(layerDensity * 100)}</span>
        </label>

        <div className="hidden h-5 w-px shrink-0 bg-white/10 md:block" />

        {/* Quick Camera Reset & Türkiye Focus */}
        <button
          type="button"
          onClick={resetCamera}
          title="Kamerayı sıfırla"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1.5 font-semibold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => flyTo({ lat: 39.0, lng: 35.2, altitude: 0.72 })}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-rose-500/45 bg-rose-500/15 px-2.5 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/25"
        >
          <MapPin className="h-3.5 w-3.5" />
          <span>Türkiye</span>
        </button>

        {/* Shareable View Link */}
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-semibold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-300">Sahne bağlantısı kopyalandı</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              <span>Paylaş</span>
            </>
          )}
        </button>

        {onOpenSources && (
          <button
            type="button"
            onClick={onOpenSources}
            title="Veri Kaynakları ve Lisans Atıfları"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-semibold text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Kaynaklar</span>
          </button>
        )}
      </div>
    </footer>
  );
}
