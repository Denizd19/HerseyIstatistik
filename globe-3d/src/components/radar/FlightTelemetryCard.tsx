'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Compass, Gauge, GripHorizontal, Mountain, Plane, X } from 'lucide-react';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import { classifyFlightCallsign, FLIGHT_CATEGORY_META } from '@/lib/flightClassifier';
import { getAltitudeColor } from '@/lib/webglCapabilities';
import { fetchFlightEnrichment } from '@/services/flightService';
import type { FlightEnrichmentData, FlightTrack, LayerSourceMode } from '@/services/types';

interface FlightTelemetryCardProps {
  flight: FlightTrack;
  sourceMode: LayerSourceMode;
  providerName: string;
  updatedAt: number;
  trail: Array<{ lat: number; lng: number; altM: number }>;
  onClose: () => void;
  onFocusFlight: (flight: FlightTrack) => void;
}

export default function FlightTelemetryCard({
  flight,
  sourceMode,
  providerName,
  updatedAt,
  trail,
  onClose,
  onFocusFlight,
}: FlightTelemetryCardProps) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState({ width: 340, height: 390 });
  const [opacity, setOpacity] = useState(0.92);
  const [enrichment, setEnrichment] = useState<FlightEnrichmentData | null>(null);
  const [loadingEnrich, setLoadingEnrich] = useState(false);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  const icao = flight.icao24 ?? flight.id;

  useEffect(() => {
    let cancelled = false;
    setLoadingEnrich(true);
    setEnrichment(null);
    void fetchFlightEnrichment(icao, flight.callsign)
      .then((res) => {
        if (!cancelled) setEnrichment(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingEnrich(false);
      });
    return () => {
      cancelled = true;
    };
  }, [icao, flight.callsign]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (dragRef.current) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        setPos({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
      } else if (resizeRef.current) {
        const dx = e.clientX - resizeRef.current.startX;
        const dy = e.clientY - resizeRef.current.startY;
        setSize({
          width: Math.max(290, Math.min(520, resizeRef.current.origW + dx)),
          height: Math.max(300, Math.min(620, resizeRef.current.origH + dy)),
        });
      }
    };
    const onUp = () => {
      dragRef.current = null;
      resizeRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const cat = flight.category ?? classifyFlightCallsign(flight.callsign);
  const catMeta = FLIGHT_CATEGORY_META[cat];
  const altFt = Math.round(flight.altitudeM * 3.28084);
  const speedKt = Math.round(flight.velocityMs * 1.94384);
  const speedKmh = Math.round(flight.velocityMs * 3.6);
  const altColor = getAltitudeColor(flight.altitudeM);

  const originLabel = enrichment?.originIata || flight.origin;
  const destLabel = enrichment?.destIata || flight.destination;

  return (
    <section
      style={{
        width: `${size.width}px`,
        height: `${size.height}px`,
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        opacity,
      }}
      className="fixed bottom-5 right-5 z-40 flex flex-col overflow-hidden rounded-2xl border border-sky-400/35 bg-slate-950/90 shadow-2xl shadow-black/60 backdrop-blur-xl"
    >
      {/* Drag Header */}
      <div
        onPointerDown={(e) => {
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          };
        }}
        className="flex cursor-grab items-center justify-between border-b border-white/10 bg-slate-900/80 px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <GripHorizontal className="h-3.5 w-3.5 text-slate-400" />
          <Plane className="h-4 w-4 text-sky-400" />
          <div>
            <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-white">
              <span>{flight.callsign}</span>
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
                style={{ backgroundColor: `${catMeta.colorHex}22`, color: catMeta.colorHex }}
              >
                {catMeta.labelTr}
              </span>
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              ICAO24: {icao.toUpperCase()} • {originLabel} → {destLabel}
            </div>
          </div>
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
          title="Kartı Kapat"
          aria-label="Uçuş telemetri kartını kapat"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        <ProvenanceBadge
          status={mapSourceModeToProvenance(sourceMode)}
          sourceName={providerName}
          updatedAt={updatedAt}
        />

        {/* Aircraft Photo & Enrichment */}
        {enrichment?.photoUrl && (
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrichment.photoUrl}
              alt={flight.callsign}
              className="h-28 w-full object-cover"
            />
            {enrichment.photographer && (
              <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] text-slate-300">
                © {enrichment.photographer}
              </span>
            )}
          </div>
        )}
        {loadingEnrich && (
          <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] text-slate-400">
            Uçak modeli ve fotoğrafı sorgulanıyor...
          </div>
        )}
        {enrichment && (enrichment.aircraftType || enrichment.airline) && (
          <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-200">
            <div className="font-semibold text-white">
              {enrichment.aircraftType ?? 'Bilinmeyen Tip'}
              {enrichment.registration ? ` (${enrichment.registration})` : ''}
            </div>
            {enrichment.airline && (
              <div className="text-[10px] text-slate-400">{enrichment.airline}</div>
            )}
          </div>
        )}

        {/* Core Telemetry KPIs */}
        <div className="grid grid-cols-3 gap-2 tabular-nums">
          <div className="rounded-xl border border-white/10 bg-white/5 p-2">
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <Mountain className="h-3 w-3" style={{ color: altColor }} />
              İrtifa
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold" style={{ color: altColor }}>
              {altFt.toLocaleString('tr-TR')} ft
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              {flight.altitudeM.toLocaleString('tr-TR')} m
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-2">
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <Gauge className="h-3 w-3 text-cyan-300" />
              Yer Hızı
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300">
              {speedKt} kt
            </div>
            <div className="font-mono text-[10px] text-slate-400">{speedKmh} km/s</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-2">
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <Compass className="h-3 w-3 text-amber-300" />
              Yön
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-amber-300">
              {Math.round(flight.headingDeg)}°
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              {flight.lat.toFixed(2)}, {flight.lng.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Altitude-Coded Trail Bar */}
        <div className="rounded-xl border border-white/10 bg-white/5 p-2">
          <div className="mb-1 flex items-center justify-between text-[10px] text-slate-300">
            <span>İrtifa Renk Kodlu İz ({trail.length} nokta)</span>
            <button
              type="button"
              onClick={() => onFocusFlight(flight)}
              className="rounded bg-sky-500/20 px-1.5 py-0.5 font-semibold text-sky-300 hover:bg-sky-500/30"
            >
              Haritada Odakla
            </button>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-slate-900">
            <div className="flex-1 bg-emerald-400" title="< 2.500 m" />
            <div className="flex-1 bg-cyan-400" title="2.500 – 6.000 m" />
            <div className="flex-1 bg-sky-400" title="6.000 – 9.500 m" />
            <div className="flex-1 bg-indigo-400" title="9.500 – 11.500 m" />
            <div className="flex-1 bg-pink-400" title="> 11.500 m" />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[9px] text-slate-400">
            <span>0m</span>
            <span>3km</span>
            <span>6km</span>
            <span>10km</span>
            <span>12km+</span>
          </div>
        </div>

        {/* Opacity Slider */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] text-slate-300">
          <span>Kart Şeffaflığı</span>
          <input
            type="range"
            min={0.35}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="h-1.5 w-28 accent-sky-400"
          />
          <span className="w-8 text-right font-mono text-sky-300">{Math.round(opacity * 100)}%</span>
        </div>
      </div>

      {/* Bottom-Right Resize Handle */}
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          resizeRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origW: size.width,
            origH: size.height,
          };
        }}
        title="Boyutlandırmak için sürükleyin"
        className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize border-b-2 border-r-2 border-sky-400/70"
      />
    </section>
  );
}
