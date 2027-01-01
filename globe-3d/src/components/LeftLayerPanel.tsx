'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Anchor,
  Cable,
  ChevronLeft,
  ChevronRight,
  Flame,
  HeartPulse,
  Layers,
  Newspaper,
  Orbit,
  Pause,
  Plane,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trees,
  Users,
  Video,
  Wifi,
  Wind,
  Zap,
} from 'lucide-react';
import { WEBCAM_LOD_ALTITUDE_THRESHOLD } from '@/layers/webcamLayer';
import EpidemicControls from './EpidemicControls';
import WeatherControls from './WeatherControls';
import type {
  CountryMacroStat,
  EarthquakeEvent,
  EonetEvent,
  LayerId,
  LayerSourceMode,
  MaritimeVessel,
  PopulationMetric,
  SubmarineCable,
} from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore, type TrackedSourceKey } from '@/store/useGlobeStore';

interface LeftLayerPanelProps {
  countries: CountryMacroStat[];
  earthquakes: EarthquakeEvent[];
  eonetEvents: EonetEvent[];
  cables: SubmarineCable[];
  vessels: MaritimeVessel[];
}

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

interface LayerRowCfg {
  id: LayerId;
  label: string;
  icon: React.ElementType;
  accent: string;
  statusKey?: TrackedSourceKey;
}

const GROUPS: Array<{ title: string; items: LayerRowCfg[] }> = [
  {
    title: 'Jeoloji & Ekosistem',
    items: [
      { id: 'earthquakes', label: 'Canlı Depremler (USGS)', icon: Activity, accent: 'text-orange-400', statusKey: 'earthquakes' },
      { id: 'eonet', label: 'Doğal Olaylar (EONET)', icon: Flame, accent: 'text-red-400', statusKey: 'eonet' },
      { id: 'forestWatch', label: 'Orman İzleme (GFW)', icon: Trees, accent: 'text-amber-400', statusKey: 'forestWatch' },
    ],
  },
  {
    title: 'İklim, Enerji & Uzay Havası',
    items: [
      { id: 'airQuality', label: 'Hava Kalitesi (PM2.5)', icon: Wind, accent: 'text-emerald-400', statusKey: 'airQuality' },
      { id: 'electricity', label: 'Elektrik Karbon Yoğ.', icon: Zap, accent: 'text-yellow-300', statusKey: 'electricity' },
      { id: 'aurora', label: 'Aurora & Uzay Havası', icon: Sparkles, accent: 'text-emerald-300', statusKey: 'aurora' },
    ],
  },
  {
    title: 'Demografi & Ekonomi',
    items: [
      { id: 'population', label: 'Ülkeler (WB + WHO)', icon: Users, accent: 'text-cyan-300', statusKey: 'population' },
      { id: 'demography', label: 'Canlı Sayaç Motoru', icon: HeartPulse, accent: 'text-emerald-300' },
    ],
  },
  {
    title: 'Ulaşım, Denizcilik & Uzay',
    items: [
      { id: 'flights', label: 'Canlı Uçuşlar', icon: Plane, accent: 'text-sky-300', statusKey: 'flights' },
      { id: 'maritime', label: 'Gemi & Limanlar (AIS)', icon: Anchor, accent: 'text-teal-300', statusKey: 'maritime' },
      { id: 'iss', label: 'ISS & Uydular', icon: Orbit, accent: 'text-cyan-400', statusKey: 'iss' },
    ],
  },
  {
    title: 'Dijital Altyapı & Siber',
    items: [
      { id: 'submarineCables', label: 'Denizaltı Kabloları', icon: Cable, accent: 'text-indigo-300', statusKey: 'submarineCables' },
      { id: 'cyberThreats', label: 'Siber Saldırı Yayları', icon: ShieldAlert, accent: 'text-rose-400', statusKey: 'cyberThreats' },
      { id: 'connectivity', label: '4.5G/5G Kalite', icon: Wifi, accent: 'text-emerald-300', statusKey: 'connectivity' },
    ],
  },
  {
    title: 'Haber & Kameralar',
    items: [
      { id: 'news', label: 'Siyasi Haberler (GDELT)', icon: Newspaper, accent: 'text-violet-300', statusKey: 'news' },
      { id: 'webcams', label: 'Canlı Kameralar (LOD)', icon: Video, accent: 'text-rose-400' },
    ],
  },
];

const METRIC_OPTIONS: Array<[PopulationMetric, string]> = [
  ['population', 'Nüfus'],
  ['lifeExp', 'Yaşam'],
  ['gdpUsd', 'GSYİH'],
  ['inflation', 'Enflasyon'],
  ['carbonIntensity', 'Karbon'],
];

export default function LeftLayerPanel({
  countries,
  earthquakes,
  eonetEvents,
  cables,
  vessels,
}: LeftLayerPanelProps) {
  const open = useGlobeStore((s) => s.leftPanelOpen);
  const setOpen = useGlobeStore((s) => s.setLeftPanelOpen);
  const isLiveUpdates = useGlobeStore((s) => s.isLiveUpdates);
  const toggleLiveUpdates = useGlobeStore((s) => s.toggleLiveUpdates);
  const resetPreferences = useGlobeStore((s) => s.resetPreferences);
  const [query, setQuery] = useState('');

  const layers = useGlobeStore((s) => s.layers);
  const populationMetric = useGlobeStore((s) => s.populationMetric);
  const populationMode = useGlobeStore((s) => s.populationMode);
  const airQualityMode = useGlobeStore((s) => s.airQualityMode);
  const earthquakeFeed = useGlobeStore((s) => s.earthquakeFeed);
  const minMagnitude = useGlobeStore((s) => s.minMagnitude);
  const camera = useGlobeStore((s) => s.camera);
  const sourceStatus = useGlobeStore((s) => s.sourceStatus);

  const toggleLayer = useGlobeStore((s) => s.toggleLayer);
  const setPopulationMetric = useGlobeStore((s) => s.setPopulationMetric);
  const setPopulationMode = useGlobeStore((s) => s.setPopulationMode);
  const setAirQualityMode = useGlobeStore((s) => s.setAirQualityMode);
  const setEarthquakeFeed = useGlobeStore((s) => s.setEarthquakeFeed);
  const setMinMagnitude = useGlobeStore((s) => s.setMinMagnitude);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const searchResults = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (q.length < 2) return [];
    const results: Array<{ key: string; label: string; sub: string; action: () => void }> = [];

    for (const c of countries) {
      if (
        c.nameTr.toLocaleLowerCase('tr-TR').includes(q) ||
        c.iso3.toLocaleLowerCase('tr-TR') === q
      ) {
        results.push({
          key: `c-${c.iso3}`,
          label: c.nameTr,
          sub: `Ülke • ${c.iso3}`,
          action: () => {
            selectEntity({ type: 'country', data: c });
            flyTo({ lat: c.lat, lng: c.lng, altitude: 1.2 });
          },
        });
      }
      if (results.length >= 4) break;
    }

    for (const eq of earthquakes) {
      if (eq.place.toLocaleLowerCase('tr-TR').includes(q)) {
        results.push({
          key: `eq-${eq.id}`,
          label: `M ${eq.mag.toFixed(1)} ${eq.place}`,
          sub: 'Deprem',
          action: () => {
            selectEntity({ type: 'earthquake', data: eq });
            flyTo({ lat: eq.lat, lng: eq.lng, altitude: 0.9 });
          },
        });
      }
      if (results.length >= 7) break;
    }

    for (const ev of eonetEvents) {
      if (ev.title.toLocaleLowerCase('tr-TR').includes(q)) {
        results.push({
          key: `ev-${ev.id}`,
          label: ev.title,
          sub: ev.categoryLabelTr,
          action: () => {
            selectEntity({ type: 'eonet', data: ev });
            flyTo({ lat: ev.lat, lng: ev.lng, altitude: 1.0 });
          },
        });
      }
      if (results.length >= 9) break;
    }

    for (const cb of cables) {
      if (
        cb.name.toLocaleLowerCase('tr-TR').includes(q) ||
        cb.countries.some((x) => x.toLocaleLowerCase('tr-TR').includes(q))
      ) {
        const pt = cb.landingPoints[0];
        results.push({
          key: `cb-${cb.id}`,
          label: cb.name,
          sub: 'Fiber Kablo',
          action: () => {
            selectEntity({ type: 'cable', data: cb });
            if (pt) flyTo({ lat: pt.lat, lng: pt.lng, altitude: 1.4 });
          },
        });
      }
      if (results.length >= 11) break;
    }

    for (const v of vessels) {
      if (
        v.name.toLocaleLowerCase('tr-TR').includes(q) ||
        v.originPort.toLocaleLowerCase('tr-TR').includes(q) ||
        v.destPort.toLocaleLowerCase('tr-TR').includes(q)
      ) {
        results.push({
          key: `vs-${v.id}`,
          label: v.name,
          sub: `Gemi • ${v.vesselType}`,
          action: () => {
            selectEntity({ type: 'vessel', data: v });
            flyTo({ lat: v.lat, lng: v.lng, altitude: 1.1 });
          },
        });
      }
      if (results.length >= 12) break;
    }

    return results;
  }, [query, countries, earthquakes, eonetEvents, cables, vessels, selectEntity, flyTo]);

  const webcamsVisibleNow = camera.altitude < WEBCAM_LOD_ALTITUDE_THRESHOLD;
  const activeCount = Object.values(layers).filter(Boolean).length;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass-hud fixed left-3 top-[72px] z-30 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/50"
      >
        <Layers className="h-4 w-4 text-cyan-400" />
        <span>Katmanlar ({activeCount})</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <aside className="glass-hud fixed left-3 top-[72px] z-30 flex max-h-[calc(100vh-146px)] w-[278px] flex-col gap-2.5 overflow-y-auto rounded-2xl p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-200">
          <Layers className="h-3.5 w-3.5 text-cyan-400" />
          <span>Katman Kontrolü</span>
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
            {activeCount}/16
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleLiveUpdates}
            title={isLiveUpdates ? 'Canlı güncellemeleri duraklat' : 'Canlı güncellemeleri sürdür'}
            className={`rounded-lg border px-1.5 py-1 text-[10px] ${
              isLiveUpdates
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-400/35 bg-amber-500/15 text-amber-300'
            }`}
          >
            {isLiveUpdates ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => {
              resetPreferences();
              useEpidemicStore.getState().setEnabled(false);
            }}
            title="Varsayılana Sıfırla (tercihleri temizle)"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-1.5 py-1 text-[9px] font-semibold text-slate-300 hover:border-amber-400/45 hover:text-amber-200"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Sıfırla</span>
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Katman panelini daralt"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Global Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ülke, deprem, olay, kablo, gemi..."
          className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-1.5 pl-8 pr-2.5 text-[11px] text-white placeholder:text-slate-500 outline-none focus:border-cyan-400/60"
        />
        {searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-xl border border-cyan-500/35 bg-[#060a14]/96 p-1 shadow-2xl">
            {searchResults.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  r.action();
                  setQuery('');
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-slate-100 hover:bg-cyan-500/15"
              >
                <span className="truncate font-medium">{r.label}</span>
                <span className="shrink-0 text-[9px] text-slate-400">{r.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Categorized Layer Groups */}
      <div className="space-y-2.5">
        <WeatherControls />
        <EpidemicControls />
        {GROUPS.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <div className="px-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = layers[item.id];
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        (item.id === 'population' || item.id === 'connectivity') &&
                        !active &&
                        useEpidemicStore.getState().isEnabled
                      ) {
                        useEpidemicStore.getState().setEnabled(false);
                      }
                      toggleLayer(item.id);
                    }}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? item.accent : 'text-slate-600'}`} />
                      <span className="truncate text-[11px] font-semibold text-slate-100">
                        {item.label}
                      </span>
                    </div>
                    <span
                      className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${
                        active ? 'bg-cyan-500/80' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                          active ? 'left-3.5' : 'left-0.5'
                        }`}
                      />
                    </span>
                  </button>

                  {item.statusKey && (
                    <div className="mt-1 flex justify-end">
                      <StatusDot mode={sourceStatus[item.statusKey]} />
                    </div>
                  )}

                  {item.id === 'earthquakes' && active && (
                    <div className="mt-1.5 space-y-1.5 border-t border-white/10 pt-1.5">
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => setEarthquakeFeed('all_day')}
                          className={`rounded py-0.5 text-[10px] font-semibold ${
                            earthquakeFeed === 'all_day'
                              ? 'border border-orange-400/40 bg-orange-500/20 text-orange-200'
                              : 'bg-white/5 text-slate-400'
                          }`}
                        >
                          24 Saat
                        </button>
                        <button
                          type="button"
                          onClick={() => setEarthquakeFeed('significant_month')}
                          className={`rounded py-0.5 text-[10px] font-semibold ${
                            earthquakeFeed === 'significant_month'
                              ? 'border border-orange-400/40 bg-orange-500/20 text-orange-200'
                              : 'bg-white/5 text-slate-400'
                          }`}
                        >
                          30 Gün
                        </button>
                      </div>
                      <label className="block text-[9px] text-slate-400">
                        <div className="flex justify-between">
                          <span>Min. Büyüklük</span>
                          <span className="font-mono text-orange-300">M {minMagnitude.toFixed(1)}+</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={6}
                          step={0.5}
                          value={minMagnitude}
                          onChange={(e) => setMinMagnitude(Number(e.target.value))}
                          className="w-full accent-orange-400"
                        />
                      </label>
                    </div>
                  )}

                  {item.id === 'airQuality' && active && (
                    <div className="mt-1.5 grid grid-cols-2 gap-1 border-t border-white/10 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setAirQualityMode('hexbin')}
                        className={`rounded py-0.5 text-[10px] font-semibold ${
                          airQualityMode === 'hexbin'
                            ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        3D Hex Bin
                      </button>
                      <button
                        type="button"
                        onClick={() => setAirQualityMode('heatmap')}
                        className={`rounded py-0.5 text-[10px] font-semibold ${
                          airQualityMode === 'heatmap'
                            ? 'border border-amber-400/40 bg-amber-500/20 text-amber-200'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        Isı Haritası
                      </button>
                    </div>
                  )}

                  {item.id === 'population' && active && (
                    <div className="mt-1.5 space-y-1.5 border-t border-white/10 pt-1.5">
                      <div className="flex flex-wrap gap-1">
                        {METRIC_OPTIONS.map(([m, lbl]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPopulationMetric(m)}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                              populationMetric === m
                                ? 'border border-cyan-400/40 bg-cyan-500/20 text-cyan-200'
                                : 'bg-white/5 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => setPopulationMode('polygons')}
                          className={`rounded py-0.5 text-[9px] font-semibold ${
                            populationMode === 'polygons'
                              ? 'bg-white/15 text-white'
                              : 'bg-white/5 text-slate-400'
                          }`}
                        >
                          Poligon
                        </button>
                        <button
                          type="button"
                          onClick={() => setPopulationMode('heatmap')}
                          className={`rounded py-0.5 text-[9px] font-semibold ${
                            populationMode === 'heatmap'
                              ? 'bg-white/15 text-white'
                              : 'bg-white/5 text-slate-400'
                          }`}
                        >
                          Isı Haritası
                        </button>
                      </div>
                    </div>
                  )}

                  {item.id === 'webcams' && active && (
                    <div className="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[9px]">
                      <span className={webcamsVisibleNow ? 'font-semibold text-rose-300' : 'text-slate-500'}>
                        {webcamsVisibleNow ? '● Görünür' : `Gizli (alt ${camera.altitude.toFixed(2)})`}
                      </span>
                      {!webcamsVisibleNow && (
                        <button
                          type="button"
                          onClick={() => flyTo({ lat: 41.04, lng: 29.02, altitude: 0.58 })}
                          className="rounded border border-rose-400/40 bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-200"
                        >
                          Yakınlaş
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </aside>
  );
}
