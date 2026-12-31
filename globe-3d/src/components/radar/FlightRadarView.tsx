'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Building2,
  Camera,
  Globe2,
  Map as MapIcon,
  Plane,
  Radio,
  Satellite,
  Search,
  ShieldAlert,
  Ship,
  SlidersHorizontal,
  Wind,
  X,
} from 'lucide-react';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import FlightRadarMap2D from './FlightRadarMap2D';
import FlightTelemetryCard from './FlightTelemetryCard';
import {
  getAirportLiveDepartures,
  MAJOR_AIRPORTS,
  type MajorAirport,
} from '@/data/airports';
import { ADSB_PROVIDER_SPECS, type AdsbProviderId } from '@/lib/adsbProviders';
import { classifyFlightCallsign, FLIGHT_CATEGORY_META } from '@/lib/flightClassifier';
import type { CloudflareRadarCategory } from '@/app/api/cloudflare-radar/route';
import type {
  AuroraForecast,
  CountryMacroStat,
  FlightCategory,
  FlightTrack,
  LayerSourceMode,
  LiveWebcamItem,
  MaritimePort,
  MaritimeVessel,
  SatelliteOrbitItem,
} from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

const GlobeCanvas = dynamic(() => import('@/components/GlobeCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#030712] text-sm text-slate-300">
      3D WebGL Uçak Radarı yükleniyor...
    </div>
  ),
});

interface FlightRadarViewProps {
  flights: FlightTrack[];
  flightSource: LayerSourceMode;
  flightProvider: AdsbProviderId | 'fallback';
  flightProviderName: string;
  flightStatusNote: string;
  flightUpdatedAt: number;
  countries: CountryMacroStat[];
  satellites: SatelliteOrbitItem[];
  vessels: MaritimeVessel[];
  ports: MaritimePort[];
  cameras: LiveWebcamItem[];
  aurora: AuroraForecast | null;
}

interface CfRadarResponse {
  source: LayerSourceMode;
  category: CloudflareRadarCategory;
  labelTr: string;
  deprecated: boolean;
  descriptionTr: string;
  updatedAt: number;
  note: string;
  summary: unknown;
}

const CF_CATEGORIES: Array<{ id: CloudflareRadarCategory; label: string; deprecated?: boolean }> = [
  { id: 'netflows', label: 'NetFlows (top/ases)' },
  { id: 'ai', label: 'AI / Inference' },
  { id: 'annotations', label: 'Outages' },
  { id: 'bgp', label: 'BGP' },
  { id: 'bots', label: 'Bots' },
  { id: 'ct', label: 'CT' },
  { id: 'cves', label: 'CVEs / L7' },
  { id: 'geolocations', label: 'Geo' },
  { id: 'http', label: 'HTTP' },
];

export default function FlightRadarView({
  flights,
  flightSource,
  flightProvider,
  flightProviderName,
  flightStatusNote,
  flightUpdatedAt,
  countries,
  satellites,
  vessels,
  ports,
  cameras,
  aurora,
}: FlightRadarViewProps) {
  const [radarMode, setRadarMode] = useState<'2d' | '3d'>('2d');
  const [query, setQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState<FlightCategory | 'all'>('all');
  const [iconScale, setIconScale] = useState(1.1);

  const [showAirports, setShowAirports] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [showIss, setShowIss] = useState(true);
  const [showMaritime, setShowMaritime] = useState(false);
  const [showWebcams, setShowWebcams] = useState(false);
  const [showWindPressure, setShowWindPressure] = useState(false);
  const [showProvidersPanel, setShowProvidersPanel] = useState(false);
  const [showCfPanel, setShowCfPanel] = useState(false);

  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null);
  const [selectedAirport, setSelectedAirport] = useState<MajorAirport | null>(null);
  const [focusCoord, setFocusCoord] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [trailsMap, setTrailsMap] = useState<
    Record<string, Array<{ lat: number; lng: number; altM: number }>>
  >({});

  const [cfCategory, setCfCategory] = useState<CloudflareRadarCategory>('netflows');
  const [cfData, setCfData] = useState<CfRadarResponse | null>(null);
  const [cfLoading, setCfLoading] = useState(false);

  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const flyTo = useGlobeStore((s) => s.flyTo);

  // Build unique airline/country options from current telemetry
  const countryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of flights) {
      const c = (f.country || 'Bilinmiyor').trim();
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 35)
      .map(([name]) => name);
  }, [flights]);

  const filteredFlights = useMemo(() => {
    const q = query.trim().toUpperCase();
    return flights.filter((f) => {
      const cat = f.category ?? classifyFlightCallsign(f.callsign);
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (countryFilter !== 'ALL' && f.country !== countryFilter) return false;
      if (q) {
        const hit =
          f.callsign.toUpperCase().includes(q) ||
          (f.icao24 ?? f.id).toUpperCase().includes(q) ||
          f.origin.toUpperCase().includes(q) ||
          f.destination.toUpperCase().includes(q) ||
          f.country.toUpperCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [flights, query, countryFilter, categoryFilter]);

  const selectedFlight = useMemo(
    () => flights.find((f) => f.id === selectedFlightId) ?? null,
    [flights, selectedFlightId]
  );

  // Record rolling altitude-coded trail points for the selected flight
  useEffect(() => {
    if (!selectedFlight) return;
    setTrailsMap((prev) => {
      const existing = prev[selectedFlight.id] ?? [];
      const last = existing[existing.length - 1];
      if (
        last &&
        Math.abs(last.lat - selectedFlight.lat) < 0.005 &&
        Math.abs(last.lng - selectedFlight.lng) < 0.005
      ) {
        return prev;
      }
      const nextTrail = [
        ...existing.slice(-39),
        { lat: selectedFlight.lat, lng: selectedFlight.lng, altM: selectedFlight.altitudeM },
      ];
      return { ...prev, [selectedFlight.id]: nextTrail };
    });
  }, [selectedFlight]);

  // Fetch isolated Cloudflare Radar category only when panel is open
  useEffect(() => {
    if (!showCfPanel) return;
    let cancelled = false;
    setCfLoading(true);
    void fetch(`/api/cloudflare-radar?category=${encodeURIComponent(cfCategory)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json() as Promise<CfRadarResponse>)
      .then((json) => {
        if (!cancelled) setCfData(json);
      })
      .catch(() => {
        if (!cancelled) setCfData(null);
      })
      .finally(() => {
        if (!cancelled) setCfLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showCfPanel, cfCategory]);

  const airportDepartures = useMemo(() => {
    if (!selectedAirport) return [];
    return getAirportLiveDepartures(selectedAirport, flights, 140, 18);
  }, [selectedAirport, flights]);

  const handleFocusFlight = (f: FlightTrack) => {
    setSelectedFlightId(f.id);
    setFocusCoord({ lat: f.lat, lng: f.lng, zoom: 4.5 });
    flyTo({ lat: f.lat, lng: f.lng, altitude: 0.75 });
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#030816] pt-[74px]">
      {/* Main 2D or 3D Radar Canvas */}
      <div className="relative h-full w-full">
        {radarMode === '2d' ? (
          <FlightRadarMap2D
            flights={filteredFlights}
            selectedFlightId={selectedFlightId}
            selectedTrail={selectedFlight ? trailsMap[selectedFlight.id] ?? [] : []}
            iconScale={iconScale}
            showAirports={showAirports}
            showTrails={showTrails}
            showIss={showIss}
            showMaritime={showMaritime}
            showWebcams={showWebcams}
            satellites={satellites}
            vessels={vessels}
            cameras={cameras}
            focusCoord={focusCoord}
            onSelectFlight={(f) => setSelectedFlightId(f.id)}
            onSelectAirport={(ap) => setSelectedAirport(ap)}
            onSelectCamera={(cam) => openWebcam(cam)}
          />
        ) : (
          <GlobeCanvas
            earthquakes={[]}
            eonetEvents={[]}
            forestHotspots={[]}
            airQuality={[]}
            electricityZones={[]}
            aurora={aurora}
            countries={countries}
            flights={filteredFlights}
            vessels={showMaritime ? vessels : []}
            ports={showMaritime ? ports : []}
            satellites={showIss ? satellites : []}
            cables={[]}
            cyberThreats={[]}
            news={[]}
            epidemicData={null}
            connectivityData={null}
            cameras={showWebcams ? cameras : []}
          />
        )}
      </div>

      {/* Left / Top Aviation Control Strip */}
      <aside className="glass-hud fixed left-3 top-[86px] z-30 flex max-h-[calc(100vh-110px)] w-[310px] flex-col gap-2.5 overflow-y-auto rounded-2xl p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Plane className="h-4 w-4 text-sky-400" />
            <div>
              <div className="font-bold text-white">Bağımsız Uçak Radarı</div>
              <div className="font-mono text-[10px] text-sky-300">
                {filteredFlights.length.toLocaleString('tr-TR')} /{' '}
                {flights.length.toLocaleString('tr-TR')} aktif hava aracı
              </div>
            </div>
          </div>

          {/* 2D <-> 3D Radar Switch */}
          <div className="flex rounded-lg border border-white/10 bg-slate-900/90 p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => setRadarMode('2d')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 ${radarMode === '2d'
                ? 'bg-sky-500/25 text-sky-200'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              <MapIcon className="h-3 w-3" /> 2D
            </button>
            <button
              type="button"
              onClick={() => setRadarMode('3d')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 ${radarMode === '3d'
                ? 'bg-cyan-500/25 text-cyan-200'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              <Globe2 className="h-3 w-3" /> 3D
            </button>
          </div>
        </div>

        <ProvenanceBadge
          status={mapSourceModeToProvenance(flightSource)}
          sourceName={flightProviderName}
          updatedAt={flightUpdatedAt}
          note={flightStatusNote}
        />

        {/* Callsign / Flight Number Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Çağrı kodu / ICAO24 / Rota (örn. THY, FDX)"
            className="w-full rounded-xl border border-white/10 bg-slate-900/80 py-2 pl-8 pr-3 text-[11px] text-white placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none"
          />
        </div>

        {/* Airline / Country Filter */}
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-xl border border-white/10 bg-slate-900/80 px-2 py-1.5 text-[11px] text-slate-200 focus:border-sky-400/60 focus:outline-none"
          >
            <option value="ALL">Tüm Ülkeler / Kaynaklar</option>
            {countryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as FlightCategory | 'all')}
            className="rounded-xl border border-white/10 bg-slate-900/80 px-2 py-1.5 text-[11px] text-slate-200 focus:border-sky-400/60 focus:outline-none"
          >
            <option value="all">Tüm Kategoriler</option>
            {(Object.keys(FLIGHT_CATEGORY_META) as FlightCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {FLIGHT_CATEGORY_META[cat].labelTr}
              </option>
            ))}
          </select>
        </div>

        {/* Icon Size Control */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px]">
          <span className="flex items-center gap-1.5 text-slate-300">
            <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
            İkon Boyutu
          </span>
          <input
            type="range"
            min={0.6}
            max={2.2}
            step={0.1}
            value={iconScale}
            onChange={(e) => setIconScale(Number(e.target.value))}
            className="h-1.5 w-24 accent-sky-400"
          />
          <span className="w-8 text-right font-mono text-sky-300">{iconScale.toFixed(1)}x</span>
        </div>

        {/* Side Overlays Toggle Strip */}
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Radar & Yan Katmanlar
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => setShowAirports((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${showAirports
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-400'
                }`}
            >
              <Building2 className="h-3 w-3" /> Havalimanları
            </button>
            <button
              type="button"
              onClick={() => setShowTrails((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${showTrails
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-white/5 text-slate-400'
                }`}
            >
              <Plane className="h-3 w-3" /> İrtifa İzleri
            </button>
            <button
              type="button"
              onClick={() => setShowIss((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${showIss
                ? 'border-violet-400/40 bg-violet-500/15 text-violet-200'
                : 'border-white/10 bg-white/5 text-slate-400'
                }`}
            >
              <Satellite className="h-3 w-3" /> ISS (25544)
            </button>
            <button
              type="button"
              onClick={() => setShowMaritime((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${showMaritime
                ? 'border-teal-400/40 bg-teal-500/15 text-teal-200'
                : 'border-white/10 bg-white/5 text-slate-400'
                }`}
            >
              <Ship className="h-3 w-3" /> Deniz (AIS)
            </button>
            <button
              type="button"
              onClick={() => setShowWebcams((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${showWebcams
                ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                : 'border-white/10 bg-white/5 text-slate-400'
                }`}
            >
              <Camera className="h-3 w-3" /> Kameralar
            </button>
            <button
              type="button"
              onClick={() => setShowWindPressure((v) => !v)}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${showWindPressure
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                : 'border-white/10 bg-white/5 text-slate-400'
                }`}
            >
              <Wind className="h-3 w-3" /> Rüzgar / hPa
            </button>
          </div>
        </div>

        {/* Quick Hub Airport Selector */}
        <div>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Hızlı Havalimanı Kalkışları
          </div>
          <div className="flex flex-wrap gap-1">
            {MAJOR_AIRPORTS.slice(0, 8).map((ap) => (
              <button
                key={ap.iata}
                type="button"
                onClick={() => {
                  setSelectedAirport(ap);
                  setFocusCoord({ lat: ap.lat, lng: ap.lng, zoom: 4.2 });
                }}
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${selectedAirport?.iata === ap.iata
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
              >
                {ap.iata}
              </button>
            ))}
          </div>
        </div>

        {/* Diagnostics Buttons: ADS-B Providers + Cloudflare Radar */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setShowProvidersPanel((v) => !v)}
            className="flex items-center justify-center gap-1 rounded-xl border border-sky-400/30 bg-sky-500/10 py-1.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/20"
          >
            <Radio className="h-3 w-3" /> ADS-B Sağlayıcılar
          </button>
          <button
            type="button"
            onClick={() => setShowCfPanel((v) => !v)}
            className="flex items-center justify-center gap-1 rounded-xl border border-orange-400/30 bg-orange-500/10 py-1.5 text-[10px] font-semibold text-orange-200 hover:bg-orange-500/20"
          >
            <ShieldAlert className="h-3 w-3" /> Cloudflare Radar
          </button>
        </div>

        {showWindPressure && (
          <div className="rounded-xl border border-cyan-400/25 bg-cyan-950/30 p-2 text-[10px] text-cyan-200">
            Rüzgar & Deniz Seviyesi Basıncı (hPa) ızgara bağlamı aktif. 3D modda küresel rüzgar
            akışı ve basınç katmanları senkronize çalışır.
          </div>
        )}
      </aside>

      {/* Airport Live Departures Drawer */}
      {selectedAirport && (
        <section className="glass-hud fixed right-3 top-[86px] z-30 flex max-h-[340px] w-[330px] flex-col overflow-hidden rounded-2xl text-xs">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div>
              <div className="font-bold text-amber-200">
                ✈ {selectedAirport.iata} ({selectedAirport.icao}) — Canlı Kalkışlar
              </div>
              <div className="text-[10px] text-slate-400">
                {selectedAirport.name}, {selectedAirport.city}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedAirport(null);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Kalkış panelini kapat"
              className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 divide-y divide-white/5 overflow-y-auto">
            {airportDepartures.length === 0 ? (
              <div className="p-3 text-[11px] text-slate-400">
                140 NM yarıçapında aktif kalkış tespit edilmedi.
              </div>
            ) : (
              airportDepartures.map((d) => (
                <button
                  key={d.flight.id}
                  type="button"
                  onClick={() => handleFocusFlight(d.flight)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-white/5"
                >
                  <div>
                    <div className="font-mono font-bold text-white">{d.flight.callsign}</div>
                    <div className="text-[10px] text-slate-400">
                      {d.flight.origin} → {d.flight.destination} • {d.statusTr}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[10px]">
                    <div className="text-sky-300">{d.distanceNm} NM</div>
                    <div className="text-slate-400">
                      {Math.round(d.flight.altitudeM * 3.28084).toLocaleString('tr-TR')} ft
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      )}

      {/* ADS-B 6-Provider Quota & License Modal */}
      {showProvidersPanel && (
        <section className="glass-hud fixed left-[332px] top-[86px] z-30 max-h-[420px] w-[390px] overflow-y-auto rounded-2xl p-3 text-xs">
          <div className="mb-2 flex items-center justify-between">
            <div className="font-bold text-white">ADS-B Sağlayıcı Matrisi & Kota Kuralları</div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowProvidersPanel(false);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Sağlayıcı panelini kapat"
              className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2">
            {ADSB_PROVIDER_SPECS.map((p) => {
              const isActive = flightProvider === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-2 ${isActive
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/10 bg-white/5'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{p.name}</span>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
                      {isActive ? 'AKTİF' : p.requiresKey ? 'API KEY' : 'ANAHTARSIZ'}
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-slate-300">{p.rateLimitNote}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{p.licenseNote}</div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Isolated Cloudflare Radar Inspector */}
      {showCfPanel && (
        <section className="glass-hud fixed left-[332px] bottom-5 z-30 w-[410px] rounded-2xl p-3 text-xs">
          <div className="mb-2 flex items-center justify-between">
            <div className="font-bold text-orange-200">Cloudflare Radar (İzole Uç Noktalar)</div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowCfPanel(false);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Cloudflare panelini kapat"
              className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {CF_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCfCategory(c.id)}
                className={`rounded-md border px-1.5 py-0.5 text-[10px] ${cfCategory === c.id
                  ? c.deprecated
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                    : 'border-orange-400/60 bg-orange-500/20 text-orange-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          {cfLoading ? (
            <div className="text-[11px] text-slate-400">Cloudflare Radar sorgulanıyor...</div>
          ) : cfData ? (
            <div className="space-y-1.5">
              <ProvenanceBadge
                status={mapSourceModeToProvenance(cfData.source)}
                sourceName={`Cloudflare Radar • ${cfData.labelTr}`}
                updatedAt={cfData.updatedAt}
                note={cfData.note}
              />
              <div className="text-[10px] text-slate-300">{cfData.descriptionTr}</div>
              {cfData.summary != null && (
                <pre className="max-h-28 overflow-auto rounded-lg bg-slate-950/90 p-2 font-mono text-[9px] text-emerald-300">
                  {JSON.stringify(cfData.summary, null, 2).slice(0, 900)}
                </pre>
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* Draggable / Resizable / Opacity-Adjustable Flight Telemetry Card */}
      {selectedFlight && (
        <FlightTelemetryCard
          flight={selectedFlight}
          sourceMode={flightSource}
          providerName={flightProviderName}
          updatedAt={flightUpdatedAt}
          trail={trailsMap[selectedFlight.id] ?? []}
          onClose={() => setSelectedFlightId(null)}
          onFocusFlight={handleFocusFlight}
        />
      )}
    </div>
  );
}
