import React, { useEffect, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { X } from 'lucide-react';
import type {
  CountryRecord,
  MetricDefinition,
  YearKey,
} from '../../types/statistics';
import { formatMetricValue, formatTrNumber } from '../../utils/formatters';

interface CountryDetailDrawerProps {
  countryIso3: string | null;
  countries: CountryRecord[];
  activeMetric: MetricDefinition;
  years: YearKey[];
  selectedYear: YearKey;
  onClose: () => void;
}

export const CountryDetailDrawer: React.FC<CountryDetailDrawerProps> = ({
  countryIso3,
  countries,
  activeMetric,
  years,
  selectedYear,
  onClose,
}) => {
  useEffect(() => {
    if (!countryIso3) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [countryIso3, onClose]);

  const country = useMemo(
    () => countries.find((c) => c.iso3 === countryIso3) ?? null,
    [countries, countryIso3]
  );

  const series = useMemo(() => {
    if (!country) return [];
    return years.map((yr) => ({
      year: String(yr),
      value: (() => {
        const v = country.yearlyData[yr]?.[activeMetric.id];
        return v == null ? null : Number(v.toFixed(2));
      })(),
    }));
  }, [country, years, activeMetric.id]);

  if (!country) return null;

  const stats = country.yearlyData[selectedYear]!;

  const rows = [
    {
      label: 'Nüfus',
      value: stats.population == null ? 'Veri yok' : `${formatTrNumber(stats.population, 1)} Milyon`,
    },
    {
      label: 'Kentleşme Oranı',
      value: stats.urbanizationRate == null ? 'Veri yok' : `%${formatTrNumber(stats.urbanizationRate, 1)}`,
    },
    {
      label: 'GSYİH',
      value: stats.gdp == null ? 'Veri yok' : `${formatTrNumber(stats.gdp / 1000, 2)} Trilyon $`,
    },
    {
      label: 'Kişi Başı Gelir',
      value: stats.gdpPerCapita == null ? 'Veri yok' : `$${formatTrNumber(stats.gdpPerCapita, 0)}`,
    },
    {
      label: 'Enerji Tüketimi',
      value:
        stats.energyConsumption == null
          ? 'Veri yok'
          : `${formatTrNumber(stats.energyConsumption, 0)} TWh`,
    },
    {
      label: 'Yenilenebilir Payı',
      value: stats.renewableShare == null ? 'Veri yok' : `%${formatTrNumber(stats.renewableShare, 1)}`,
    },
    {
      label: 'İnternet Kullanımı',
      value:
        stats.internetPenetration == null
          ? 'Veri yok'
          : `%${formatTrNumber(stats.internetPenetration, 1)}`,
    },
    {
      label: 'Ar-Ge / GSYİH',
      value: stats.rdShareGdp == null ? 'Veri yok' : `%${formatTrNumber(stats.rdShareGdp, 2)}`,
    },
    {
      label: 'CO₂ Emisyonu',
      value: stats.co2Emissions == null ? 'Veri yok' : `${formatTrNumber(stats.co2Emissions, 0)} Mt`,
    },
    {
      label: 'Orman Alanı Oranı',
      value: stats.forestShare == null ? 'Veri yok' : `%${formatTrNumber(stats.forestShare, 1)}`,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`${country.nameTr} detay paneli`}
    >
      <button
        type="button"
        aria-label="Paneli kapat"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      <aside className="relative z-10 flex h-full w-[360px] max-w-[92vw] flex-col gap-3.5 overflow-y-auto border-l border-white/[0.08] bg-[#0b101b]/96 p-5 shadow-[-12px_0_40px_rgba(0,0,0,0.55)] backdrop-blur-[16px]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              {country.flagEmoji} {country.nameTr}
            </h3>
            <div className="text-[0.76rem] text-[#9ca3af]">
              ISO Kodu: {country.iso3} • {country.regionTr} • {country.incomeLevelTr} ({selectedYear})
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.06] text-[#f3f4f6] transition-colors hover:border-white/[0.2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stacked Stat Rows */}
        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[0.84rem]"
            >
              <span className="text-[#9ca3af]">{row.label}</span>
              <b className="font-semibold text-[#f3f4f6] tabular-nums">{row.value}</b>
            </div>
          ))}
        </div>

        {/* Seçili göstergenin çok yıllı eğilim grafiği */}
        <div className="mt-1">
          <div className="mb-1.5 text-[0.76rem] text-[#9ca3af]">
            {years[0]}–{years[years.length - 1]} Eğilim ({activeMetric.shortLabelTr})
          </div>
          <div className="h-[180px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="drawerEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="year"
                  tick={{ fill: '#9ca3af', fontSize: 10 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#9ca3af', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.[0]) return null;
                    return (
                      <div className="rounded-lg border border-[#10b981]/40 bg-[#0f172a]/95 px-2.5 py-1.5 text-xs shadow-lg">
                        <div className="text-[#9ca3af]">{label}</div>
                        <div className="font-bold text-[#10b981] tabular-nums">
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
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#drawerEmeraldFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="pt-1 text-[0.68rem] leading-relaxed text-[#6b7280]">
          Kaynak: Dünya Bankası WDI • {activeMetric.labelTr} ({selectedYear}). Boş değerler o
          ülke/yıl için World Bank verisi bulunmadığını gösterir.
        </div>
      </aside>
    </div>
  );
};
