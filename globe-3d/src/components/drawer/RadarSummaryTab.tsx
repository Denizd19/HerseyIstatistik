'use client';

import React, { useMemo, useState } from 'react';
import { Plane, Ship, ExternalLink } from 'lucide-react';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import { findNearbyFlights } from '@/lib/flightProximity';
import type { FlightTrack, LayerSourceMode, MaritimeVessel } from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

interface RadarSummaryTabProps {
  lat: number;
  lng: number;
  label: string;
  flights: FlightTrack[];
  vessels: MaritimeVessel[];
  flightSource: LayerSourceMode;
  onOpenStandaloneRadar?: () => void;
}

export default function RadarSummaryTab({
  lat,
  lng,
  label,
  flights,
  vessels,
  flightSource,
  onOpenStandaloneRadar,
}: RadarSummaryTabProps) {
  const [radiusNm, setRadiusNm] = useState<50 | 150 | 250>(150);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const nearby = useMemo(
    () => findNearbyFlights(flights, lat, lng, radiusNm, 'all').slice(0, 12),
    [flights, lat, lng, radiusNm]
  );

  return (
    <div className="space-y-3 text-xs tabular-nums">
      <ProvenanceBadge
        sourceName="OpenSky OAuth2 / adsb.lol / Open Waters AIS"
        status={mapSourceModeToProvenance(flightSource)}
        updatedAt={Date.now()}
      />

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-2.5">
          <div className="flex items-center gap-1 text-[10px] text-sky-200">
            <Plane className="h-3.5 w-3.5" /> Küresel Uçak
          </div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {flights.length.toLocaleString('tr-TR')}
          </div>
        </div>
        <div className="rounded-xl border border-teal-500/25 bg-teal-500/10 p-2.5">
          <div className="flex items-center gap-1 text-[10px] text-teal-200">
            <Ship className="h-3.5 w-3.5" /> Aktif Gemi (AIS)
          </div>
          <div className="mt-1 font-mono text-base font-bold text-white">
            {vessels.length.toLocaleString('tr-TR')}
          </div>
        </div>
      </div>

      {onOpenStandaloneRadar && (
        <button
          type="button"
          onClick={onOpenStandaloneRadar}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 py-2 font-semibold text-sky-100 hover:bg-sky-500/30"
        >
          <Plane className="h-3.5 w-3.5" />
          <span>Tam Ekran Bağımsız Uçak Radarını Aç</span>
          <ExternalLink className="h-3 w-3" />
        </button>
      )}

      {/* Radius Selector */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold text-slate-300 truncate">
          Yakındaki Uçaklar ({label})
        </span>
        <div className="flex gap-1">
          {([50, 150, 250] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRadiusNm(r)}
              className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${
                radiusNm === r
                  ? 'border-sky-400/60 bg-sky-500/25 text-sky-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {r} NM
            </button>
          ))}
        </div>
      </div>

      {/* Nearby Flights List */}
      <div className="max-h-56 divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.02]">
        {nearby.length === 0 ? (
          <div className="p-3 text-[11px] text-slate-400">
            {radiusNm} NM yarıçapında aktif hava aracı bulunamadı.
          </div>
        ) : (
          nearby.map(({ flight, distanceNm }) => (
            <button
              key={flight.id}
              type="button"
              onClick={() => {
                selectEntity({ type: 'flight', data: flight });
                flyTo({ lat: flight.lat, lng: flight.lng, altitude: 0.75 });
              }}
              className="flex w-full items-center justify-between px-2.5 py-2 text-left hover:bg-white/[0.05]"
            >
              <div>
                <div className="font-mono font-bold text-white">{flight.callsign}</div>
                <div className="text-[10px] text-slate-400">
                  {flight.origin} → {flight.destination} • {Math.round(flight.headingDeg)}°
                </div>
              </div>
              <div className="text-right font-mono text-[10px]">
                <div className="text-sky-300">{distanceNm.toFixed(1)} NM</div>
                <div className="text-slate-400">
                  {Math.round(flight.altitudeM * 3.28084).toLocaleString('tr-TR')} ft
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
