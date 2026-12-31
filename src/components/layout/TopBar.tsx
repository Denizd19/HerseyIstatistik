import React, { useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useLiveCounter } from '../../hooks/useLiveCounter';
import type { CountryRecord, LiveTickerMetric } from '../../types/statistics';

interface TopBarProps {
  globalTickers: LiveTickerMetric[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement>;
  countries: CountryRecord[];
  onSelectCountry: (iso3: string) => void;
  isTurkiyeFocused: boolean;
  onToggleTurkiyeFocus: () => void;
  onResetHome: () => void;
}

const TickerItem = React.memo(function TickerItem({
  label,
  baseValue,
  perSecondRate,
  precision = 0,
}: {
  label: string;
  baseValue: number;
  perSecondRate: number;
  precision?: number;
}) {
  const ref = useLiveCounter({
    baseValue,
    perSecondRate,
    precision,
    updateIntervalMs: 150,
  });

  return (
    <span className="whitespace-nowrap">
      {label}
      <b ref={ref} className="ml-1.5 font-semibold text-[#f3f4f6] tabular-nums" />
    </span>
  );
});

export const TopBar: React.FC<TopBarProps> = ({
  globalTickers,
  searchQuery,
  onSearchChange,
  searchInputRef,
  countries,
  onSelectCountry,
  isTurkiyeFocused,
  onToggleTurkiyeFocus,
  onResetHome,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const topTickers = ['global-population', 'global-internet', 'global-co2']
    .map((id) => globalTickers.find((ticker) => ticker.id === id))
    .filter((ticker): ticker is LiveTickerMetric => Boolean(ticker));

  const matchedCountries = useMemo(() => {
    const q = searchQuery.toLocaleLowerCase('tr-TR').trim();
    if (!q) return [];
    return countries
      .filter(
        (c) =>
          c.nameTr.toLocaleLowerCase('tr-TR').includes(q) ||
          c.nameEn.toLocaleLowerCase('tr-TR').includes(q) ||
          c.iso3.toLocaleLowerCase('tr-TR').includes(q) ||
          c.regionTr.toLocaleLowerCase('tr-TR').includes(q)
      )
      .slice(0, 6);
  }, [countries, searchQuery]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && matchedCountries[0]) {
      onSelectCountry(matchedCountries[0].iso3);
      setDropdownOpen(false);
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
      e.currentTarget.blur();
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#090d16]/85 backdrop-blur-[14px]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3">
        {/* Brand */}
        <button
          type="button"
          onClick={onResetHome}
          className="flex items-center gap-2.5 text-[1.15rem] font-extrabold tracking-[-0.02em] text-[#f3f4f6] focus:outline-none"
        >
          <span className="brand-dot" aria-hidden="true" />
          <span>
            HerŞey<span className="text-[#06b6d4]">İstatistik</span>
          </span>
        </button>

        {/* Live Ticker Strip */}
        <div className="hidden items-center gap-5 overflow-x-auto py-1 text-[0.78rem] text-[#9ca3af] tabular-nums lg:flex">
          {topTickers.map((ticker) => (
            <TickerItem
              key={ticker.id}
              label={ticker.labelTr}
              baseValue={ticker.baseValue}
              perSecondRate={ticker.perSecondRate}
              precision={ticker.precision}
            />
          ))}
        </div>

        {/* Search + Türkiye Odaklı Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            ref={searchBoxRef}
            className="relative"
            onBlur={(e) => {
              if (!searchBoxRef.current?.contains(e.relatedTarget as Node | null)) {
                setDropdownOpen(false);
              }
            }}
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9ca3af]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ülke ara (ör. Türkiye)..."
              aria-label="Ülke ara"
              className="w-[195px] rounded-full border border-white/[0.08] bg-white/[0.04] py-1.5 pl-8 pr-7 text-[0.82rem] text-[#f3f4f6] placeholder:text-[#9ca3af] outline-none transition-colors focus:border-[#06b6d4]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Aramayı temizle"
                onClick={() => {
                  onSearchChange('');
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9ca3af] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {dropdownOpen && matchedCountries.length > 0 && (
              <div className="absolute right-0 top-full mt-2 w-60 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0f172a]/95 p-1 shadow-2xl backdrop-blur-xl">
                {matchedCountries.map((c) => (
                  <button
                    key={c.iso3}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onSelectCountry(c.iso3);
                      setDropdownOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#f3f4f6] transition-colors hover:bg-cyan-500/15"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <span aria-hidden="true">{c.flagEmoji}</span>
                      <span>{c.nameTr}</span>
                    </span>
                    <span className="text-[10px] text-[#9ca3af]">{c.iso3}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleTurkiyeFocus}
            className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] font-medium transition-all duration-150 ${
              isTurkiyeFocused
                ? 'border-[#f43f5e]/55 bg-[#f43f5e]/20 text-[#fda4af]'
                : 'border-white/[0.08] bg-white/[0.04] text-[#9ca3af] hover:border-[#f43f5e]/50 hover:bg-[#f43f5e]/15 hover:text-[#fda4af]'
            }`}
          >
            Türkiye Odaklı
          </button>
        </div>
      </div>
    </header>
  );
};
