'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { MAJOR_AIRPORTS, type MajorAirport } from '@/data/airports';
import { getWorldCountryFeatures } from '@/layers/populationLayer';
import { classifyFlightCallsign } from '@/lib/flightClassifier';
import {
  buildFlightIconAtlasCanvas,
  detectWebGLCapabilities,
  FLIGHT_ICON_MAPPING,
  getAltitudeColor,
  type WebGLCapabilityReport,
} from '@/lib/webglCapabilities';
import type {
  FlightTrack,
  LiveWebcamItem,
  MaritimeVessel,
  SatelliteOrbitItem,
} from '@/services/types';

interface FlightRadarMap2DProps {
  flights: FlightTrack[];
  selectedFlightId: string | null;
  selectedTrail: Array<{ lat: number; lng: number; altM: number }>;
  iconScale: number;
  showAirports: boolean;
  showTrails: boolean;
  showIss: boolean;
  showMaritime: boolean;
  showWebcams: boolean;
  satellites: SatelliteOrbitItem[];
  vessels: MaritimeVessel[];
  cameras: LiveWebcamItem[];
  focusCoord: { lat: number; lng: number; zoom?: number } | null;
  onSelectFlight: (flight: FlightTrack) => void;
  onSelectAirport: (airport: MajorAirport) => void;
  onSelectCamera: (cam: LiveWebcamItem) => void;
}

interface RadarView {
  k: number;
  x: number;
  y: number;
}

const BASE_W = 1280;
const BASE_H = 660;
const MIN_ZOOM = 1;
const MAX_ZOOM = 14;
const DEG2RAD = Math.PI / 180;
const METERS_PER_DEG_LAT = 111_320;

function clampRadarView(v: RadarView): RadarView {
  const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.k));
  const padX = BASE_W * 0.25;
  const padY = BASE_H * 0.2;
  const minX = BASE_W * (1 - k) - padX;
  const maxX = padX;
  const minY = BASE_H * (1 - k) - padY;
  const maxY = padY;
  return {
    k,
    x: Math.max(minX, Math.min(maxX, v.x)),
    y: Math.max(minY, Math.min(maxY, v.y)),
  };
}

export default function FlightRadarMap2D({
  flights,
  selectedFlightId,
  selectedTrail,
  iconScale,
  showAirports,
  showTrails,
  showIss,
  showMaritime,
  showWebcams,
  satellites,
  vessels,
  cameras,
  focusCoord,
  onSelectFlight,
  onSelectAirport,
  onSelectCamera,
}: FlightRadarMap2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef<RadarView>({ k: 1.15, x: -96, y: -40 });
  const [view, setView] = useState<RadarView>({ k: 1.15, x: -96, y: -40 });
  const [caps, setCaps] = useState<WebGLCapabilityReport | null>(null);

  // Dead-reckoning state per flight
  const drRef = useRef<Array<{ track: FlightTrack; lat: number; lng: number }>>([]);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const features = useMemo(() => getWorldCountryFeatures(), []);
  const projection = useMemo(
    () =>
      geoMercator()
        .scale(190)
        .translate([BASE_W / 2, BASE_H / 1.62]),
    []
  );

  // Pre-build country Path2D shapes once for 60 FPS canvas rendering
  const countryPaths = useMemo(() => {
    if (typeof Path2D === 'undefined') return [];
    const gen = geoPath(projection);
    return features
      .map((f) => {
        const d = gen(f as unknown as GeoPermissibleObjects);
        return d ? new Path2D(d) : null;
      })
      .filter((p): p is Path2D => p !== null);
  }, [features, projection]);

  useEffect(() => {
    atlasRef.current = buildFlightIconAtlasCanvas();
    setCaps(detectWebGLCapabilities());
  }, []);

  useEffect(() => {
    drRef.current = flights.map((track) => ({
      track,
      lat: track.lat,
      lng: track.lng,
    }));
  }, [flights]);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    if (!focusCoord) return;
    const pt = projection([focusCoord.lng, focusCoord.lat]);
    if (!pt) return;
    const targetK = focusCoord.zoom ?? Math.max(3.2, viewRef.current.k);
    const next = clampRadarView({
      k: targetK,
      x: BASE_W / 2 - pt[0] * targetK,
      y: BASE_H / 2 - pt[1] * targetK,
    });
    viewRef.current = next;
    setView(next);
  }, [focusCoord, projection]);

  const zoomAt = useCallback((factor: number, cx = BASE_W / 2, cy = BASE_H / 2) => {
    setView((prev) => {
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const worldX = (cx - prev.x) / prev.k;
      const worldY = (cy - prev.y) / prev.k;
      return clampRadarView({
        k: nextK,
        x: cx - worldX * nextK,
        y: cy - worldY * nextK,
      });
    });
  }, []);

  // 60 FPS GPU-sprite Canvas + Dead Reckoning loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const render = (ts: number) => {
      const dt = Math.min(0.08, Math.max(0.004, (ts - lastTs) / 1000));
      lastTs = ts;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx && document.visibilityState !== 'hidden') {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.round(BASE_W * dpr);
        const targetH = Math.round(BASE_H * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const v = viewRef.current;
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#030816';
        ctx.fillRect(0, 0, BASE_W, BASE_H);

        ctx.translate(v.x, v.y);
        ctx.scale(v.k, v.k);

        // Subtle graticule lines
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.lineWidth = 0.7 / v.k;
        for (let lat = -60; lat <= 60; lat += 30) {
          const p1 = projection([-180, lat]);
          const p2 = projection([180, lat]);
          if (p1 && p2) {
            ctx.beginPath();
            ctx.moveTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.stroke();
          }
        }

        // Landmass polygons
        ctx.fillStyle = 'rgba(15, 27, 50, 0.92)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 0.75 / v.k;
        for (const p of countryPaths) {
          ctx.fill(p);
          ctx.stroke(p);
        }

        // Maritime AIS vessels
        if (showMaritime) {
          ctx.fillStyle = '#2dd4bf';
          const vr = Math.max(1.8, 3.2 / Math.sqrt(v.k));
          for (const vessel of vessels) {
            const pt = projection([vessel.lng, vessel.lat]);
            if (!pt) continue;
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], vr, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // ISS / Satellites overlay
        if (showIss) {
          for (const sat of satellites) {
            if (sat.orbitPath.length >= 2) {
              ctx.strokeStyle = `${sat.color}66`;
              ctx.lineWidth = 1.2 / v.k;
              ctx.beginPath();
              let started = false;
              let prevLng = 0;
              for (const op of sat.orbitPath) {
                const pt = projection([op.lng, op.lat]);
                if (!pt) continue;
                if (!started || Math.abs(op.lng - prevLng) > 170) {
                  ctx.moveTo(pt[0], pt[1]);
                  started = true;
                } else {
                  ctx.lineTo(pt[0], pt[1]);
                }
                prevLng = op.lng;
              }
              ctx.stroke();
            }
            const pt = projection([sat.lng, sat.lat]);
            if (pt) {
              ctx.fillStyle = sat.color;
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 4.2 / Math.sqrt(v.k), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Airports
        if (showAirports) {
          const r = 3.6 / Math.sqrt(v.k);
          ctx.font = `600 ${Math.max(8, 10 / Math.sqrt(v.k))}px monospace`;
          for (const ap of MAJOR_AIRPORTS) {
            const pt = projection([ap.lng, ap.lat]);
            if (!pt) continue;
            ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], r * 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], r * 0.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef3c7';
            ctx.fillText(ap.iata, pt[0] + r * 1.3, pt[1] + 3 / Math.sqrt(v.k));
          }
        }

        // Live Webcams
        if (showWebcams) {
          const cr = 3.4 / Math.sqrt(v.k);
          for (const cam of cameras) {
            const pt = projection([cam.lng, cam.lat]);
            if (!pt) continue;
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], cr, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Altitude-coded selected flight trail
        if (showTrails && selectedTrail.length >= 2) {
          ctx.lineWidth = 2.4 / Math.sqrt(v.k);
          for (let i = 1; i < selectedTrail.length; i++) {
            const a = selectedTrail[i - 1]!;
            const b = selectedTrail[i]!;
            if (Math.abs(a.lng - b.lng) > 170) continue;
            const p1 = projection([a.lng, a.lat]);
            const p2 = projection([b.lng, b.lat]);
            if (!p1 || !p2) continue;
            ctx.strokeStyle = getAltitudeColor(b.altM);
            ctx.beginPath();
            ctx.moveTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
            ctx.stroke();
          }
        }

        // Advance dead reckoning & draw aircraft using iconAtlas sprite mapping
        const atlas = atlasRef.current;
        const baseDrawSize = (13 * iconScale) / Math.pow(v.k, 0.65);

        for (let i = 0; i < drRef.current.length; i++) {
          const st = drRef.current[i]!;
          const hdgRad = st.track.headingDeg * DEG2RAD;
          const distM = st.track.velocityMs * dt;
          const dLat = (distM * Math.cos(hdgRad)) / METERS_PER_DEG_LAT;
          const cosLat = Math.max(0.2, Math.cos(st.lat * DEG2RAD));
          const dLng = (distM * Math.sin(hdgRad)) / (METERS_PER_DEG_LAT * cosLat);
          st.lat = Math.max(-82, Math.min(82, st.lat + dLat));
          st.lng = ((((st.lng + dLng + 180) % 360) + 360) % 360) - 180;

          const pt = projection([st.lng, st.lat]);
          if (!pt) continue;

          // Viewport frustum cull
          const sx = pt[0] * v.k + v.x;
          const sy = pt[1] * v.k + v.y;
          if (sx < -24 || sx > BASE_W + 24 || sy < -24 || sy > BASE_H + 24) continue;

          const isSel = st.track.id === selectedFlightId;
          const drawSize = isSel ? baseDrawSize * 1.55 : baseDrawSize;
          const cat = st.track.category ?? classifyFlightCallsign(st.track.callsign);
          const sprite = FLIGHT_ICON_MAPPING[cat];

          ctx.save();
          ctx.translate(pt[0], pt[1]);
          ctx.rotate(hdgRad);
          if (atlas) {
            ctx.drawImage(
              atlas,
              sprite.x,
              sprite.y,
              sprite.width,
              sprite.height,
              -drawSize / 2,
              -drawSize / 2,
              drawSize,
              drawSize
            );
          }
          if (isSel) {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.4 / Math.sqrt(v.k);
            ctx.beginPath();
            ctx.arc(0, 0, drawSize * 0.65, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.restore();
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    countryPaths,
    projection,
    iconScale,
    selectedFlightId,
    selectedTrail,
    showAirports,
    showTrails,
    showIss,
    showMaritime,
    showWebcams,
    satellites,
    vessels,
    cameras,
  ]);

  const toMapCoords = (clientX: number, clientY: number): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cx = ((clientX - rect.left) / rect.width) * BASE_W;
    const cy = ((clientY - rect.top) / rect.height) * BASE_H;
    return [cx, cy];
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = toMapCoords(e.clientX, e.clientY);
    if (!pt) return;
    zoomAt(e.deltaY < 0 ? 1.24 : 0.8, pt[0], pt[1]);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: viewRef.current.x,
      origY: viewRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || !d.active || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = ((e.clientX - d.startX) / rect.width) * BASE_W;
    const dy = ((e.clientY - d.startY) / rect.height) * BASE_H;
    if (Math.hypot(dx, dy) > 3) d.moved = true;
    setView((prev) => clampRadarView({ k: prev.k, x: d.origX + dx, y: d.origY + dy }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.moved) return;

    const pt = toMapCoords(e.clientX, e.clientY);
    if (!pt) return;
    const v = viewRef.current;
    const wx = (pt[0] - v.x) / v.k;
    const wy = (pt[1] - v.y) / v.k;
    const hitTol = 12 / v.k;

    // 1) Check nearest aircraft first
    let bestFlight: FlightTrack | null = null;
    let bestDist = hitTol;
    for (const st of drRef.current) {
      const p = projection([st.lng, st.lat]);
      if (!p) continue;
      const dist = Math.hypot(p[0] - wx, p[1] - wy);
      if (dist < bestDist) {
        bestDist = dist;
        bestFlight = { ...st.track, lat: st.lat, lng: st.lng };
      }
    }
    if (bestFlight) {
      onSelectFlight(bestFlight);
      return;
    }

    // 2) Check airports
    if (showAirports) {
      for (const ap of MAJOR_AIRPORTS) {
        const p = projection([ap.lng, ap.lat]);
        if (!p) continue;
        if (Math.hypot(p[0] - wx, p[1] - wy) < hitTol * 1.1) {
          onSelectAirport(ap);
          return;
        }
      }
    }

    // 3) Check webcams
    if (showWebcams) {
      for (const cam of cameras) {
        const p = projection([cam.lng, cam.lat]);
        if (!p) continue;
        if (Math.hypot(p[0] - wx, p[1] - wy) < hitTol) {
          onSelectCamera(cam);
          return;
        }
      }
    }
  };

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-[#030816]">
      <canvas
        ref={canvasRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current = null;
        }}
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />

      {/* Zoom + WebGL Capability HUD */}
      <div className="pointer-events-auto absolute bottom-5 left-5 z-20 flex flex-col gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/85 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => zoomAt(1.35)}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            title="Yakınlaştır"
          >
            <Plus className="h-4 w-4" />
          </button>
          <span className="px-1.5 font-mono text-[11px] text-sky-300">
            {view.k.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => zoomAt(0.74)}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            title="Uzaklaştır"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setView({ k: 1.15, x: -96, y: -40 })}
            className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            title="Görünümü Sıfırla"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {caps && (
          <div className="rounded-xl border border-white/10 bg-slate-950/85 px-2.5 py-1.5 font-mono text-[10px] text-slate-300 backdrop-blur-md">
            GPU: <b className="text-emerald-300">{caps.recommendedMode.toUpperCase()}</b> •
            Sprite Atlas 320×64 • MaxTex {caps.maxTextureSize || '2D'}
          </div>
        )}
      </div>
    </div>
  );
}
