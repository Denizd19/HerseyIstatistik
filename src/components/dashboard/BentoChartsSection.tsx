import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CountryRecord,
  MetricDefinition,
  MetricId,
  RankedCountryEntry,
  YearKey,
} from '../../types/statistics';
import {
  formatCompactMetricValue,
  formatMetricValue,
  formatTrNumber,
} from '../../utils/formatters';

interface BentoChartsSectionProps {
  countries: CountryRecord[];
  rankings: RankedCountryEntry[];
  allRankingsUnfiltered: RankedCountryEntry[];
  activeMetric: MetricDefinition;
  years: YearKey[];
  selectedYear: YearKey;
  selectedCountryIso3: string | null;
  onSelectCountry: (iso3: string) => void;
  preferredYearByMetric: Record<MetricId, YearKey>;
  coverageByMetric: Record<MetricId, Record<YearKey, number>>;
}

/** World Bank gelir sınıfları — donut grafiği gerçek nüfus verisinden hesaplanır. */
const INCOME_GROUP_COLORS: Record<string, string> = {
  'Yüksek gelir': '#06b6d4',
  'Üst orta gelir': '#10b981',
  'Alt orta gelir': '#f59e0b',
  'Düşük gelir': '#f43f5e',
  Sınıflandırılmamış: '#64748b',
};

const TREEMAP_COLORS = ['#0e5a74', '#0d6b56', '#0891b2', '#10b981', '#1e3a5f'];

interface CustomTreemapNodeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
  name?: string;
  iso3?: string;
  formattedValue?: string;
  isTurkiye?: boolean;
  onSelect?: (iso3: string) => void;
}

const CustomTreemapNode: React.FC<CustomTreemapNodeProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  index = 0,
  name = '',
  iso3 = '',
  formattedValue = '',
  isTurkiye = false,
  onSelect,
}) => {
  if (width < 8 || height < 8) return null;
  const fill = isTurkiye
    ? '#9f1239'
    : TREEMAP_COLORS[index % TREEMAP_COLORS.length]!;
  const showTitle = width > 52 && height > 30;
  const showVal = width > 64 && height > 46;

  return (
    <g
      onClick={() => iso3 && onSelect?.(iso3)}
      className="cursor-pointer transition-opacity hover:opacity-90"
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={5}
        fill={fill}
        stroke="#090d16"
        strokeWidth={1.5}
      />
      {showTitle && (
        <text
          x={x + 7}
          y={y + 17}
          fill="#f3f4f6"
          fontSize={10}
          fontWeight={600}
          fontFamily="Inter, sans-serif"
        >
          {width > 88 ? name : iso3}
        </text>
      )}
      {showVal && (
        <text
          x={x + 7}
          y={y + 32}
          fill="#d1d5db"
          fontSize={9.5}
          fontFamily="Inter, sans-serif"
        >
          {formattedValue}
        </text>
      )}
    </g>
  );
};

export const BentoChartsSection: React.FC<BentoChartsSectionProps> = ({
  countries,
  rankings,
  allRankingsUnfiltered,
  activeMetric,
  years,
  selectedYear,
  selectedCountryIso3,
  onSelectCountry,
  preferredYearByMetric,
  coverageByMetric,
}) => {
  const [donutMode, setDonutMode] = useState<'groups' | 'treemap'>('groups');

  /**
   * Özet tablodaki sabit sütunlar için yıl: seçili yılda o gösterge çok az
   * ülkeyi kapsıyorsa (ör. 2025'te enerji/CO₂ hiç yok) en güncel kapsamlı yıla düş.
   */
  const tableYear = (metricId: MetricId): YearKey => {
    const coverage = coverageByMetric[metricId] ?? {};
    const maxCoverage = Math.max(0, ...Object.values(coverage));
    const selectedCoverage = coverage[selectedYear] ?? 0;
    if (maxCoverage > 0 && selectedCoverage < maxCoverage * 0.5) {
      return preferredYearByMetric[metricId] ?? selectedYear;
    }
    return selectedYear;
  };

  const tableYears = {
    population: tableYear('population'),
    gdp: tableYear('gdp'),
    energyConsumption: tableYear('energyConsumption'),
    internetPenetration: tableYear('internetPenetration'),
    co2Emissions: tableYear('co2Emissions'),
  };

  const focusCountry = useMemo(() => {
    const bySelected = selectedCountryIso3
      ? countries.find((c) => c.iso3 === selectedCountryIso3)
      : undefined;
    return bySelected ?? countries.find((c) => c.iso3 === 'TUR') ?? countries[0];
  }, [countries, selectedCountryIso3]);

  // Gelir grubu nüfus dağılımı — sabit değil, seçili yılın gerçek nüfus verisinden
  const incomeGroupData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const country of countries) {
      const population = country.yearlyData[selectedYear]?.population;
      if (population == null) continue;
      const group = country.incomeLevelTr || 'Sınıflandırılmamış';
      totals.set(group, (totals.get(group) ?? 0) + population);
    }
    const grandTotal = [...totals.values()].reduce((sum, value) => sum + value, 0);
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, amountMillion]) => ({
        name,
        amountMillion,
        value: grandTotal > 0 ? Number(((amountMillion / grandTotal) * 100).toFixed(1)) : 0,
        color: INCOME_GROUP_COLORS[name] ?? '#94a3b8',
      }));
  }, [countries, selectedYear]);

  // Top 10 countries for Bar Chart
  const barData = useMemo(() => {
    const source = rankings.length > 0 ? rankings : allRankingsUnfiltered;
    return source.slice(0, 10).map((entry) => ({
      iso3: entry.country.iso3,
      name: entry.country.nameTr,
      value: entry.value,
      isTurkiye: entry.country.iso3 === 'TUR',
      isSelected: entry.country.iso3 === focusCountry?.iso3,
    }));
  }, [rankings, allRankingsUnfiltered, focusCountry]);

  // Seçili ülkenin tüm veri yılları için zaman serisi (boş veriler null kalır)
  const lineData = useMemo(() => {
    if (!focusCountry) return [];
    return years.map((yr) => ({
      year: String(yr),
      value: (() => {
        const v = focusCountry.yearlyData[yr]?.[activeMetric.id];
        return v == null ? null : Number(v.toFixed(2));
      })(),
    }));
  }, [focusCountry, years, activeMetric.id]);

  // Summary Table Rows (Top 8 + always include Türkiye)
  const tableRows = useMemo(() => {
    const source = rankings.length > 0 ? rankings : allRankingsUnfiltered;
    const rows = source.slice(0, 8);
    if (!rows.some((r) => r.country.iso3 === 'TUR')) {
      const tr = allRankingsUnfiltered.find((r) => r.country.iso3 === 'TUR');
      if (tr) rows.push(tr);
    }
    return rows;
  }, [rankings, allRankingsUnfiltered]);

  // Treemap Tiles
  const treemapData = useMemo(() => {
    const source = rankings.length > 0 ? rankings : allRankingsUnfiltered;
    return source.slice(0, 12).map((entry) => ({
      name: entry.country.nameTr,
      iso3: entry.country.iso3,
      size: Math.max(0.01, entry.value),
      formattedValue: formatCompactMetricValue(entry.value, activeMetric),
      isTurkiye: entry.country.iso3 === 'TUR',
    }));
  }, [rankings, allRankingsUnfiltered, activeMetric]);

  return (
    <section aria-label="Grafikler ve özet tablo" className="grid grid-cols-12 gap-3.5">
      {/* Row 1 Left (col-6): Bar Ranking */}
      <div className="glass-panel col-span-12 min-w-0 p-4 lg:col-span-6">
        <div className="text-[0.98rem] font-semibold text-[#f3f4f6]">
          Ülke Sıralaması ({activeMetric.shortLabelTr})
        </div>
        <div className="text-[0.76rem] text-[#9ca3af]">
          Seçili göstergeye göre ilk 10 ülke ({selectedYear})
        </div>

        <div className="mt-2.5 h-[260px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 8, right: 8, left: -12, bottom: 20 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="name"
                interval={0}
                angle={-24}
                textAnchor="end"
                height={48}
                tick={{ fill: '#9ca3af', fontSize: 10.5 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${formatTrNumber(v / 1000, 0)}B` : formatTrNumber(v, 0)
                }
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.[0]) return null;
                  const row = payload[0].payload as (typeof barData)[number];
                  return (
                    <div className="rounded-[10px] border border-[#06b6d4]/40 bg-[#0f172a]/95 px-3 py-2 text-xs shadow-xl">
                      <div className="font-semibold text-white">{row.name}</div>
                      <div className="mt-0.5 font-bold text-[#06b6d4] tabular-nums">
                        {formatMetricValue(row.value, activeMetric)}
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="value"
                radius={[6, 6, 0, 0]}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(d) => {
                  const iso3 = (d as { iso3?: string }).iso3;
                  if (iso3) onSelectCountry(iso3);
                }}
              >
                {barData.map((entry) => (
                  <Cell
                    key={entry.iso3}
                    fill={
                      entry.isTurkiye
                        ? 'rgba(244, 63, 94, 0.85)'
                        : entry.isSelected
                        ? '#f59e0b'
                        : 'rgba(6, 182, 212, 0.75)'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Row 1 Right (col-6): Time-Series Line/Area Chart */}
      <div className="glass-panel col-span-12 min-w-0 p-4 lg:col-span-6">
        <div className="text-[0.98rem] font-semibold text-[#f3f4f6]">
          {focusCountry?.nameTr ?? 'Türkiye'} — {activeMetric.shortLabelTr} ({years[0]}–
          {years[years.length - 1]})
        </div>
        <div className="text-[0.76rem] text-[#9ca3af]">
          Seçili ülkenin çok yıllı gelişim eğilimi
        </div>

        <div className="mt-2.5 h-[260px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={lineData} margin={{ top: 10, right: 12, left: -8, bottom: 4 }}>
              <defs>
                <linearGradient id="lineCyanFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="year"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${formatTrNumber(v / 1000, 1)}B` : formatTrNumber(v, 0)
                }
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.[0]) return null;
                  return (
                    <div className="rounded-[10px] border border-[#06b6d4]/40 bg-[#0f172a]/95 px-3 py-2 text-xs shadow-xl">
                      <div className="text-[#9ca3af]">{label}</div>
                      <div className="mt-0.5 font-bold text-[#06b6d4] tabular-nums">
                        {formatMetricValue(
                          payload[0].value == null ? null : Number(payload[0].value),
                          activeMetric
                        )}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#06b6d4"
                strokeWidth={2.5}
                fill="url(#lineCyanFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Row 2 Left (col-4): Global Energy Donut + Optional Treemap Toggle */}
      <div className="glass-panel col-span-12 min-w-0 p-4 lg:col-span-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[0.98rem] font-semibold text-[#f3f4f6]">
              {donutMode === 'groups' ? 'Nüfusun Gelir Grubu Dağılımı' : 'Ülke Payı (Treemap)'}
            </div>
            <div className="text-[0.76rem] text-[#9ca3af]">
              {donutMode === 'groups'
                ? `Dünya Bankası gelir sınıfları • ${selectedYear}`
                : `${activeMetric.shortLabelTr} ağırlık haritası`}
            </div>
          </div>
          <div className="flex rounded-full border border-white/[0.08] bg-white/[0.03] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setDonutMode('groups')}
              className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                donutMode === 'groups'
                  ? 'bg-[#06b6d4]/20 text-[#67e8f9]'
                  : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              Donut
            </button>
            <button
              type="button"
              onClick={() => setDonutMode('treemap')}
              className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                donutMode === 'treemap'
                  ? 'bg-[#10b981]/20 text-[#6ee7b7]'
                  : 'text-[#9ca3af] hover:text-white'
              }`}
            >
              Treemap
            </button>
          </div>
        </div>

        {donutMode === 'groups' ? (
          <div className="mt-2 flex flex-col">
            <div className="h-[200px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={incomeGroupData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="62%"
                    outerRadius="86%"
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {incomeGroupData.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.[0]) return null;
                      const d = payload[0].payload as (typeof incomeGroupData)[number];
                      return (
                        <div className="rounded-[10px] border border-white/[0.12] bg-[#0f172a]/95 px-2.5 py-1.5 text-xs shadow-xl">
                          <span className="text-[#f3f4f6]">{d.name}: </span>
                          <b className="text-[#06b6d4] tabular-nums">%{formatTrNumber(d.value, 1)}</b>
                          <span className="text-[#9ca3af]">
                            {' '}
                            • {formatTrNumber(d.amountMillion, 1)} Mn kişi
                          </span>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-[#9ca3af]">
              {incomeGroupData.map((item) => (
                <div key={item.name} className="flex items-center gap-1.5 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                  <span className="ml-auto font-semibold text-[#f3f4f6] tabular-nums">
                    %{formatTrNumber(item.value, 1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-2.5 h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={treemapData}
                dataKey="size"
                stroke="#090d16"
                isAnimationActive={false}
                content={<CustomTreemapNode onSelect={onSelectCountry} />}
              />
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Row 2 Right (col-8): Interactive Country Comparison Summary Table */}
      <div className="glass-panel col-span-12 min-w-0 p-4 lg:col-span-8">
        <div className="text-[0.98rem] font-semibold text-[#f3f4f6]">
          Öne Çıkan Ülke Karşılaştırması (Veri Özet Tablosu)
        </div>
        <div className="text-[0.76rem] text-[#9ca3af]">
          Hızlı incelemek için satıra tıkla • sütun başlıklarındaki veri yılları
        </div>

        <div className="mt-2.5 overflow-x-auto">
          <table className="w-full border-collapse text-[0.82rem]">
            <thead>
              <tr className="border-b border-white/[0.08] text-left text-[#9ca3af]">
                <th className="px-2 py-2 font-medium">Ülke</th>
                <th className="px-2 py-2 font-medium">Nüfus ({tableYears.population})</th>
                <th className="px-2 py-2 font-medium">GSYİH $T ({tableYears.gdp})</th>
                <th className="px-2 py-2 font-medium">
                  Enerji TWh ({tableYears.energyConsumption})
                </th>
                <th className="px-2 py-2 font-medium">
                  İnternet % ({tableYears.internetPenetration})
                </th>
                <th className="px-2 py-2 font-medium">CO₂ Mt ({tableYears.co2Emissions})</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {tableRows.map(({ country }) => {
                const population = country.yearlyData[tableYears.population]?.population;
                const gdp = country.yearlyData[tableYears.gdp]?.gdp;
                const energy = country.yearlyData[tableYears.energyConsumption]?.energyConsumption;
                const internet =
                  country.yearlyData[tableYears.internetPenetration]?.internetPenetration;
                const co2 = country.yearlyData[tableYears.co2Emissions]?.co2Emissions;
                const isTr = country.iso3 === 'TUR';
                const isSelected = country.iso3 === selectedCountryIso3;
                return (
                  <tr
                    key={country.iso3}
                    onClick={() => onSelectCountry(country.iso3)}
                    className={`cursor-pointer border-b border-white/[0.04] transition-colors ${
                      isSelected ? 'bg-[#06b6d4]/10' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <td
                      className={`px-2 py-2.5 font-semibold ${
                        isTr ? 'text-[#fda4af]' : 'text-[#f3f4f6]'
                      }`}
                    >
                      {country.nameTr}
                    </td>
                    <td className="px-2 py-2.5 text-[#f3f4f6]">
                      {population == null ? '—' : `${formatTrNumber(population, 1)}M`}
                    </td>
                    <td className="px-2 py-2.5 text-[#f3f4f6]">
                      {gdp == null ? '—' : formatTrNumber(gdp / 1000, 2)}
                    </td>
                    <td className="px-2 py-2.5 text-[#f3f4f6]">
                      {formatTrNumber(energy, 0)}
                    </td>
                    <td className="px-2 py-2.5 font-medium text-[#06b6d4]">
                      {internet == null ? '—' : `%${formatTrNumber(internet, 1)}`}
                    </td>
                    <td className="px-2 py-2.5 text-[#f3f4f6]">
                      {formatTrNumber(co2, 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
