'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  Cable,
  CalendarDays,
  Flame,
  Globe2,
  MapPin,
  Plane,
  Search,
  Video,
  X,
} from 'lucide-react';
import { searchOmniIndex, type OmniResultKind, type OmniSearchHit } from '@/lib/omniSearch';
import type {
  CityInfo,
  CountryMacroStat,
  EarthquakeEvent,
  EonetEvent,
  FlightTrack,
  LiveWebcamItem,
  SubmarineCable,
} from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  countries: CountryMacroStat[];
  cities?: CityInfo[];
  flights: FlightTrack[];
  cameras: LiveWebcamItem[];
  cables: SubmarineCable[];
  earthquakes: EarthquakeEvent[];
  eonetEvents?: EonetEvent[];
}

export default function CommandPaletteModal({
  open,
  onClose,
  countries,
  cities = [],
  flights,
  cameras,
  cables,
  earthquakes,
  eonetEvents = [],
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const setActiveDrawerTab = useGlobeStore((s) => s.setActiveDrawerTab);
  const setLayerEnabled = useGlobeStore((s) => s.setLayerEnabled);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const hits = useMemo(
    () =>
      searchOmniIndex(
        query,
        { countries, cities, flights, cameras, earthquakes, eonetEvents, cables },
        16
      ),
    [query, countries, cities, flights, cameras, earthquakes, eonetEvents, cables]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleSelectHit = (hit: OmniSearchHit) => {
    const p = hit.payload;
    if (p.kind === 'country') {
      setLayerEnabled('population', true);
      selectEntity({ type: 'country', data: p.data });
      setActiveDrawerTab('overview');
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 1.25 });
    } else if (p.kind === 'city') {
      selectEntity({ type: 'city', data: p.data });
      setActiveDrawerTab('overview');
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 0.4 });
    } else if (p.kind === 'flight') {
      setLayerEnabled('flights', true);
      selectEntity({ type: 'flight', data: p.data });
      setActiveDrawerTab('radar');
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 0.75 });
    } else if (p.kind === 'airport') {
      setLayerEnabled('flights', true);
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 0.65 });
    } else if (p.kind === 'camera') {
      setLayerEnabled('webcams', true);
      openWebcam(p.data);
      setActiveDrawerTab('layers');
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 0.55 });
    } else if (p.kind === 'earthquake') {
      setLayerEnabled('earthquakes', true);
      selectEntity({ type: 'earthquake', data: p.data });
      setActiveDrawerTab('disasters');
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 0.85 });
    } else if (p.kind === 'eonet') {
      setLayerEnabled('eonet', true);
      selectEntity({ type: 'eonet', data: p.data });
      setActiveDrawerTab('disasters');
      flyTo({ lat: p.data.lat, lng: p.data.lng, altitude: 1.0 });
    } else if (p.kind === 'cable') {
      setLayerEnabled('submarineCables', true);
      selectEntity({ type: 'cable', data: p.data });
      setActiveDrawerTab('layers');
      flyTo({ lat: hit.lat, lng: hit.lng, altitude: 1.6 });
    } else if (p.kind === 'election') {
      setLayerEnabled('population', true);
      selectEntity({ type: 'country', data: p.country });
      setActiveDrawerTab('elections-news');
      flyTo({ lat: p.country.lat, lng: p.country.lng, altitude: 1.25 });
    }
    onClose();
  };

  const renderIcon = (kind: OmniResultKind) => {
    if (kind === 'country') return <Globe2 className="h-4 w-4 text-cyan-300" />;
    if (kind === 'city') return <MapPin className="h-4 w-4 text-sky-300" />;
    if (kind === 'flight') return <Plane className="h-4 w-4 text-sky-300" />;
    if (kind === 'airport') return <Building2 className="h-4 w-4 text-amber-300" />;
    if (kind === 'camera') return <Video className="h-4 w-4 text-rose-400" />;
    if (kind === 'cable') return <Cable className="h-4 w-4 text-indigo-300" />;
    if (kind === 'earthquake') return <Activity className="h-4 w-4 text-orange-400" />;
    if (kind === 'eonet') return <Flame className="h-4 w-4 text-red-400" />;
    return <CalendarDays className="h-4 w-4 text-emerald-300" />;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Küresel Komut Paleti"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#030712]/75 px-4 pt-20 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-hud w-full max-w-xl overflow-hidden rounded-2xl border border-cyan-400/35 shadow-2xl shadow-black/70"
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-cyan-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(Math.max(0, hits.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && hits[activeIndex]) {
                e.preventDefault();
                handleSelectHit(hits[activeIndex]!);
              }
            }}
            placeholder="Ülke, uçuş (THY), kamera (Tokyo, Oslo), afet, kablo veya 2027 seçimi ara..."
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Komut paletini kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[380px] divide-y divide-white/[0.05] overflow-y-auto p-1.5">
          {hits.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              &ldquo;{query}&rdquo; ile eşleşen küresel kayıt bulunamadı.
            </div>
          ) : (
            hits.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelectHit(item)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition ${
                  idx === activeIndex
                    ? 'bg-cyan-500/15 text-white'
                    : 'text-slate-200 hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {renderIcon(item.kind)}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{item.title}</div>
                    <div className="truncate text-[10px] text-slate-400">{item.subtitle}</div>
                  </div>
                </div>
                <span className="shrink-0 rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                  {item.badge}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-slate-950/60 px-4 py-2 font-mono text-[10px] text-slate-400">
          <span>↑↓ Gezin • Enter Odakla & Katmanı Aç • Esc Kapat</span>
          <span>Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
