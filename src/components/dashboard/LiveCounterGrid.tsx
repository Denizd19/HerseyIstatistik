import React from 'react';
import { useLiveCounter } from '../../hooks/useLiveCounter';
import type { LiveTickerMetric } from '../../types/statistics';

interface LiveCounterGridProps {
  globalTickers: LiveTickerMetric[];
  turkiyeTickers: LiveTickerMetric[];
}

const ACCENT_COLORS: Record<LiveTickerMetric['accent'], string> = {
  cyan: '#06b6d4',
  emerald: '#10b981',
  amber: '#f59e0b',
};

const KpiCard = React.memo(function KpiCard({ item }: { item: LiveTickerMetric }) {
  const ref = useLiveCounter({
    baseValue: item.baseValue,
    perSecondRate: item.perSecondRate,
    precision: item.precision,
    updateIntervalMs: 150,
  });

  const badgeColor = item.scope === 'turkiye' ? '#fda4af' : ACCENT_COLORS[item.accent];

  return (
    <article
      className="glass-panel flex flex-col gap-1.5 px-4 py-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#06b6d4]/35"
      title={`${item.sublabelTr} • Değer, yıllık hızın saniyeye bölünmesiyle canlı tahmin edilir.`}
    >
      <div className="flex items-center justify-between gap-2 text-[0.76rem] text-[#9ca3af]">
        <span>{item.labelTr}</span>
        <span className="whitespace-nowrap font-medium" style={{ color: badgeColor }}>
          {item.scope === 'turkiye' ? 'TR' : 'WB'} {item.sourceYear}
        </span>
      </div>
      <span
        ref={ref}
        className="block text-[1.4rem] font-bold tracking-[-0.02em] text-[#f3f4f6] tabular-nums"
      />
      <div className="text-[0.72rem] leading-snug text-[#10b981]">{item.sublabelTr}</div>
    </article>
  );
});

const CARD_TICKER_IDS = [
  'global-population',
  'tr-population',
  'global-energy',
  'global-co2',
] as const;

export const LiveCounterGrid: React.FC<LiveCounterGridProps> = ({
  globalTickers,
  turkiyeTickers,
}) => {
  const allTickers = [...globalTickers, ...turkiyeTickers];

  const items = CARD_TICKER_IDS.map((id) => allTickers.find((ticker) => ticker.id === id)).filter(
    (ticker): ticker is LiveTickerMetric => Boolean(ticker)
  );

  return (
    <section
      aria-label="Canlı istatistik kartları"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      {items.map((item) => (
        <KpiCard key={item.id} item={item} />
      ))}
    </section>
  );
};
