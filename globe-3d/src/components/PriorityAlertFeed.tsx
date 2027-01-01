'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Navigation } from 'lucide-react';
import type {
  AuroraForecast,
  CyberThreatArc,
  EarthquakeEvent,
  EonetEvent,
} from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

interface PriorityAlertFeedProps {
  earthquakes: EarthquakeEvent[];
  eonetEvents: EonetEvent[];
  cyberThreats: CyberThreatArc[];
  aurora: AuroraForecast | null;
}

function isOnBackHemisphere(
  camLat: number,
  camLng: number,
  lat: number,
  lng: number
): boolean {
  const toRad = Math.PI / 180;
  const dot =
    Math.sin(camLat * toRad) * Math.sin(lat * toRad) +
    Math.cos(camLat * toRad) *
      Math.cos(lat * toRad) *
      Math.cos((camLng - lng) * toRad);
  return dot < 0.05;
}

export default function PriorityAlertFeed({
  earthquakes,
  eonetEvents,
  cyberThreats,
  aurora,
}: PriorityAlertFeedProps) {
  const [open, setOpen] = useState(false);
  const camera = useGlobeStore((s) => s.camera);
  const flyTo = useGlobeStore((s) => s.flyTo);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const selectedEntity = useGlobeStore((s) => s.selectedEntity);

  const alerts = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      badge: string;
      color: string;
      lat: number;
      lng: number;
      action: () => void;
    }> = [];

    const topQuakes = [...earthquakes].sort((a, b) => b.mag - a.mag).slice(0, 2);
    for (const eq of topQuakes) {
      list.push({
        id: `a-eq-${eq.id}`,
        title: `M ${eq.mag.toFixed(1)} — ${eq.place}`,
        badge: 'Deprem',
        color: '#f59e0b',
        lat: eq.lat,
        lng: eq.lng,
        action: () => {
          selectEntity({ type: 'earthquake', data: eq });
          flyTo({ lat: eq.lat, lng: eq.lng, altitude: 0.9 });
        },
      });
    }

    if (eonetEvents[0]) {
      const ev = eonetEvents[0];
      list.push({
        id: `a-eo-${ev.id}`,
        title: ev.title,
        badge: ev.categoryLabelTr,
        color: '#f97316',
        lat: ev.lat,
        lng: ev.lng,
        action: () => {
          selectEntity({ type: 'eonet', data: ev });
          flyTo({ lat: ev.lat, lng: ev.lng, altitude: 1.0 });
        },
      });
    }

    const critCyber = cyberThreats.find((c) => c.severity === 'critical') ?? cyberThreats[0];
    if (critCyber) {
      list.push({
        id: `a-cyb-${critCyber.id}`,
        title: `${critCyber.attackType}: ${critCyber.sourceCountry} → ${critCyber.targetCountry}`,
        badge: `${critCyber.gbps} Gbps`,
        color: '#f43f5e',
        lat: critCyber.endLat,
        lng: critCyber.endLng,
        action: () => {
          selectEntity({ type: 'cyber', data: critCyber });
          flyTo({ lat: critCyber.endLat, lng: critCyber.endLng, altitude: 1.5 });
        },
      });
    }

    if (aurora) {
      list.push({
        id: 'a-aurora',
        title: `Uzay Havası Kp ${aurora.kpIndex.toFixed(1)} (${aurora.stormLevelTr})`,
        badge: 'NOAA',
        color: '#34d399',
        lat: aurora.northOvalLat,
        lng: 15,
        action: () => {
          selectEntity({ type: 'aurora', data: aurora });
          flyTo({ lat: aurora.northOvalLat, lng: 15, altitude: 1.7 });
        },
      });
    }

    return list;
  }, [earthquakes, eonetEvents, cyberThreats, aurora, selectEntity, flyTo]);

  const backCount = useMemo(
    () => alerts.filter((a) => isOnBackHemisphere(camera.lat, camera.lng, a.lat, a.lng)).length,
    [alerts, camera.lat, camera.lng]
  );

  return (
    <section
      aria-label="Öncelikli Uyarı Akışı"
      className={`glass-hud pointer-events-auto w-[290px] max-w-[90vw] overflow-hidden rounded-2xl ${
        selectedEntity ? 'hidden xl:block' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-200 hover:bg-white/[0.04]"
      >
        <span className="flex items-center gap-1.5">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
          Öncelikli Uyarı Akışı
          {backCount > 0 && (
            <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-px font-mono text-[9px] font-bold normal-case text-amber-200">
              {backCount} Arka Yüz
            </span>
          )}
        </span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="max-h-[210px] space-y-1 overflow-y-auto border-t border-white/10 p-2">
          {alerts.map((a) => {
            const onBack = isOnBackHemisphere(camera.lat, camera.lng, a.lat, a.lng);
            return (
              <button
                key={a.id}
                type="button"
                onClick={a.action}
                className="flex w-full items-start justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-left transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/10"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="rounded px-1 py-px text-[9px] font-bold text-[#030712]"
                      style={{ backgroundColor: a.color }}
                    >
                      {a.badge}
                    </span>
                    {onBack && (
                      <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1 py-px text-[8px] font-semibold text-amber-200">
                        Arka Yüz
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate text-[11px] font-medium text-slate-100">
                    {a.title}
                  </div>
                </div>
                <Navigation className="mt-1 h-3 w-3 shrink-0 text-slate-500" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
