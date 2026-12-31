import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type {
  MetricDefinition,
  MetricId,
  RankedCountryEntry,
  YearKey,
} from '../../types/statistics';
import {
  formatMetricValue,
  interpolateChoroplethColor,
} from '../../utils/formatters';

interface WorldMapStageProps {
  rankings: RankedCountryEntry[];
  allRankingsUnfiltered: RankedCountryEntry[];
  metrics: MetricDefinition[];
  activeMetric: MetricDefinition;
  onSelectMetric: (metricId: MetricId) => void;
  years: YearKey[];
  selectedYear: YearKey;
  onSelectYear: (year: YearKey) => void;
  searchQuery: string;
  isTurkiyeFocused: boolean;
  selectedCountryIso3: string | null;
  onSelectCountry: (iso3: string) => void;
  worldCountryNamesTr: Record<string, string>;
}

interface ProjectedFeatureItem {
  id: string;
  numericId: string;
  pathD: string;
  fallbackName: string;
}

interface HoverTooltipState {
  x: number;
  y: number;
  numericId: string;
  fallbackName: string;
}

const SVG_WIDTH = 960;
const SVG_HEIGHT = 460;

// Vibrant 5-stop Cyber-Noir choropleth scale matching the reference legend
const MAP_COLOR_STOPS: [string, string, string, string, string] = [
  '#162336',
  '#0e5a74',
  '#0891b2',
  '#10b981',
  '#f59e0b',
];

const SQRT_SCALE_METRICS = new Set<MetricId>([
  'population',
  'gdp',
  'energyConsumption',
  'co2Emissions',
]);

// Primary 5 category pills shown on the map header (matching prototype)
const PRIMARY_MAP_PILLS: Array<{ id: MetricId; label: string }> = [
  { id: 'population', label: 'Nüfus' },
  { id: 'gdp', label: 'Ekonomi (GSYİH)' },
  { id: 'energyConsumption', label: 'Enerji' },
  { id: 'internetPenetration', label: 'Teknoloji (İnternet %)' },
  { id: 'co2Emissions', label: 'Doğa (CO₂)' },
];

const PROJECTION = geoNaturalEarth1();

interface FeatureGeometryItem {
  id?: string | number;
  properties?: { name?: string };
  geometry: unknown;
}

function buildProjectedWorldData(): {
  items: ProjectedFeatureItem[];
  turkiyeCenter: [number, number];
} {
  const geo = feature(
    worldAtlas,
    worldAtlas.objects.countries
  ) as unknown as {
    type: 'FeatureCollection';
    features: FeatureGeometryItem[];
  };

  // Filter out Antarctica ('10') for a cleaner, larger world view
  const filteredFeatures = geo.features.filter((f) => {
    const numId = f.id != null ? String(Number(f.id)) : '';
    return numId !== '10';
  });

  PROJECTION.fitSize([SVG_WIDTH, SVG_HEIGHT], {
    type: 'FeatureCollection',
    features: filteredFeatures,
  } as Parameters<typeof PROJECTION.fitSize>[1]);

  const pathGenerator = geoPath(PROJECTION);

  const items: ProjectedFeatureItem[] = filteredFeatures
    .map((f, index) => {
      const numericId = f.id != null ? String(Number(f.id)) : `unknown-${index}`;
      const pathD = pathGenerator(f as Parameters<typeof pathGenerator>[0]) ?? '';
      return {
        id: `${numericId}-${index}`,
        numericId,
        pathD,
        fallbackName: f.properties?.name ?? 'Bölge',
      };
    })
    .filter((item) => item.pathD.length > 0);

  const trProjected = PROJECTION([35.24, 38.96]) ?? [SVG_WIDTH * 0.57, SVG_HEIGHT * 0.34];

  return { items, turkiyeCenter: trProjected };
}

const PROJECTED_WORLD = buildProjectedWorldData();

interface ViewTransform {
  k: number;
  x: number;
  y: number;
}

function getCenteredTransform(cx: number, cy: number, k: number): ViewTransform {
  return {
    k,
    x: SVG_WIDTH / 2 - cx * k,
    y: SVG_HEIGHT / 2 - cy * k,
  };
}

const DEFAULT_VIEW: ViewTransform = { k: 1, x: 0, y: 0 };
const TURKIYE_VIEW: ViewTransform = getCenteredTransform(
  PROJECTED_WORLD.turkiyeCenter[0],
  PROJECTED_WORLD.turkiyeCenter[1],
  2.9
);

export const WorldMapStage: React.FC<WorldMapStageProps> = ({
  rankings,
  allRankingsUnfiltered,
  metrics,
  activeMetric,
  onSelectMetric,
  years,
  selectedYear,
  onSelectYear,
  searchQuery,
  isTurkiyeFocused,
  selectedCountryIso3,
  onSelectCountry,
  worldCountryNamesTr,
}) => {
  const mapWrapRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<HoverTooltipState | null>(null);
  const [view, setView] = useState<ViewTransform>(DEFAULT_VIEW);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    setView(isTurkiyeFocused ? TURKIYE_VIEW : DEFAULT_VIEW);
  }, [isTurkiyeFocused]);

  const { entryByNumericId, matchedNumericIds, minVal, maxVal } = useMemo(() => {
    const byNum = new Map<string, RankedCountryEntry>();
    const values: number[] = [];

    for (const entry of allRankingsUnfiltered) {
      byNum.set(entry.country.isoNumeric, entry);
      values.push(entry.value);
    }

    const matched = new Set<string>(rankings.map((r) => r.country.isoNumeric));
    const min = values.length ? Math.min(...values) : 0;
    const max = values.length ? Math.max(...values) : 100;

    return {
      entryByNumericId: byNum,
      matchedNumericIds: matched,
      minVal: min,
      maxVal: max,
    };
  }, [allRankingsUnfiltered, rankings]);

  const hasSearchFilter = searchQuery.trim().length > 0;
  const useSqrt = SQRT_SCALE_METRICS.has(activeMetric.id);

  const handlePathHover = useCallback(
    (e: React.PointerEvent<SVGPathElement>, item: ProjectedFeatureItem) => {
      const rect = mapWrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      setHovered({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        numericId: item.numericId,
        fallbackName: item.fallbackName,
      });
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: view.x,
      originY: view.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const rect = mapWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - dragRef.current.startX) * SVG_WIDTH) / rect.width;
    const dy = ((e.clientY - dragRef.current.startY) * SVG_HEIGHT) / rect.height;
    setView((prev) => ({
      ...prev,
      x: Math.max(-SVG_WIDTH * prev.k * 0.4, Math.min(SVG_WIDTH * 0.65, dragRef.current.originX + dx)),
      y: Math.max(-SVG_HEIGHT * prev.k * 0.4, Math.min(SVG_HEIGHT * 0.65, dragRef.current.originY + dy)),
    }));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const zoomBy = (factor: number) => {
    setView((prev) => {
      const nextK = Math.max(1, Math.min(5.5, prev.k * factor));
      const cx = SVG_WIDTH / 2;
      const cy = SVG_HEIGHT / 2;
      return {
        k: nextK,
        x: cx - ((cx - prev.x) * nextK) / prev.k,
        y: cy - ((cy - prev.y) * nextK) / prev.k,
      };
    });
  };

  const hoveredEntry = hovered ? entryByNumericId.get(hovered.numericId) : undefined;
  const hoveredNameTr = hovered
    ? hoveredEntry?.country.nameTr ??
      worldCountryNamesTr[hovered.numericId] ??
      hovered.fallbackName
    : '';

  const tooltipStyle = useMemo<React.CSSProperties>(() => {
    if (!hovered) return { display: 'none' };
    const boxW = mapWrapRef.current?.clientWidth ?? 900;
    const boxH = mapWrapRef.current?.clientHeight ?? 430;
    const flipX = hovered.x > boxW - 210;
    const flipY = hovered.y > boxH - 95;
    return {
      left: `${Math.max(10, flipX ? hovered.x - 195 : hovered.x + 14)}px`,
      top: `${Math.max(10, flipY ? hovered.y - 82 : hovered.y + 14)}px`,
    };
  }, [hovered]);

  return (
    <section
      aria-label="İnteraktif 2D Dünya İstatistik Haritası"
      className="glass-panel relative overflow-hidden p-4"
    >
      {/* Map Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-[0.98rem] font-semibold text-[#f3f4f6]">
            İnteraktif 2D Dünya İstatistik Haritası
          </h1>
          <p className="text-[0.76rem] text-[#9ca3af]">
            Ülkelerin üzerine gelerek detayları gör, tıklayarak paneli aç.
          </p>
        </div>

        {/* Metric Switcher Pills + Compact Year Selector */}
        <div className="flex flex-wrap items-center gap-2">
          {PRIMARY_MAP_PILLS.map((pill) => {
            const active = activeMetric.id === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onSelectMetric(pill.id)}
                className={`rounded-full border px-3 py-1.5 text-[0.78rem] font-medium transition-all duration-150 ${
                  active
                    ? 'border-[#06b6d4]/45 bg-[#06b6d4]/[0.18] text-[#67e8f9]'
                    : 'border-white/[0.08] bg-white/[0.04] text-[#9ca3af] hover:border-white/[0.22] hover:text-[#f3f4f6]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}

          <select
            aria-label="Gösterge seçimi"
            title="Tüm göstergeler"
            value={activeMetric.id}
            onChange={(e) => onSelectMetric(e.target.value as MetricId)}
            className="max-w-[190px] rounded-full border border-white/[0.1] bg-[#0f172a]/90 px-3 py-1.5 text-[0.78rem] font-semibold text-[#f3f4f6] outline-none transition-colors hover:border-[#06b6d4]/50 focus:border-[#06b6d4]"
          >
            {metrics.map((metric) => (
              <option
                key={metric.id}
                value={metric.id}
                className="bg-[#090d16] text-[#f3f4f6]"
              >
                {metric.labelTr}
              </option>
            ))}
          </select>

          <select
            aria-label="Yıl seçimi"
            value={selectedYear}
            onChange={(e) => onSelectYear(Number(e.target.value) as YearKey)}
            className="rounded-full border border-white/[0.1] bg-[#0f172a]/90 px-3 py-1.5 text-[0.78rem] font-semibold text-[#f3f4f6] tabular-nums outline-none transition-colors hover:border-[#06b6d4]/50 focus:border-[#06b6d4]"
          >
            {years.map((yr) => (
              <option key={yr} value={yr} className="bg-[#090d16] text-[#f3f4f6]">
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Full-Width 2D Vector World Map */}
      <div
        ref={mapWrapRef}
        className="relative aspect-[2.1/1] min-h-[280px] w-full overflow-hidden rounded-[10px] border border-white/[0.05] bg-[#05080e]/60"
        onPointerLeave={() => {
          setHovered(null);
          dragRef.current.active = false;
        }}
      >
        {/* Compact Zoom Controls */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => zoomBy(1.35)}
            aria-label="Yakınlaştır"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#090d16]/85 text-[#9ca3af] transition-colors hover:border-[#06b6d4]/50 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1 / 1.35)}
            aria-label="Uzaklaştır"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#090d16]/85 text-[#9ca3af] transition-colors hover:border-[#06b6d4]/50 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView(isTurkiyeFocused ? TURKIYE_VIEW : DEFAULT_VIEW)}
            aria-label="Haritayı sıfırla"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-[#090d16]/85 text-[#9ca3af] transition-colors hover:border-[#06b6d4]/50 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>

        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="block h-full w-full cursor-grab select-none active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          <g
            transform={`translate(${view.x.toFixed(2)}, ${view.y.toFixed(2)}) scale(${view.k.toFixed(3)})`}
            style={{
              transition: dragRef.current.active
                ? 'none'
                : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {PROJECTED_WORLD.items.map((item) => {
              const entry = entryByNumericId.get(item.numericId);
              const isHovered = hovered?.numericId === item.numericId;
              const isSelected = Boolean(entry && entry.country.iso3 === selectedCountryIso3);
              const isDimmed =
                hasSearchFilter && Boolean(entry) && !matchedNumericIds.has(item.numericId);

              const fill = entry
                ? interpolateChoroplethColor(
                    entry.value,
                    minVal,
                    maxVal,
                    MAP_COLOR_STOPS,
                    useSqrt
                  )
                : '#131b2b';

              let stroke = 'rgba(255, 255, 255, 0.14)';
              let strokeWidth = 0.5 / Math.sqrt(view.k);

              if (isSelected) {
                stroke = '#f59e0b';
                strokeWidth = 1.8 / Math.sqrt(view.k);
              } else if (isHovered) {
                stroke = '#ffffff';
                strokeWidth = 1.2 / Math.sqrt(view.k);
              }

              return (
                <path
                  key={item.id}
                  d={item.pathD}
                  fill={fill}
                  fillOpacity={isDimmed ? 0.25 : 1}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  className={entry ? 'cursor-pointer transition-[fill,opacity] duration-200' : 'transition-[fill] duration-200'}
                  onPointerEnter={(e) => handlePathHover(e, item)}
                  onPointerMove={(e) => handlePathHover(e, item)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (entry) onSelectCountry(entry.country.iso3);
                  }}
                />
              );
            })}
          </g>
        </svg>

        {/* Bottom-left Floating Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-[10px] border border-white/[0.08] bg-[#090d16]/85 px-2.5 py-2 text-[0.7rem] text-[#9ca3af]">
          <div>
            Düşük → Yüksek ({activeMetric.shortLabelTr} • {selectedYear})
          </div>
          <div
            className="mt-1.5 h-[7px] w-[140px] rounded-full"
            style={{
              background: 'linear-gradient(90deg, #162336, #0891b2, #10b981, #f59e0b)',
            }}
          />
          <div className="mt-1.5 text-[0.66rem] text-[#6b7280]">
            {allRankingsUnfiltered.length} ülkede veri • Dünya Bankası WDI
          </div>
        </div>

        {/* Floating Glassmorphic Tooltip */}
        {hovered && (
          <div
            style={tooltipStyle}
            className="pointer-events-none absolute z-20 min-w-[168px] rounded-[10px] border border-[#06b6d4]/40 bg-[#0f172a]/95 px-3 py-2.5 text-[0.78rem] shadow-[0_10px_28px_rgba(0,0,0,0.5)] backdrop-blur-[10px]"
          >
            <b className="mb-0.5 block text-[0.86rem] font-semibold text-white">
              {hoveredEntry
                ? `${hoveredEntry.country.nameTr} (${hoveredEntry.country.iso3})`
                : hoveredNameTr}
            </b>
            {hoveredEntry ? (
              <div className="text-[#9ca3af]">
                {activeMetric.shortLabelTr}:{' '}
                <span className="font-bold text-[#06b6d4] tabular-nums">
                  {formatMetricValue(hoveredEntry.value, activeMetric)}
                </span>
              </div>
            ) : (
              <span className="text-[#9ca3af]">Bu yıl için veri yok</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
