'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { getCountryMinimumWage } from '@/services/minimumWageService';
import type { ConnectivityPayload, CountryMacroStat } from '@/services/types';

interface CountryCompareCardProps {
  primary: CountryMacroStat;
  countries: CountryMacroStat[];
  connectivityData?: ConnectivityPayload | null;
}

const FMT1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const FMT2 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

interface CompareRow {
  label: string;
  aVal: number | null;
  bVal: number | null;
  aText: string;
  bText: string;
}

export default function CountryCompareCard({
  primary,
  countries,
  connectivityData = null,
}: CountryCompareCardProps) {
  const [open, setOpen] = useState(false);
  const [targetIso3, setTargetIso3] = useState<string>(() =>
    primary.iso3 === 'TUR' ? 'DEU' : 'TUR'
  );

  const candidates = useMemo(
    () =>
      [...countries]
        .filter((c) => c.iso3 !== primary.iso3)
        .sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    [countries, primary.iso3]
  );

  const secondary = useMemo(
    () =>
      candidates.find((c) => c.iso3 === targetIso3) ??
      candidates[0] ??
      null,
    [candidates, targetIso3]
  );

  if (candidates.length === 0) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 py-2 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
      >
        <ArrowLeftRight className="h-3.5 w-3.5" />
        <span>Başka Ülkeyle Yan Yana Kıyasla</span>
      </button>
    );
  }

  if (!secondary) return null;

  const connA = connectivityData?.countries.find((c) => c.iso3 === primary.iso3);
  const connB = connectivityData?.countries.find((c) => c.iso3 === secondary.iso3);
  const wageA = getCountryMinimumWage(primary.iso3);
  const wageB = getCountryMinimumWage(secondary.iso3);

  const rows: CompareRow[] = [
    {
      label: 'Nüfus',
      aVal: primary.population,
      bVal: secondary.population,
      aText: `${FMT1.format(primary.population / 1e6)}M`,
      bText: `${FMT1.format(secondary.population / 1e6)}M`,
    },
    {
      label: 'GSYİH',
      aVal: primary.gdpUsd,
      bVal: secondary.gdpUsd,
      aText: primary.gdpUsd ? `$${FMT2.format(primary.gdpUsd / 1e12)}T` : '—',
      bText: secondary.gdpUsd ? `$${FMT2.format(secondary.gdpUsd / 1e12)}T` : '—',
    },
    {
      label: 'Yaşam Bekl.',
      aVal: primary.whoLifeExp ?? primary.lifeExp,
      bVal: secondary.whoLifeExp ?? secondary.lifeExp,
      aText: `${FMT1.format(primary.whoLifeExp ?? primary.lifeExp)} y`,
      bText: `${FMT1.format(secondary.whoLifeExp ?? secondary.lifeExp)} y`,
    },
    {
      label: 'Enflasyon',
      aVal: primary.inflationPct,
      bVal: secondary.inflationPct,
      aText: primary.inflationPct != null ? `%${FMT1.format(primary.inflationPct)}` : '—',
      bText: secondary.inflationPct != null ? `%${FMT1.format(secondary.inflationPct)}` : '—',
    },
    {
      label: '4.5G/5G Hız',
      aVal: connA?.downloadMbps ?? null,
      bVal: connB?.downloadMbps ?? null,
      aText: connA ? `${Math.round(connA.downloadMbps)} Mbps` : '—',
      bText: connB ? `${Math.round(connB.downloadMbps)} Mbps` : '—',
    },
    {
      label: 'Şebeke CO₂',
      aVal: primary.carbonIntensity,
      bVal: secondary.carbonIntensity,
      aText: primary.carbonIntensity != null ? `${Math.round(primary.carbonIntensity)} g` : '—',
      bText: secondary.carbonIntensity != null ? `${Math.round(secondary.carbonIntensity)} g` : '—',
    },
    {
      label: 'Asgari Ücret',
      aVal: null,
      bVal: null,
      aText:
        wageA?.monthlyAmount != null
          ? `${wageA.monthlyAmount.toLocaleString('tr-TR')} ${wageA.currency}`
          : wageA?.status === 'UNAVAILABLE'
          ? 'UNAVAILABLE'
          : '—',
      bText:
        wageB?.monthlyAmount != null
          ? `${wageB.monthlyAmount.toLocaleString('tr-TR')} ${wageB.currency}`
          : wageB?.status === 'UNAVAILABLE'
          ? 'UNAVAILABLE'
          : '—',
    },
  ];

  return (
    <div className="space-y-2.5 rounded-xl border border-cyan-400/35 bg-cyan-950/20 p-3 text-xs tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-cyan-200">
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span>Ülke Kıyaslama</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Kıyaslamayı kapat"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 items-center gap-2">
        <div className="truncate rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2 py-1 text-center font-bold text-cyan-100">
          {primary.nameTr}
        </div>
        <select
          value={secondary.iso3}
          onChange={(e) => setTargetIso3(e.target.value)}
          aria-label="Kıyaslanacak ikinci ülke"
          className="w-full truncate rounded-lg border border-amber-400/35 bg-slate-950/90 px-2 py-1 text-[11px] font-semibold text-amber-200 focus:outline-none"
        >
          {candidates.map((c) => (
            <option key={c.iso3} value={c.iso3}>
              {c.nameTr} ({c.iso3})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        {rows.map((r) => {
          const max =
            r.aVal != null && r.bVal != null
              ? Math.max(Math.abs(r.aVal), Math.abs(r.bVal), 1)
              : null;
          const pctA = max && r.aVal != null ? Math.min(100, (Math.abs(r.aVal) / max) * 100) : 0;
          const pctB = max && r.bVal != null ? Math.min(100, (Math.abs(r.bVal) / max) * 100) : 0;

          return (
            <div key={r.label} className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-mono font-semibold text-cyan-300">{r.aText}</span>
                <span className="text-slate-400">{r.label}</span>
                <span className="font-mono font-semibold text-amber-300">{r.bText}</span>
              </div>
              {max != null && (
                <div className="grid grid-cols-2 gap-1">
                  <div className="flex h-1.5 justify-end overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-cyan-400"
                      style={{ width: `${pctA}%` }}
                    />
                  </div>
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${pctB}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
