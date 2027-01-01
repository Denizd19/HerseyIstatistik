'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { getAirQualityColor } from '@/layers/airQualityLayer';
import { createConnectivityColorScale } from '@/layers/connectivityLayer';
import { getMagnitudeColor } from '@/layers/earthquakeLayer';
import { createEpidemicColorScale, DISEASE_VISUAL_META } from '@/layers/epidemicLayer';
import {
  createCountryColorScale,
  getCountryMetricValue,
  getWorldCountryFeatures,
} from '@/layers/populationLayer';
import { getCyberSeverityColor } from '@/layers/cyberLayer';
import {
  cityLodTierForZoom,
  formatCityPopulation,
  selectCitiesInBounds,
  type CityLodTier,
  type LatLngBounds,
} from '@/lib/cityCatalog';
import { classifyFlightCallsign, FLIGHT_CATEGORY_META } from '@/lib/flightClassifier';
import { splitCoordinatesAtAntimeridian } from '@/lib/geoMath';
import { computeVisibleRadarTiles } from '@/lib/radarUtils';
import { buildRadarProxyTileUrl } from '@/services/weather/rainViewerService';
import type {
  AirQualityPoint,
  CityInfo,
  ConnectivityPayload,
  CountryMacroStat,
  CyberThreatArc,
  EarthquakeEvent,
  ElectricityZoneStat,
  EonetEvent,
  EpidemicDiseasePayload,
  FlightTrack,
  ForestHotspot,
  GeopoliticalNewsItem,
  LiveWebcamItem,
  MaritimeVessel,
  SatelliteOrbitItem,
  SubmarineCable,
} from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore } from '@/store/useGlobeStore';
import { useWeatherStore } from '@/store/useWeatherStore';

interface MercatorMap2DProps {
  countries: CountryMacroStat[];
  cities?: CityInfo[];
  earthquakes: EarthquakeEvent[];
  eonetEvents: EonetEvent[];
  flights: FlightTrack[];
  vessels: MaritimeVessel[];
  satellites: SatelliteOrbitItem[];
  cables: SubmarineCable[];
  cyberThreats: CyberThreatArc[];
  news: GeopoliticalNewsItem[];
  epidemicData: EpidemicDiseasePayload | null;
  connectivityData?: ConnectivityPayload | null;
  cameras?: LiveWebcamItem[];
  airQuality?: AirQualityPoint[];
  electricityZones?: ElectricityZoneStat[];
  forestHotspots?: ForestHotspot[];
}

interface ViewTransform {
  k: number;
  x: number;
  y: number;
}

const WIDTH = 1200;
const HEIGHT = 620;
export const MERCATOR_MIN_ZOOM = 1;
export const MERCATOR_MAX_ZOOM = 12;
const DEFAULT_VIEW: ViewTransform = { k: 1, x: 0, y: 0 };

export function scaleForAltitude(altitude: number): number {
  return Math.max(MERCATOR_MIN_ZOOM, Math.min(MERCATOR_MAX_ZOOM, 2.15 / Math.max(0.15, altitude)));
}

export function clampView(v: ViewTransform): ViewTransform {
  const k = Math.max(MERCATOR_MIN_ZOOM, Math.min(MERCATOR_MAX_ZOOM, v.k));
  // Allow generous horizontal/vertical overscroll so dragging never locks at 1x zoom
  const padX = WIDTH * 0.25;
  const padY = HEIGHT * 0.18;
  const minX = WIDTH * (1 - k) - padX;
  const minY = HEIGHT * (1 - k) - padY;
  return {
    k,
    x: Math.max(minX, Math.min(padX, v.x)),
    y: Math.max(minY, Math.min(padY, v.y)),
  };
}

function centeredView(cx: number, cy: number, k: number): ViewTransform {
  return clampView({ k, x: WIDTH / 2 - cx * k, y: HEIGHT / 2 - cy * k });
}

export default function MercatorMap2D({
  countries,
  cities = [],
  earthquakes,
  eonetEvents,
  flights,
  vessels,
  satellites,
  cables,
  cyberThreats,
  news,
  epidemicData,
  connectivityData = null,
  cameras = [],
  airQuality = [],
  electricityZones = [],
  forestHotspots = [],
}: MercatorMap2DProps) {
  const layers = useGlobeStore((s) => s.layers);
  const populationMetric = useGlobeStore((s) => s.populationMetric);
  const selectedYear = useGlobeStore((s) => s.selectedYear);
  const minMagnitude = useGlobeStore((s) => s.minMagnitude);
  const layerDensity = useGlobeStore((s) => s.layerDensity);
  const flyTarget = useGlobeStore((s) => s.flyTarget);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const flyTo = useGlobeStore((s) => s.flyTo);
  const setCamera = useGlobeStore((s) => s.setCamera);
  const clearFlyTarget = useGlobeStore((s) => s.clearFlyTarget);

  const epidemicEnabled = useEpidemicStore((s) => s.isEnabled);
  const selectedDisease = useEpidemicStore((s) => s.selectedDisease);
  const setSelectedEpidemicIso = useEpidemicStore((s) => s.setSelectedCountryIso);

  const rainRadarEnabled = useWeatherStore((s) => s.layers.rainRadar);
  const radarFrames = useWeatherStore((s) => s.radarFrames);
  const radarFrameIndex = useWeatherStore((s) => s.radarFrameIndex);
  const radarStatus = useWeatherStore((s) => s.radarStatus);
  const weatherOpacity = useWeatherStore((s) => s.opacity);

  const [view, setView] = useState<ViewTransform>(DEFAULT_VIEW);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; k: number; midX: number; midY: number; vx: number; vy: number } | null>(null);
  const camSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);

  const { features, projection, pathGen } = useMemo(() => {
    const feats = getWorldCountryFeatures();
    const proj = geoMercator().scale(178).translate([WIDTH / 2, HEIGHT / 1.62]);
    const pg = geoPath(proj);
    return { features: feats, projection: proj, pathGen: pg };
  }, []);

  const syncCameraFromView = useCallback(
    (next: ViewTransform) => {
      if (camSyncTimerRef.current) clearTimeout(camSyncTimerRef.current);
      camSyncTimerRef.current = setTimeout(() => {
        const cx = (WIDTH / 2 - next.x) / next.k;
        const cy = (HEIGHT / 2 - next.y) / next.k;
        const inv = projection.invert?.([cx, cy]);
        const cur = useGlobeStore.getState().camera;
        setCamera({
          lat: inv && Number.isFinite(inv[1]) ? Number(Math.max(-85, Math.min(85, inv[1])).toFixed(2)) : cur.lat,
          lng: inv && Number.isFinite(inv[0]) ? Number(Math.max(-180, Math.min(180, inv[0])).toFixed(2)) : cur.lng,
          altitude: Number(Math.max(0.25, Math.min(4.5, 2.15 / next.k)).toFixed(2)),
        });
      }, 140);
    },
    [projection, setCamera]
  );

  // 3D -> 2D geçişinde mevcut kamera odağını ve yakınlaştırmayı koru
  useEffect(() => {
    const initialCam = useGlobeStore.getState().camera;
    const pt = projection([initialCam.lng, initialCam.lat]);
    if (pt) {
      const k = scaleForAltitude(initialCam.altitude);
      setView(centeredView(pt[0], pt[1], k));
    }
    return () => {
      if (camSyncTimerRef.current) clearTimeout(camSyncTimerRef.current);
    };
  }, [projection]);

  // 2D görünümde de flyTo / resetCamera / Türkiye butonları çalışsın ve flyTarget takılı kalmasın
  useEffect(() => {
    if (!flyTarget) return;
    const pt = projection([flyTarget.lng, flyTarget.lat]);
    if (pt) {
      const k = scaleForAltitude(flyTarget.altitude);
      setView(centeredView(pt[0], pt[1], k));
    }
    setCamera(flyTarget);
    clearFlyTarget();
  }, [flyTarget, projection, setCamera, clearFlyTarget]);

  const clientToSvg = useCallback((clientX: number, clientY: number): [number, number] => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return [WIDTH / 2, HEIGHT / 2];
    const unit = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    const ox = (rect.width - WIDTH * unit) / 2;
    const oy = (rect.height - HEIGHT * unit) / 2;
    return [(clientX - rect.left - ox) / unit, (clientY - rect.top - oy) / unit];
  }, []);

  const zoomAtPoint = useCallback(
    (px: number, py: number, nextK: number) => {
      setView((prev) => {
        const k = Math.max(MERCATOR_MIN_ZOOM, Math.min(MERCATOR_MAX_ZOOM, nextK));
        const ratio = k / prev.k;
        const next = clampView({
          k,
          x: px - (px - prev.x) * ratio,
          y: py - (py - prev.y) * ratio,
        });
        syncCameraFromView(next);
        return next;
      });
    },
    [syncCameraFromView]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const [px, py] = clientToSvg(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
    zoomAtPoint(px, py, view.k * factor);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const [midX, midY] = clientToSvg(
        (pts[0]!.x + pts[1]!.x) / 2,
        (pts[0]!.y + pts[1]!.y) / 2
      );
      dragRef.current.active = false;
      pinchRef.current = { dist: Math.max(10, dist), k: view.k, midX, midY, vx: view.x, vy: view.y };
      suppressClickRef.current = true;
      return;
    }

    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: view.x,
      originY: view.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const start = pinchRef.current;
      const nextK = Math.max(
        MERCATOR_MIN_ZOOM,
        Math.min(MERCATOR_MAX_ZOOM, start.k * (dist / start.dist))
      );
      const ratio = nextK / start.k;
      const next = clampView({
        k: nextK,
        x: start.midX - (start.midX - start.vx) * ratio,
        y: start.midY - (start.midY - start.vy) * ratio,
      });
      setView(next);
      syncCameraFromView(next);
      return;
    }

    if (!dragRef.current.active) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const unit = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    const dx = (e.clientX - dragRef.current.startX) / unit;
    const dy = (e.clientY - dragRef.current.startY) / unit;
    if (Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 4) {
      suppressClickRef.current = true;
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    }
    setView((prev) => {
      const next = clampView({
        k: prev.k,
        x: dragRef.current.originX + dx,
        y: dragRef.current.originY + dy,
      });
      syncCameraFromView(next);
      return next;
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    dragRef.current.active = false;
  };

  const countryByIso3 = useMemo(() => new Map(countries.map((c) => [c.iso3, c])), [countries]);
  const colorScale = useMemo(
    () => createCountryColorScale(countries, populationMetric, selectedYear),
    [countries, populationMetric, selectedYear]
  );
  const epidemicByIso3 = useMemo(
    () => new Map((epidemicData?.countries ?? []).map((c) => [c.iso3, c])),
    [epidemicData]
  );
  const epidemicColorScale = useMemo(
    () => createEpidemicColorScale(epidemicData?.countries ?? [], selectedDisease),
    [epidemicData, selectedDisease]
  );
  const connectivityByIso3 = useMemo(
    () => new Map((connectivityData?.countries ?? []).map((c) => [c.iso3, c])),
    [connectivityData]
  );
  const connectivityColorScale = useMemo(() => createConnectivityColorScale(), []);

  const toXY = (lat: number, lng: number) => projection([lng, lat]) ?? [-100, -100];
  const invK = 1 / view.k;

  // LOD city layer: invert the four viewport corners through the projection to
  // get a lat/lng bounding box, then filter by zoom tier.
  const cityTier: CityLodTier = cityLodTierForZoom(view.k);
  const visibleCities = useMemo(() => {
    if (cities.length === 0) return [];
    let bounds: LatLngBounds | null = null;
    const corners: Array<[number, number]> = [
      [0, 0],
      [WIDTH, 0],
      [0, HEIGHT],
      [WIDTH, HEIGHT],
    ];
    const pts = corners.map(([px, py]) =>
      projection.invert?.([(px - view.x) / view.k, (py - view.y) / view.k])
    );
    if (pts.every((p): p is [number, number] => Array.isArray(p))) {
      const lats = pts.map((p) => p[1]);
      const lngs = pts.map((p) => p[0]);
      bounds = {
        minLat: Math.max(-85, Math.min(...lats)),
        maxLat: Math.min(85, Math.max(...lats)),
        minLng: Math.min(...lngs),
        maxLng: Math.max(...lngs),
      };
    }
    return selectCitiesInBounds(cities, cityTier, bounds);
  }, [cities, cityTier, view, projection]);

  const earthquakeCap = Math.max(10, Math.round(120 * layerDensity));

  const activeRadarFrame =
    rainRadarEnabled && radarStatus !== 'UNAVAILABLE'
      ? radarFrames[radarFrameIndex] ?? null
      : null;

  const visibleRadar = useMemo(() => {
    if (!activeRadarFrame) return { tileZ: 2, tiles: [] };
    return computeVisibleRadarTiles(
      view,
      WIDTH,
      HEIGHT,
      (ll) => projection(ll),
      (xy) => projection.invert?.(xy) ?? null
    );
  }, [activeRadarFrame, view, projection]);

  // Preload next frame's visible radar tiles for flicker-free 2D playback
  useEffect(() => {
    if (!rainRadarEnabled || radarFrames.length <= 1 || visibleRadar.tiles.length === 0) return;
    const nextFrame = radarFrames[(radarFrameIndex + 1) % radarFrames.length];
    if (!nextFrame) return;
    const preloads = visibleRadar.tiles.slice(0, 24).map((t) => {
      const img = new Image();
      img.src = buildRadarProxyTileUrl(nextFrame.path, t.z, t.x, t.y);
      return img;
    });
    return () => {
      preloads.forEach((img) => {
        img.src = '';
      });
    };
  }, [rainRadarEnabled, radarFrames, radarFrameIndex, visibleRadar.tiles]);

  // Double-buffered frame path retention so 2D tiles never flash blank between frames
  const [prevRadarPath, setPrevRadarPath] = useState<string | null>(null);
  const lastRadarPathRef = useRef<string | null>(null);
  useEffect(() => {
    const nextPath = activeRadarFrame?.path ?? null;
    if (lastRadarPathRef.current && lastRadarPathRef.current !== nextPath) {
      setPrevRadarPath(lastRadarPathRef.current);
    }
    lastRadarPathRef.current = nextPath;
  }, [activeRadarFrame?.path]);

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#030712] px-4 pt-16 pb-20">
      <div className="relative h-full w-full max-w-[1440px] overflow-hidden rounded-2xl border border-white/10 bg-[#050b17] shadow-2xl">
        <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-[#060a14]/85 px-2.5 py-1 font-mono text-[10px] font-semibold text-cyan-300">
          <span>2D MERCATOR • {selectedYear}</span>
          <span className="hidden sm:inline text-slate-400">
            • {view.k.toFixed(1)}x (1x–12x) • Tekerlek / Pinch / Sürükle
          </span>
        </div>

        {/* On-screen 2D Zoom & Reset Controls */}
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-xl border border-white/15 bg-[#060a14]/90 p-1 shadow-xl backdrop-blur">
          <button
            type="button"
            aria-label="Yakınlaştır"
            onClick={() => zoomAtPoint(WIDTH / 2, HEIGHT / 2, view.k * 1.4)}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-slate-200 hover:bg-cyan-500/25 hover:text-cyan-200"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[10px] font-bold text-cyan-200 tabular-nums">
            {view.k.toFixed(1)}x
          </span>
          <button
            type="button"
            aria-label="Uzaklaştır"
            onClick={() => zoomAtPoint(WIDTH / 2, HEIGHT / 2, view.k / 1.4)}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-slate-200 hover:bg-cyan-500/25 hover:text-cyan-200"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="2D Görünümü Sıfırla"
            onClick={() => flyTo({ lat: 36, lng: 32, altitude: 2.15 })}
            className="ml-0.5 flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 text-[10px] font-semibold text-slate-200 hover:border-cyan-400/40 hover:text-cyan-200"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClickCapture={(e) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              e.stopPropagation();
            }
          }}
        >
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {/* Countries */}
            {features.map((f, idx) => {
              const d = pathGen(f as Parameters<typeof pathGen>[0]) ?? '';
              const stat = countryByIso3.get(f.properties.iso3);
              const ep = epidemicByIso3.get(f.properties.iso3);
              const conn = connectivityByIso3.get(f.properties.iso3);
              const val = stat ? getCountryMetricValue(stat, populationMetric, selectedYear) : null;
              const fill = epidemicEnabled
                ? ep
                  ? epidemicColorScale(ep.value)
                  : '#0f172a'
                : layers.connectivity
                ? conn
                  ? connectivityColorScale(conn.downloadMbps)
                  : '#0f172a'
                : layers.population && val != null
                ? colorScale(val)
                : '#111a2b';
              return (
                <path
                  key={`${f.properties.isoNumeric}-${idx}`}
                  d={d}
                  fill={fill}
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth={0.6 * invK}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onClick={() => {
                    if (epidemicEnabled) {
                      setSelectedEpidemicIso(f.properties.iso3 || null);
                      if (ep) {
                        selectEntity({ type: 'epidemicCountry', data: ep });
                        if (Number.isFinite(ep.lat) && Number.isFinite(ep.lng) && (ep.lat !== 0 || ep.lng !== 0)) {
                          flyTo({ lat: ep.lat, lng: ep.lng, altitude: Math.min(useGlobeStore.getState().camera.altitude, 0.95) });
                        }
                      }
                    } else if (stat) {
                      selectEntity({ type: 'country', data: stat });
                      if (Number.isFinite(stat.lat) && Number.isFinite(stat.lng) && (stat.lat !== 0 || stat.lng !== 0)) {
                        flyTo({ lat: stat.lat, lng: stat.lng, altitude: Math.min(useGlobeStore.getState().camera.altitude, 0.95) });
                      }
                    }
                  }}
                >
                  <title>{stat ? `${stat.nameTr}` : f.properties.name}</title>
                </path>
              );
            })}

            {/* RainViewer Precipitation Radar Tiles (maxNativeZoom=7, smooth bilinear overzoom to z=10+) */}
            {activeRadarFrame && visibleRadar.tiles.length > 0 && (
              <g
                opacity={weatherOpacity}
                data-radar-layer="rainviewer-2d"
                data-radar-zoom={visibleRadar.tileZ}
                style={{ pointerEvents: 'none' }}
              >
                {prevRadarPath &&
                  prevRadarPath !== activeRadarFrame.path &&
                  visibleRadar.tiles.map((t) => (
                    <image
                      key={`prev-${t.key}`}
                      href={buildRadarProxyTileUrl(prevRadarPath, t.z, t.x, t.y)}
                      x={t.svgX}
                      y={t.svgY}
                      width={t.svgW}
                      height={t.svgH}
                      preserveAspectRatio="none"
                      opacity={0.35}
                      style={{ imageRendering: 'auto', pointerEvents: 'none' }}
                    />
                  ))}
                {visibleRadar.tiles.map((t) => (
                  <image
                    key={`cur-${t.key}`}
                    href={buildRadarProxyTileUrl(activeRadarFrame.path, t.z, t.x, t.y)}
                    x={t.svgX}
                    y={t.svgY}
                    width={t.svgW}
                    height={t.svgH}
                    preserveAspectRatio="none"
                    style={{ imageRendering: 'auto', pointerEvents: 'none' }}
                  />
                ))}
              </g>
            )}

            {/* Submarine Cables (antimeridyen kırıklarında bölünmüş parçalar) */}
            {layers.submarineCables &&
              cables.flatMap((c) =>
                splitCoordinatesAtAntimeridian(c.coordinates).map((seg, segIdx) => {
                  const pts = seg.map(([lat, lng]) => toXY(lat, lng).join(',')).join(' ');
                  return (
                    <polyline
                      key={`${c.id}-seg-${segIdx}`}
                      points={pts}
                      fill="none"
                      stroke={c.color}
                      strokeOpacity={0.75}
                      strokeWidth={1.6 * invK}
                      className="cursor-pointer"
                      onClick={() => selectEntity({ type: 'cable', data: c })}
                    />
                  );
                })
              )}

            {/* Cyber Threat Lines */}
            {layers.cyberThreats &&
              cyberThreats.map((t) => {
                const [x1, y1] = toXY(t.startLat, t.startLng);
                const [x2, y2] = toXY(t.endLat, t.endLng);
                return (
                  <line
                    key={t.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={getCyberSeverityColor(t.severity)}
                    strokeOpacity={0.65}
                    strokeWidth={1.1 * invK}
                    strokeDasharray={`${5 * invK} ${4 * invK}`}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'cyber', data: t })}
                  />
                );
              })}

            {/* Air Quality */}
            {layers.airQuality &&
              airQuality.map((a) => {
                const [x, y] = toXY(a.lat, a.lng);
                return (
                  <circle
                    key={a.id}
                    cx={x}
                    cy={y}
                    r={5 * invK}
                    fill={getAirQualityColor(a.pm25)}
                    fillOpacity={0.8}
                    stroke="#090d16"
                    strokeWidth={0.8 * invK}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'airQuality', data: a })}
                  />
                );
              })}

            {/* Forest Watch */}
            {layers.forestWatch &&
              forestHotspots.map((f) => {
                const [x, y] = toXY(f.lat, f.lng);
                return (
                  <circle
                    key={f.id}
                    cx={x}
                    cy={y}
                    r={5 * invK}
                    fill="#ef4444"
                    fillOpacity={0.75}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'forest', data: f })}
                  />
                );
              })}

            {/* Electricity */}
            {layers.electricity &&
              electricityZones.map((z) => {
                const [x, y] = toXY(z.lat, z.lng);
                return (
                  <rect
                    key={z.zone}
                    x={x - 4 * invK}
                    y={y - 4 * invK}
                    width={8 * invK}
                    height={8 * invK}
                    fill="#eab308"
                    stroke="#090d16"
                    strokeWidth={1 * invK}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'electricity', data: z })}
                  />
                );
              })}

            {/* Epidemic Outbreak Hotspots */}
            {epidemicEnabled &&
              (epidemicData?.hotspots ?? []).map((h) => {
                const [x, y] = toXY(h.lat, h.lng);
                const dm = DISEASE_VISUAL_META[h.disease];
                return (
                  <circle
                    key={h.id}
                    cx={x}
                    cy={y}
                    r={(h.severity === 'kritik' ? 6.5 : 5) * invK}
                    fill={dm.accentHex}
                    fillOpacity={0.85}
                    stroke="#ffffff"
                    strokeWidth={1.2 * invK}
                    className="cursor-pointer"
                    onClick={() => {
                      setSelectedEpidemicIso(h.countryIso3);
                      selectEntity({ type: 'epidemicHotspot', data: h });
                    }}
                  />
                );
              })}

            {/* Earthquakes */}
            {layers.earthquakes &&
              earthquakes
                .filter((e) => e.mag >= minMagnitude)
                .slice(0, earthquakeCap)
                .map((eq) => {
                  const [x, y] = toXY(eq.lat, eq.lng);
                  return (
                    <circle
                      key={eq.id}
                      cx={x}
                      cy={y}
                      r={Math.max(3, eq.mag * 1.4) * invK}
                      fill={getMagnitudeColor(eq.mag)}
                      fillOpacity={0.65}
                      stroke="#fff"
                      strokeWidth={0.5 * invK}
                      className="cursor-pointer"
                      onClick={() => selectEntity({ type: 'earthquake', data: eq })}
                    />
                  );
                })}

            {/* EONET Disasters */}
            {layers.eonet &&
              eonetEvents.slice(0, 30).map((ev) => {
                const [x, y] = toXY(ev.lat, ev.lng);
                return (
                  <circle
                    key={ev.id}
                    cx={x}
                    cy={y}
                    r={4.2 * invK}
                    fill="#f97316"
                    stroke="#090d16"
                    strokeWidth={1 * invK}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'eonet', data: ev })}
                  />
                );
              })}

            {/* Flights */}
            {layers.flights &&
              flights.slice(0, 600).map((f) => {
                const [x, y] = toXY(f.lat, f.lng);
                const cat = f.category ?? classifyFlightCallsign(f.callsign);
                return (
                  <circle
                    key={f.id}
                    cx={x}
                    cy={y}
                    r={1.8 * invK}
                    fill={FLIGHT_CATEGORY_META[cat].colorHex}
                    fillOpacity={0.85}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'flight', data: f })}
                  />
                );
              })}

            {/* Vessels */}
            {layers.maritime &&
              vessels.map((v) => {
                const [x, y] = toXY(v.lat, v.lng);
                return (
                  <rect
                    key={v.id}
                    x={x - 2.5 * invK}
                    y={y - 2.5 * invK}
                    width={5 * invK}
                    height={5 * invK}
                    fill="#2dd4bf"
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'vessel', data: v })}
                  />
                );
              })}

            {/* Satellites */}
            {layers.iss &&
              satellites.map((s) => {
                const [x, y] = toXY(s.lat, s.lng);
                return (
                  <circle
                    key={s.id}
                    cx={x}
                    cy={y}
                    r={4.5 * invK}
                    fill={s.color}
                    stroke="#ecfeff"
                    strokeWidth={1.2 * invK}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'satellite', data: s })}
                  />
                );
              })}

            {/* News */}
            {layers.news &&
              news.map((n) => {
                const [x, y] = toXY(n.lat, n.lng);
                return (
                  <circle
                    key={n.id}
                    cx={x}
                    cy={y}
                    r={5 * invK}
                    fill="#a855f7"
                    stroke="#fff"
                    strokeWidth={0.8 * invK}
                    className="cursor-pointer"
                    onClick={() => selectEntity({ type: 'news', data: n })}
                  />
                );
              })}

            {/* Cities — LOD-filtered by zoom tier + viewport bounds */}
            {visibleCities.map((c) => {
              const [x, y] = toXY(c.lat, c.lng);
              const r = (cityTier === 'far' ? 2.4 : cityTier === 'mid' ? 3 : 3.6) * invK * (c.isCapital ? 1.5 : 1);
              const showLabel =
                cityTier === 'near' && (c.isCapital || c.rank <= 10);
              return (
                <g key={`city-${c.id}`}>
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={c.isCapital ? '#fbbf24' : '#38bdf8'}
                    fillOpacity={0.9}
                    stroke="#030712"
                    strokeWidth={0.8 * invK}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectEntity({ type: 'city', data: c });
                      flyTo({ lat: c.lat, lng: c.lng, altitude: 0.4 });
                    }}
                  >
                    <title>{`${c.name} • Nüfus: ${formatCityPopulation(c.population)}`}</title>
                  </circle>
                  {showLabel && (
                    <text
                      x={x + r + 2 * invK}
                      y={y + 3 * invK}
                      fontSize={10 * invK}
                      fill={c.isCapital ? '#fde68a' : '#bae6fd'}
                      fontWeight={600}
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      {c.name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Webcams — canlı yüklenen kamera listesi */}
            {layers.webcams &&
              cameras.map((cam) => {
                const [x, y] = toXY(cam.lat, cam.lng);
                return (
                  <circle
                    key={cam.id}
                    cx={x}
                    cy={y}
                    r={3.8 * invK}
                    fill="#f43f5e"
                    stroke="#ffe4e6"
                    strokeWidth={0.8 * invK}
                    className="cursor-pointer"
                    onClick={() => openWebcam(cam)}
                  >
                    <title>{`${cam.city} — ${cam.title}`}</title>
                  </circle>
                );
              })}
          </g>
        </svg>
      </div>
    </div>
  );
}
