'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Globe2, Map as MapIcon, Plane, RefreshCw, Search, Sparkles } from 'lucide-react';
import { PROJECTION_PREF_KEY } from './LandingModePicker';
import {
  deterministicDemographyEngine,
  type DemographyAnchor,
} from '@/services/demographyCounterService';
import {
  formatSyncAge,
  REFRESH_RATE_LABELS,
  type RefreshRatePreset,
} from '@/lib/liveRefresh';
import type { StreamConnectionStatus, StreamTransport } from '@/services/flightService';
import type { AuroraForecast } from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

export type TopWorkspaceTab = 'overview' | 'flight-radar';

interface TopHudBarProps {
  worldAnchor: DemographyAnchor;
  earthquakeCount: number;
  eonetCount: number;
  flightCount: number;
  aurora: AuroraForecast | null;
  streamStatus: StreamConnectionStatus;
  streamTransport?: StreamTransport;
  flightProviderName?: string;
  activeTab: TopWorkspaceTab;
  onSelectTab: (tab: TopWorkspaceTab) => void;
  onOpenCommandPalette?: () => void;
  onOpenBriefing?: () => void;
}

const FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const FMT1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

export default function TopHudBar({
  worldAnchor,
  earthquakeCount,
  eonetCount,
  flightCount,
  aurora,
  streamStatus,
  streamTransport = 'none',
  flightProviderName = 'OpenSky / ADS-B',
  activeTab,
  onSelectTab,
  onOpenCommandPalette,
  onOpenBriefing,
}: TopHudBarProps) {
  const popRef = useRef<HTMLSpanElement>(null);
  const birthRef = useRef<HTMLSpanElement>(null);
  const deathRef = useRef<HTMLSpanElement>(null);
  const co2Ref = useRef<HTMLSpanElement>(null);
  const energyRef = useRef<HTMLSpanElement>(null);
  const forestRef = useRef<HTMLSpanElement>(null);
  const waterRef = useRef<HTMLSpanElement>(null);
  const netUsersRef = useRef<HTMLSpanElement>(null);
  const emailsRef = useRef<HTMLSpanElement>(null);
  const searchesRef = useRef<HTMLSpanElement>(null);
  const netEnergyRef = useRef<HTMLSpanElement>(null);
  const [showAllCounters, setShowAllCounters] = useState(false);

  const showDemography = useGlobeStore((s) => s.layers.demography);
  const projectionMode = useGlobeStore((s) => s.projectionMode);
  const setProjectionMode = useGlobeStore((s) => s.setProjectionMode);
  const livePaused = useGlobeStore((s) => s.livePaused);
  const lastSyncAt = useGlobeStore((s) => s.lastSyncAt);
  const toggleLivePaused = useGlobeStore((s) => s.toggleLivePaused);
  const refreshRate = useGlobeStore((s) => s.refreshRate);
  const setRefreshRate = useGlobeStore((s) => s.setRefreshRate);
  const triggerManualRefresh = useGlobeStore((s) => s.triggerManualRefresh);
  const [syncNow, setSyncNow] = useState(() => Date.now());

  // Re-render the "son senkron" age label every 5s without touching other UI
  useEffect(() => {
    const timer = setInterval(() => setSyncNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const handleProjectionSwitch = (mode: '3d' | '2d') => {
    setProjectionMode(mode);
    try {
      window.localStorage.setItem(PROJECTION_PREF_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!showDemography) return;
    let rafId = 0;
    let last = 0;

    const tick = (ts: number) => {
      if (document.visibilityState !== 'hidden' && ts - last >= 110) {
        last = ts;
        const s = deterministicDemographyEngine.computeSnapshot(worldAnchor);
        if (popRef.current) popRef.current.textContent = FMT.format(s.currentPopulation);
        if (birthRef.current) birthRef.current.textContent = `+${FMT.format(s.birthsToday)}`;
        if (deathRef.current) deathRef.current.textContent = `-${FMT.format(s.deathsToday)}`;
        if (co2Ref.current) co2Ref.current.textContent = FMT.format(s.co2TonsToday);
        if (energyRef.current) energyRef.current.textContent = FMT.format(s.energyMwhToday);
        if (forestRef.current) forestRef.current.textContent = FMT1.format(s.forestLossHaToday);
        if (waterRef.current) waterRef.current.textContent = FMT1.format(s.waterBillionLitersToday);
        if (netUsersRef.current) netUsersRef.current.textContent = FMT.format(s.internetUsersNow);
        if (emailsRef.current) emailsRef.current.textContent = FMT.format(s.emailsSentToday);
        if (searchesRef.current) searchesRef.current.textContent = FMT.format(s.searchesToday);
        if (netEnergyRef.current) netEnergyRef.current.textContent = FMT.format(s.internetEnergyMwhToday);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [worldAnchor, showDemography]);

  return (
    <header className="pointer-events-none fixed left-3 right-3 top-3 z-30 flex items-center gap-2.5">
      {/* Brand */}
      <div className="glass-hud pointer-events-auto flex shrink-0 items-center gap-2.5 rounded-2xl px-3.5 py-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
          <Globe2 className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-extrabold tracking-tight text-white">
            HerŞey<span className="text-cyan-400">İstatistik</span>{' '}
            <span className="rounded bg-cyan-500/20 px-1 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
              3D
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
            <span>Küresel Canlı İstihbarat</span>
            {(() => {
              const transportLabel =
                streamTransport === 'sse'
                  ? 'SSE canlı akış'
                  : streamTransport === 'ws'
                    ? 'WebSocket canlı akış'
                    : streamTransport === 'poll'
                      ? 'REST yoklama (15s)'
                      : 'bağlantı bekleniyor';
              const tooltip = `${livePaused ? 'Duraklatıldı — tıkla devam ettir' : 'Canlı güncellemeleri duraklat'} • Bağlantı: ${transportLabel} • Uçuş kaynağı: ${flightProviderName}`;
              if (livePaused) {
                return (
                  <button
                    type="button"
                    onClick={toggleLivePaused}
                    title={tooltip}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-px font-mono text-[9px] font-semibold text-amber-300 transition hover:bg-amber-500/25"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                    DURAKLATILDI
                  </button>
                );
              }
              if (streamStatus === 'reconnecting') {
                return (
                  <button
                    type="button"
                    onClick={toggleLivePaused}
                    title={tooltip}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-px font-mono text-[9px] font-semibold text-amber-300 transition hover:bg-amber-500/25"
                  >
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                    YENİDEN BAĞLANIYOR
                  </button>
                );
              }
              if (streamStatus === 'fallback') {
                return (
                  <button
                    type="button"
                    onClick={toggleLivePaused}
                    title={tooltip}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-px font-mono text-[9px] font-semibold text-sky-300 transition hover:bg-sky-500/25"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                    ÖNBELLEK
                  </button>
                );
              }
              return (
                <button
                  type="button"
                  onClick={toggleLivePaused}
                  title={tooltip}
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-px font-mono text-[9px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  LIVE · {formatSyncAge(Math.max(0, (syncNow - lastSyncAt) / 1000))}
                </button>
              );
            })()}
            <button
              type="button"
              onClick={triggerManualRefresh}
              title="Açık katmanları şimdi yenile"
              aria-label="Şimdi yenile"
              className="pointer-events-auto inline-flex items-center gap-0.5 rounded-md border border-white/10 bg-white/[0.04] px-1 py-px text-[9px] text-slate-300 hover:border-cyan-400/45 hover:text-cyan-200"
            >
              <RefreshCw className="h-2.5 w-2.5" />
            </button>
            <select
              value={refreshRate}
              onChange={(e) => setRefreshRate(e.target.value as RefreshRatePreset)}
              aria-label="Yenileme sıklığı"
              title="Yenileme sıklığı (Hızlı / Normal / Ekonomik)"
              className="pointer-events-auto rounded-md border border-white/10 bg-slate-900/90 px-1 py-px font-mono text-[9px] text-slate-300 focus:border-cyan-400/50 focus:outline-none"
            >
              {(Object.keys(REFRESH_RATE_LABELS) as RefreshRatePreset[]).map((preset) => (
                <option key={preset} value={preset}>
                  {REFRESH_RATE_LABELS[preset]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Standalone Top Workspace Tab Switcher */}
      <nav
        aria-label="Ana Çalışma Sekmeleri"
        className="glass-hud pointer-events-auto flex shrink-0 items-center gap-1 rounded-2xl p-1 text-[11px] font-semibold"
      >
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${activeTab === 'overview'
            ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
            : 'border border-transparent text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
        >
          <Globe2 className="h-3.5 w-3.5" />
          Küresel Pano
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('flight-radar')}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${activeTab === 'flight-radar'
            ? 'border border-sky-400/50 bg-sky-500/25 text-sky-100 shadow-sm shadow-sky-500/20'
            : 'border border-transparent text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
        >
          <Plane className="h-3.5 w-3.5 text-sky-400" />
          Uçak Radarı
          <span className="rounded-full bg-sky-500/20 px-1.5 py-px font-mono text-[10px] text-sky-300">
            {flightCount.toLocaleString('tr-TR')}
          </span>
        </button>

        <Link
          href="/ai"
          className="flex items-center gap-1 rounded-xl border border-violet-400/35 bg-violet-500/15 px-2.5 py-1.5 text-violet-200 transition hover:bg-violet-500/25"
          title="Küresel İstatistik & Haber AI Analizcisi"
        >
          <Sparkles className="h-3.5 w-3.5 text-violet-300" />
          AI Analiz
        </Link>

        {onOpenBriefing && (
          <button
            type="button"
            onClick={onOpenBriefing}
            className="hidden items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-amber-200 transition hover:bg-amber-500/25 lg:flex"
            title="Canlı verilerden tek tıkla 30 saniyelik AI küresel durum brifingi"
          >
            <Sparkles className="h-3 w-3 text-amber-300" />
            Brifing
          </button>
        )}

        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-slate-200 transition hover:border-cyan-400/45 hover:text-cyan-200"
            title="Küresel Komut Paleti (Ctrl+K)"
          >
            <Search className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden font-mono text-[10px] text-slate-400 sm:inline">Ctrl+K</span>
          </button>
        )}

        <div className="mx-0.5 h-5 w-px bg-white/15" />

        {/* Always-visible 3D Globe <-> 2D Map Switcher */}
        <div
          role="group"
          aria-label="3D ve 2D Harita Geçişi"
          className="flex items-center rounded-xl border border-white/10 bg-slate-900/75 p-0.5 text-[10px]"
        >
          <button
            type="button"
            onClick={() => handleProjectionSwitch('3d')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition ${projectionMode === '3d'
              ? 'bg-cyan-500/25 text-cyan-200'
              : 'text-slate-400 hover:text-white'
              }`}
            title="3D Dünya Küresi"
          >
            <Globe2 className="h-3 w-3" />
            3D Küre
          </button>
          <button
            type="button"
            onClick={() => handleProjectionSwitch('2d')}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition ${projectionMode === '2d'
              ? 'bg-emerald-500/25 text-emerald-200'
              : 'text-slate-400 hover:text-white'
              }`}
            title="2D Düz Harita"
          >
            <MapIcon className="h-3 w-3" />
            2D Harita
          </button>
        </div>
      </nav>

      {/* Worldometer + Internet Live Stats Ticker */}
      <div className="glass-hud pointer-events-auto flex min-w-0 flex-1 items-center gap-4 overflow-x-auto rounded-2xl px-4 py-2 text-[11px] tabular-nums">
        {showDemography && (
          <>
            <div className="shrink-0">
              <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-slate-400">
                <span>Dünya Nüfusu</span>
                <span
                  title="UN WPP / World Bank yıllık oranlarından deterministik model"
                  className="rounded border border-violet-400/40 bg-violet-500/15 px-1 font-mono text-[8px] font-bold text-violet-300"
                >
                  MODEL
                </span>
              </div>
              <span ref={popRef} className="font-mono font-bold text-white" />
            </div>
            <div className="h-5 w-px shrink-0 bg-white/10" />
            <div className="shrink-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">Bugün Doğan</div>
              <span ref={birthRef} className="font-mono font-bold text-emerald-400" />
            </div>
            <div className="shrink-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">Bugün Ölen</div>
              <span ref={deathRef} className="font-mono font-bold text-rose-400" />
            </div>
            <div className={showAllCounters ? 'contents' : 'hidden 2xl:contents'}>
              <div className="h-5 w-px shrink-0 bg-white/10" />
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">CO₂ (Ton)</div>
                <span ref={co2Ref} className="font-mono font-bold text-amber-300" />
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Enerji (MWh)</div>
                <span ref={energyRef} className="font-mono font-bold text-orange-300" />
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Orman (Ha)</div>
                <span ref={forestRef} className="font-mono font-bold text-rose-300" />
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Su (Ml. L)</div>
                <span ref={waterRef} className="font-mono font-bold text-cyan-300" />
              </div>
              <div className="h-5 w-px shrink-0 bg-white/10" />
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">İnternet Kullanıcısı</div>
                <span ref={netUsersRef} className="font-mono font-bold text-sky-300" />
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">E-Posta (Günlük)</div>
                <span ref={emailsRef} className="font-mono font-bold text-violet-300" />
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Arama (Günlük)</div>
                <span ref={searchesRef} className="font-mono font-bold text-teal-300" />
              </div>
              <div className="shrink-0">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">İnternet Enerji (MWh)</div>
                <span ref={netEnergyRef} className="font-mono font-bold text-amber-200" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAllCounters((v) => !v)}
              className="shrink-0 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[9px] font-semibold text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200 2xl:hidden"
              title="İkincil çevre ve internet sayaçlarını göster/gizle"
            >
              {showAllCounters ? 'Özet' : '+8 Sayaç'}
            </button>
            <div className="h-5 w-px shrink-0 bg-white/10" />
          </>
        )}
        <div className="shrink-0">
          <div className="text-[9px] uppercase tracking-wider text-slate-400">Aurora Kp</div>
          <span className="font-mono font-bold text-emerald-300">
            {aurora ? aurora.kpIndex.toFixed(1) : '—'}
          </span>
        </div>
        <div className="shrink-0">
          <div className="text-[9px] uppercase tracking-wider text-slate-400">24s Deprem</div>
          <span className="font-mono font-bold text-amber-400">{earthquakeCount}</span>
        </div>
        <div className="shrink-0">
          <div className="text-[9px] uppercase tracking-wider text-slate-400">Afet</div>
          <span className="font-mono font-bold text-orange-400">{eonetCount}</span>
        </div>
        <div className="shrink-0">
          <div className="text-[9px] uppercase tracking-wider text-slate-400">Uçuş</div>
          <span className="font-mono font-bold text-sky-300">{flightCount}</span>
        </div>
      </div>
    </header>
  );
}
