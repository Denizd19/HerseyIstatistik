'use client';

import React from 'react';
import { Activity, Flame, MapPin } from 'lucide-react';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import type { EarthquakeEvent, EarthquakeFeed, EonetEvent } from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

interface DisastersTabProps {
  earthquakes: EarthquakeEvent[];
  earthquakeBbox?: number[] | null;
  eonetEvents: EonetEvent[];
}

const QUICK_FEEDS: Array<{ id: EarthquakeFeed; label: string }> = [
  { id: 'all_day', label: 'Tümü (24s)' },
  { id: '2.5_day', label: 'M2.5+ (24s)' },
  { id: '4.5_week', label: 'M4.5+ (7g)' },
  { id: 'significant_month', label: 'Önemli (30g)' },
];

export default function DisastersTab({
  earthquakes,
  earthquakeBbox,
  eonetEvents,
}: DisastersTabProps) {
  const earthquakeFeed = useGlobeStore((s) => s.earthquakeFeed);
  const setEarthquakeFeed = useGlobeStore((s) => s.setEarthquakeFeed);
  const sourceStatus = useGlobeStore((s) => s.sourceStatus);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const flyToBbox = () => {
    if (!earthquakeBbox || earthquakeBbox.length < 4) return;
    const minLng = earthquakeBbox[0]!;
    const minLat = earthquakeBbox[1]!;
    const maxLng = earthquakeBbox[earthquakeBbox.length >= 6 ? 3 : 2]!;
    const maxLat = earthquakeBbox[earthquakeBbox.length >= 6 ? 4 : 3]!;
    flyTo({
      lat: (minLat + maxLat) / 2,
      lng: (minLng + maxLng) / 2,
      altitude: 1.45,
    });
  };

  return (
    <div className="space-y-3 text-xs tabular-nums">
      <ProvenanceBadge
        sourceName="USGS GeoJSON + NASA EONET v3"
        status={mapSourceModeToProvenance(sourceStatus.earthquakes)}
        updatedAt={Date.now()}
      />

      {/* Feed Selector */}
      <div className="flex flex-wrap gap-1">
        {QUICK_FEEDS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setEarthquakeFeed(f.id)}
            className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
              earthquakeFeed === f.id
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {f.label}
          </button>
        ))}
        {earthquakeBbox && earthquakeBbox.length >= 4 && (
          <button
            type="button"
            onClick={flyToBbox}
            className="ml-auto flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <MapPin className="h-3 w-3" /> BBox Odak
          </button>
        )}
      </div>

      {/* Top Earthquakes */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-amber-300">
          <span className="flex items-center gap-1">
            <Activity className="h-3.5 w-3.5" /> Son Depremler ({earthquakes.length})
          </span>
          <span className="text-slate-400">Tıkla & Odakla</span>
        </div>
        <div className="max-h-40 divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.02]">
          {earthquakes.slice(0, 10).map((eq) => (
            <button
              key={eq.id}
              type="button"
              onClick={() => {
                selectEntity({ type: 'earthquake', data: eq });
                flyTo({ lat: eq.lat, lng: eq.lng, altitude: 0.85 });
              }}
              className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-white/[0.05]"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-white">{eq.place}</div>
                <div className="font-mono text-[10px] text-slate-400">
                  Derinlik: {eq.depthKm.toFixed(1)} km • {eq.magType ?? 'ml'}
                  {eq.tsunami ? ' • TSUNAMİ' : ''}
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono font-bold text-amber-300">
                M {eq.mag.toFixed(1)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* NASA EONET Active Events */}
      <div>
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-orange-300">
          <Flame className="h-3.5 w-3.5" /> NASA EONET v3 Doğal Olaylar ({eonetEvents.length})
        </div>
        <div className="max-h-36 divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.02]">
          {eonetEvents.slice(0, 8).map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => {
                selectEntity({ type: 'eonet', data: ev });
                flyTo({ lat: ev.lat, lng: ev.lng, altitude: 1.0 });
              }}
              className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-white/[0.05]"
            >
              <span className="truncate text-slate-200">{ev.title}</span>
              <span className="shrink-0 rounded bg-orange-500/20 px-1.5 py-0.5 text-[9px] text-orange-200">
                {ev.categoryLabelTr}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
