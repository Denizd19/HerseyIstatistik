'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Crosshair,
  Globe,
  Layers,
  Map as MapIcon,
  Plane,
  X,
} from 'lucide-react';
import LayersCamerasTab from '@/components/drawer/LayersCamerasTab';
import ProvenanceBadge, {
  mapSourceModeToProvenance,
  type ProvenanceStatus,
} from '@/components/ProvenanceBadge';
import sources2026Raw from '@/data/sources-2026.json';
import { FLIGHT_CATEGORY_META } from '@/lib/flightClassifier';
import { findNearbyFlights } from '@/lib/flightProximity';
import type {
  EarthquakeEvent,
  EarthquakeFeed,
  FlightCategory,
  FlightTrack,
  LiveWebcamItem,
} from '@/services/types';
import { useGlobeStore, type TrackedSourceKey } from '@/store/useGlobeStore';

type HubTabId = 'flights' | 'earthquakes' | 'stats2026' | 'layers';

interface Source2026Entry {
  id: string;
  name: string;
  category: string;
  revisionDate: string;
  defaultStatus: ProvenanceStatus;
  storeKey?: TrackedSourceKey;
  note: string;
  warning?: string;
}

const SOURCES_2026 = sources2026Raw as Source2026Entry[];

interface OperationsHubPanelProps {
  open: boolean;
  onClose: () => void;
  flights: FlightTrack[];
  earthquakes: EarthquakeEvent[];
  earthquakeBbox: number[] | null;
  cameras: LiveWebcamItem[];
}

const MAG_TIERS = ['significant', '4.5', '2.5', '1.0', 'all'] as const;
const TIME_WINDOWS = [
  ['hour', '1 Saat'],
  ['day', '24 Saat'],
  ['week', '7 Gün'],
  ['month', '30 Gün'],
] as const;

const FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });

function DepthMagScatter({ earthquakes }: { earthquakes: EarthquakeEvent[] }) {
  if (earthquakes.length === 0) return null;
  const pts = earthquakes.slice(0, 80);
  const maxDepth = Math.max(100, ...pts.map((e) => e.depthKm));
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
      <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400">
        <span>Derinlik (km) – Büyüklük (M) Dağılımı</span>
        <span className="font-mono text-orange-300">{pts.length} olay</span>
      </div>
      <svg viewBox="0 0 280 76" className="h-20 w-full">
        <line x1="18" y1="64" x2="270" y2="64" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        <line x1="18" y1="8" x2="18" y2="64" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        {pts.map((eq) => {
          const x = 22 + Math.min(1, Math.max(0, eq.mag / 8.5)) * 244;
          const y = 10 + Math.min(1, Math.max(0, eq.depthKm / maxDepth)) * 52;
          const fill =
            eq.mag >= 6 ? '#f43f5e' : eq.mag >= 4.5 ? '#f59e0b' : '#38bdf8';
          return (
            <circle
              key={eq.id}
              cx={x}
              cy={y}
              r={Math.max(2, eq.mag * 0.55)}
              fill={fill}
              fillOpacity={0.75}
            />
          );
        })}
        <text x="20" y="74" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">M 0</text>
        <text x="246" y="74" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">M 8+</text>
        <text x="2" y="16" fill="#94a3b8" fontSize="7" fontFamily="monospace">0k</text>
        <text x="2" y="64" fill="#94a3b8" fontSize="7" fontFamily="monospace">{Math.round(maxDepth)}</text>
      </svg>
    </div>
  );
}

export default function OperationsHubPanel({
  open,
  onClose,
  flights,
  earthquakes,
  earthquakeBbox,
  cameras,
}: OperationsHubPanelProps) {
  const [tab, setTab] = useState<HubTabId>('flights');
  const [radiusNm, setRadiusNm] = useState<50 | 150 | 250>(150);
  const [flightCat, setFlightCat] = useState<FlightCategory | 'all'>('all');

  const camera = useGlobeStore((s) => s.camera);
  const sourceStatus = useGlobeStore((s) => s.sourceStatus);
  const earthquakeFeed = useGlobeStore((s) => s.earthquakeFeed);
  const projectionMode = useGlobeStore((s) => s.projectionMode);
  const setEarthquakeFeed = useGlobeStore((s) => s.setEarthquakeFeed);
  const toggleProjectionMode = useGlobeStore((s) => s.toggleProjectionMode);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const [magTier, timeWin] = earthquakeFeed.split('_') as [
    (typeof MAG_TIERS)[number],
    (typeof TIME_WINDOWS)[number][0],
  ];

  const nearbyFlights = useMemo(
    () => findNearbyFlights(flights, camera.lat, camera.lng, radiusNm, flightCat),
    [flights, camera.lat, camera.lng, radiusNm, flightCat]
  );

  const tsunamiCount = useMemo(
    () => earthquakes.filter((e) => e.tsunami).length,
    [earthquakes]
  );
  const alertCount = useMemo(
    () => earthquakes.filter((e) => e.alert && e.alert !== 'green').length,
    [earthquakes]
  );

  if (!open) return null;

  const focusBbox = () => {
    if (!earthquakeBbox || earthquakeBbox.length < 4) return;
    const minLng = earthquakeBbox[0]!;
    const minLat = earthquakeBbox[1]!;
    const maxLng = earthquakeBbox[earthquakeBbox.length >= 6 ? 3 : 2]!;
    const maxLat = earthquakeBbox[earthquakeBbox.length >= 6 ? 4 : 3]!;
    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    const span = Math.max(Math.abs(maxLat - minLat), Math.abs(maxLng - minLng));
    const altitude = Math.max(0.7, Math.min(2.6, 0.55 + span / 75));
    flyTo({ lat: centerLat, lng: centerLng, altitude });
  };

  return (
    <section
      aria-label="Küresel Operasyon Merkezi"
      className="glass-hud fixed bottom-[76px] left-1/2 z-40 flex max-h-[72vh] w-[540px] max-w-[94vw] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-cyan-500/35 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-200">
            Küresel Operasyon &amp; Doğrulama Merkezi
          </h2>
          <p className="text-[10px] text-slate-400">
            Odak: {camera.lat.toFixed(2)}°, {camera.lng.toFixed(2)}° • Alt {camera.altitude.toFixed(2)}
          </p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Operasyon merkezini kapat"
          className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 4 Focused Tabs */}
      <nav className="grid grid-cols-4 gap-1 border-b border-white/10 bg-white/[0.02] p-1.5 text-[10px]">
        {([
          ['flights', 'Uçaklar & Trafik', Plane],
          ['earthquakes', 'Depremler', Activity],
          ['stats2026', '2026 Kaynaklar', BarChart3],
          ['layers', 'Harita & Katman', Layers],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-colors ${
              tab === id
                ? 'border border-cyan-400/45 bg-cyan-500/20 text-cyan-100'
                : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </nav>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 text-xs">
        {/* TAB 1: Flights & Nearby Traffic */}
        {tab === 'flights' && (
          <div className="space-y-2.5 tabular-nums">
            <ProvenanceBadge
              sourceName={`OpenSky OAuth2 / adsb.lol / adsb.fi (${FMT.format(flights.length)} küresel uçak)`}
              status={mapSourceModeToProvenance(sourceStatus.flights)}
              updatedAt={Date.now()}
            />

            {/* Radius & Category Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {([50, 150, 250] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRadiusNm(r)}
                    className={`rounded-lg px-2 py-1 font-mono text-[10px] font-semibold ${
                      radiusNm === r
                        ? 'border border-sky-400/50 bg-sky-500/20 text-sky-100'
                        : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    {r} nm
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {([
                  ['all', 'Tümü'],
                  ['commercial', 'Ticari'],
                  ['cargo', 'Kargo'],
                  ['private', 'Özel'],
                  ['military', 'Askeri'],
                  ['helicopter', 'Heli'],
                ] as Array<[FlightCategory | 'all', string]>).map(([c, lbl]) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFlightCat(c)}
                    className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                      flightCat === c
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-[10px] text-slate-400">
              Seçili odağın <b className="text-sky-300">{radiusNm} nm</b> çevresinde{' '}
              <b className="text-white">{nearbyFlights.length}</b> uçak bulundu
            </div>

            <div className="max-h-60 space-y-1 overflow-y-auto pr-0.5">
              {nearbyFlights.slice(0, 35).map(({ flight, distanceNm, category }) => (
                <button
                  key={flight.id}
                  type="button"
                  onClick={() => {
                    selectEntity({ type: 'flight', data: flight });
                    flyTo({ lat: flight.lat, lng: flight.lng, altitude: 0.75 });
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-left hover:border-sky-400/45 hover:bg-sky-500/10"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: FLIGHT_CATEGORY_META[category].colorHex }}
                    />
                    <span className="font-mono font-bold text-white">{flight.callsign}</span>
                    <span className="text-[9px] text-slate-400">
                      {FLIGHT_CATEGORY_META[category].labelTr}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-[10px] text-slate-300">
                    <span className="text-sky-300">{distanceNm.toFixed(0)} nm</span>
                    <span>{FMT.format(flight.altitudeM)} m</span>
                    <span>{FMT.format(flight.velocityMs * 1.944)} kt</span>
                    <span>{Math.round(flight.headingDeg)}°</span>
                  </div>
                </button>
              ))}
              {nearbyFlights.length === 0 && (
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-center text-[11px] text-slate-400">
                  Bu yarıçapta eşleşen uçuş bulunamadı. Yarıçapı 250 nm yapabilir veya yoğun bir hava koridoruna odaklanabilirsiniz.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Full USGS Earthquake Module */}
        {tab === 'earthquakes' && (
          <div className="space-y-2.5 tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1">
                <ProvenanceBadge
                  sourceName={`USGS GeoJSON (${earthquakeFeed})`}
                  status={mapSourceModeToProvenance(sourceStatus.earthquakes)}
                  updatedAt={Date.now()}
                />
              </div>
              {earthquakeBbox && (
                <button
                  type="button"
                  onClick={focusBbox}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-orange-400/45 bg-orange-500/15 px-2.5 py-2 text-[10px] font-semibold text-orange-200 hover:bg-orange-500/25"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>BBox Odakla</span>
                </button>
              )}
            </div>

            {/* Magnitude Tier x Time Window Selectors */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Büyüklük Eşiği</div>
                <div className="flex flex-wrap gap-1">
                  {MAG_TIERS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEarthquakeFeed(`${m}_${timeWin}` as EarthquakeFeed)}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        magTier === m
                          ? 'border border-orange-400/50 bg-orange-500/20 text-orange-100'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {m === 'significant' ? 'Önemli' : m === 'all' ? 'Tümü' : `M${m}+`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Zaman Penceresi</div>
                <div className="flex flex-wrap gap-1">
                  {TIME_WINDOWS.map(([w, lbl]) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setEarthquakeFeed(`${magTier}_${w}` as EarthquakeFeed)}
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        timeWin === w
                          ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tsunami & PAGER Alert Badges */}
            <div className="flex items-center gap-2 text-[10px]">
              <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-slate-200">
                Toplam: <b className="font-mono text-amber-300">{earthquakes.length}</b>
              </span>
              <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-sky-200">
                Tsunami Uyarısı: <b className="font-mono">{tsunamiCount}</b>
              </span>
              <span className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-200">
                PAGER Alert: <b className="font-mono">{alertCount}</b>
              </span>
            </div>

            <DepthMagScatter earthquakes={earthquakes} />

            <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
              {earthquakes.slice(0, 25).map((eq) => (
                <button
                  key={eq.id}
                  type="button"
                  onClick={() => {
                    selectEntity({ type: 'earthquake', data: eq });
                    flyTo({ lat: eq.lat, lng: eq.lng, altitude: 0.9 });
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-left hover:border-orange-400/45"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-100">
                      <span className="mr-1.5 font-mono text-amber-300">
                        M {eq.mag.toFixed(1)} {eq.magType ?? ''}
                      </span>
                      {eq.place}
                    </div>
                    <div className="text-[9px] text-slate-400">
                      Derinlik {eq.depthKm.toFixed(1)} km
                      {eq.felt ? ` • ${eq.felt} hissedildi` : ''}
                      {eq.sig ? ` • Sig ${eq.sig}` : ''}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {eq.tsunami && (
                      <span className="rounded bg-sky-500/25 px-1.5 py-0.5 font-mono text-[8px] font-bold text-sky-200">
                        TSUNAMİ
                      </span>
                    )}
                    {eq.alert && (
                      <span className="rounded bg-rose-500/25 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-rose-200">
                        {eq.alert}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: 2026 Verified Sources & Revisions */}
        {tab === 'stats2026' && (
          <div className="space-y-2">
            {SOURCES_2026.map((src) => {
              const liveStatus: ProvenanceStatus = src.storeKey
                ? mapSourceModeToProvenance(sourceStatus[src.storeKey])
                : src.defaultStatus;
              return (
                <div
                  key={src.id}
                  className="space-y-1 rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-slate-500">
                        {src.category} • Revizyon: {src.revisionDate}
                      </div>
                      <div className="text-[11px] font-bold text-white">{src.name}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                        liveStatus === 'LIVE'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : liveStatus === 'CACHED'
                          ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300'
                          : liveStatus === 'MODEL'
                          ? 'border-violet-400/40 bg-violet-500/15 text-violet-300'
                          : 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {liveStatus}
                    </span>
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-300">{src.note}</p>
                  {src.warning && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span>{src.warning}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: Map Mode & Layers */}
        {tab === 'layers' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
              <div>
                <div className="font-semibold text-white">Projeksiyon Modu (3D ↔ 2D)</div>
                <div className="text-[10px] text-slate-400">
                  Aktif görünüm: {projectionMode === '3d' ? '3D Sinematik Küre' : '2D Mercator (Zoom & Pan)'}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleProjectionMode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/20 px-3 py-1.5 font-semibold text-cyan-100 hover:bg-cyan-500/30"
              >
                {projectionMode === '3d' ? <MapIcon className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                <span>{projectionMode === '3d' ? '2D Geç' : '3D Geç'}</span>
              </button>
            </div>
            <LayersCamerasTab cameras={cameras} />
          </div>
        )}
      </div>
    </section>
  );
}
