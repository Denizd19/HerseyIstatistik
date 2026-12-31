'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  Cable,
  CalendarDays,
  Globe2,
  Plane,
  Search,
  Video,
  X,
} from 'lucide-react';
import { MAJOR_AIRPORTS } from '@/data/airports';
import { ELECTIONS_2027 } from '@/services/electionsService';
import type {
  CountryMacroStat,
  EarthquakeEvent,
  FlightTrack,
  LiveWebcamItem,
  SubmarineCable,
} from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  countries: CountryMacroStat[];
  flights: FlightTrack[];
  cameras: LiveWebcamItem[];
  cables: SubmarineCable[];
  earthquakes: EarthquakeEvent[];
}

interface PaletteItem {
  id: string;
  kind: 'country' | 'flight' | 'airport' | 'camera' | 'cable' | 'earthquake' | 'election';
  title: string;
  subtitle: string;
  badge: string;
  onSelect: () => void;
}

export default function CommandPaletteModal({
  open,
  onClose,
  countries,
  flights,
  cameras,
  cables,
  earthquakes,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const setActiveDrawerTab = useGlobeStore((s) => s.setActiveDrawerTab);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const out: PaletteItem[] = [];

    // 1) Countries
    for (const c of countries) {
      if (
        !q ||
        c.nameTr.toLocaleLowerCase('tr-TR').includes(q) ||
        c.iso3.toLowerCase().includes(q)
      ) {
        out.push({
          id: `country-${c.iso3}`,
          kind: 'country',
          title: c.nameTr,
          subtitle: `${c.region} • Nüfus: ${(c.population / 1e6).toFixed(1)}M`,
          badge: c.iso3,
          onSelect: () => {
            selectEntity({ type: 'country', data: c });
            setActiveDrawerTab('overview');
            flyTo({ lat: c.lat, lng: c.lng, altitude: 1.25 });
            onClose();
          },
        });
      }
      if (out.length >= (q ? 5 : 4)) break;
    }

    // 2) Live Cameras
    let camCount = 0;
    for (const cam of cameras) {
      if (
        !q ||
        cam.city.toLocaleLowerCase('tr-TR').includes(q) ||
        cam.countryName.toLocaleLowerCase('tr-TR').includes(q) ||
        cam.title.toLocaleLowerCase('tr-TR').includes(q)
      ) {
        out.push({
          id: `cam-${cam.id}`,
          kind: 'camera',
          title: cam.title,
          subtitle: `${cam.city}, ${cam.countryName} • ${cam.provider}`,
          badge: cam.streamType.toUpperCase(),
          onSelect: () => {
            flyTo({ lat: cam.lat, lng: cam.lng, altitude: 0.55 });
            openWebcam(cam);
            onClose();
          },
        });
        camCount += 1;
        if (camCount >= (q ? 4 : 2)) break;
      }
    }

    // 3) Live Flights
    if (q.length >= 2) {
      let fCount = 0;
      for (const f of flights) {
        if (
          f.callsign.toLowerCase().includes(q) ||
          (f.icao24 ?? f.id).toLowerCase().includes(q) ||
          f.origin.toLowerCase().includes(q) ||
          f.destination.toLowerCase().includes(q)
        ) {
          out.push({
            id: `flt-${f.id}`,
            kind: 'flight',
            title: `${f.callsign} (${f.origin} → ${f.destination})`,
            subtitle: `${Math.round(f.altitudeM * 3.28084).toLocaleString('tr-TR')} ft • ${Math.round(f.velocityMs * 1.94384)} kt`,
            badge: 'UÇUŞ',
            onSelect: () => {
              selectEntity({ type: 'flight', data: f });
              flyTo({ lat: f.lat, lng: f.lng, altitude: 0.75 });
              onClose();
            },
          });
          fCount += 1;
          if (fCount >= 4) break;
        }
      }
    }

    // 4) Major Airports
    let apCount = 0;
    for (const ap of MAJOR_AIRPORTS) {
      if (
        !q ||
        ap.iata.toLowerCase().includes(q) ||
        ap.icao.toLowerCase().includes(q) ||
        ap.city.toLocaleLowerCase('tr-TR').includes(q) ||
        ap.name.toLocaleLowerCase('tr-TR').includes(q)
      ) {
        out.push({
          id: `ap-${ap.iata}`,
          kind: 'airport',
          title: `${ap.iata} — ${ap.name}`,
          subtitle: `${ap.city} (${ap.countryIso2}) • ICAO: ${ap.icao}`,
          badge: 'HAVALİMANI',
          onSelect: () => {
            flyTo({ lat: ap.lat, lng: ap.lng, altitude: 0.65 });
            onClose();
          },
        });
        apCount += 1;
        if (apCount >= (q ? 3 : 2)) break;
      }
    }

    // 5) 2027 Elections
    if (q.length >= 2) {
      let elCount = 0;
      for (const el of ELECTIONS_2027) {
        if (
          el.hasElectionIn2027 &&
          (el.countryNameTr.toLocaleLowerCase('tr-TR').includes(q) ||
            el.electionType.toLocaleLowerCase('tr-TR').includes(q) ||
            q.includes('seçim') ||
            q.includes('secim') ||
            q.includes('2027'))
        ) {
          const countryObj = countries.find((c) => c.iso3 === el.countryIso3);
          if (countryObj) {
            out.push({
              id: `el-${el.countryIso3}`,
              kind: 'election',
              title: `2027 Seçimi: ${el.countryNameTr}`,
              subtitle: `${el.dateOrWindow} • ${el.status}`,
              badge: '2027',
              onSelect: () => {
                selectEntity({ type: 'country', data: countryObj });
                setActiveDrawerTab('elections-news');
                flyTo({ lat: countryObj.lat, lng: countryObj.lng, altitude: 1.25 });
                onClose();
              },
            });
            elCount += 1;
            if (elCount >= 3) break;
          }
        }
      }
    }

    // 6) Earthquakes & Cables
    if (q.length >= 2) {
      for (const eq of earthquakes.slice(0, 40)) {
        if (eq.place.toLocaleLowerCase('tr-TR').includes(q) || q.includes('deprem')) {
          out.push({
            id: `eq-${eq.id}`,
            kind: 'earthquake',
            title: `M ${eq.mag.toFixed(1)} — ${eq.place}`,
            subtitle: `Derinlik: ${eq.depthKm.toFixed(1)} km`,
            badge: 'DEPREM',
            onSelect: () => {
              selectEntity({ type: 'earthquake', data: eq });
              flyTo({ lat: eq.lat, lng: eq.lng, altitude: 0.85 });
              onClose();
            },
          });
          if (out.length >= 16) break;
        }
      }

      for (const c of cables) {
        if (c.name.toLocaleLowerCase('tr-TR').includes(q) || q.includes('kablo')) {
          const mid = c.coordinates[Math.floor(c.coordinates.length / 2)] ?? [20, 0];
          out.push({
            id: `cab-${c.id}`,
            kind: 'cable',
            title: c.name,
            subtitle: `${c.lengthKm.toLocaleString('tr-TR')} km • ${c.capacityTbps} Tbps`,
            badge: 'KABLO',
            onSelect: () => {
              selectEntity({ type: 'cable', data: c });
              flyTo({ lat: mid[0], lng: mid[1], altitude: 1.6 });
              onClose();
            },
          });
        }
      }
    }

    return out.slice(0, 14);
  }, [query, countries, cameras, flights, earthquakes, cables, selectEntity, setActiveDrawerTab, flyTo, openWebcam, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const renderIcon = (kind: PaletteItem['kind']) => {
    if (kind === 'country') return <Globe2 className="h-4 w-4 text-cyan-300" />;
    if (kind === 'flight') return <Plane className="h-4 w-4 text-sky-300" />;
    if (kind === 'airport') return <Building2 className="h-4 w-4 text-amber-300" />;
    if (kind === 'camera') return <Video className="h-4 w-4 text-rose-400" />;
    if (kind === 'cable') return <Cable className="h-4 w-4 text-indigo-300" />;
    if (kind === 'earthquake') return <Activity className="h-4 w-4 text-orange-400" />;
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
                setActiveIndex((i) => Math.min(Math.max(0, items.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && items[activeIndex]) {
                e.preventDefault();
                items[activeIndex]!.onSelect();
              }
            }}
            placeholder="Ülke, şehir, uçuş (THY), havalimanı (IST), kamera, kablo veya 2027 seçimi ara..."
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Komut paletini kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[380px] divide-y divide-white/[0.05] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              &ldquo;{query}&rdquo; ile eşleşen küresel kayıt bulunamadı.
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={item.onSelect}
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
          <span>↑↓ Gezin • Enter Odakla • Esc Kapat</span>
          <span>Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
