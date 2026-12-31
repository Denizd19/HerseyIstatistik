'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Crosshair, X } from 'lucide-react';
import { computeCountryComparisonRows } from '@/lib/countryCompare';
import type { ConnectivityPayload, CountryMacroStat } from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

interface CountryCompareCardProps {
  primary: CountryMacroStat;
  countries: CountryMacroStat[];
  connectivityData?: ConnectivityPayload | null;
}

let sharedRates: Record<string, number> | null = null;

export default function CountryCompareCard({
  primary,
  countries,
  connectivityData = null,
}: CountryCompareCardProps) {
  const compareIso3 = useGlobeStore((s) => s.compareCountryIso3);
  const setCompareIso3 = useGlobeStore((s) => s.setCompareCountryIso3);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const [fxRates, setFxRates] = useState<Record<string, number> | null>(sharedRates);

  useEffect(() => {
    if (!compareIso3 || sharedRates) return;
    let cancelled = false;
    void fetch('/api/fx?base=USD')
      .then((r) => r.json() as Promise<{ rates?: Record<string, number> | null }>)
      .then((j) => {
        if (!cancelled && j.rates) {
          sharedRates = j.rates;
          setFxRates(j.rates);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [compareIso3]);

  const candidates = useMemo(
    () =>
      [...countries]
        .filter((c) => c.iso3 !== primary.iso3)
        .sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    [countries, primary.iso3]
  );

  const secondary = useMemo(() => {
    if (!compareIso3) return null;
    return (
      candidates.find((c) => c.iso3.toUpperCase() === compareIso3.toUpperCase()) ??
      candidates[0] ??
      null
    );
  }, [candidates, compareIso3]);

  if (candidates.length === 0) return null;

  if (!compareIso3 || !secondary) {
    return (
      <button
        type="button"
        onClick={() => setCompareIso3(primary.iso3 === 'TUR' ? 'DEU' : 'TUR')}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 py-2 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
      >
        <ArrowLeftRight className="h-3.5 w-3.5" />
        <span>Kıyasla (Yan Yana Ülke Analizi)</span>
      </button>
    );
  }

  const connA = connectivityData?.countries.find((c) => c.iso3 === primary.iso3) ?? null;
  const connB = connectivityData?.countries.find((c) => c.iso3 === secondary.iso3) ?? null;
  const rows = computeCountryComparisonRows(primary, secondary, connA, connB, fxRates);

  return (
    <div className="space-y-2.5 rounded-xl border border-cyan-400/35 bg-cyan-950/20 p-3 text-xs tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-cyan-200">
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span>Yan Yana Kıyaslama</span>
        </div>
        <button
          type="button"
          onClick={() => setCompareIso3(null)}
          className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Kıyaslamayı kapat"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Country A vs Country B Header + 1-Click Camera Focus */}
      <div className="grid grid-cols-2 items-center gap-2">
        <button
          type="button"
          onClick={() => flyTo({ lat: primary.lat, lng: primary.lng, altitude: 1.25 })}
          title={`${primary.nameTr} konumuna odaklan`}
          className="flex items-center justify-center gap-1 truncate rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-1 font-bold text-cyan-100 hover:bg-cyan-500/25"
        >
          <Crosshair className="h-3 w-3 shrink-0" />
          <span className="truncate">{primary.nameTr}</span>
        </button>
        <div className="flex items-center gap-1">
          <select
            value={secondary.iso3}
            onChange={(e) => setCompareIso3(e.target.value)}
            aria-label="Kıyaslanacak ikinci ülke"
            className="min-w-0 flex-1 truncate rounded-lg border border-amber-400/35 bg-slate-950/90 px-1.5 py-1 text-[11px] font-semibold text-amber-200 focus:outline-none"
          >
            {candidates.map((c) => (
              <option key={c.iso3} value={c.iso3}>
                {c.nameTr} ({c.iso3})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => flyTo({ lat: secondary.lat, lng: secondary.lng, altitude: 1.25 })}
            title={`${secondary.nameTr} konumuna odaklan`}
            className="shrink-0 rounded-lg border border-amber-400/35 bg-amber-500/15 p-1 text-amber-200 hover:bg-amber-500/25"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Metrics Rows with Delta % and Explicit UNAVAILABLE */}
      <div className="space-y-2">
        {rows.map((r) => {
          const max =
            r.aVal != null && r.bVal != null
              ? Math.max(Math.abs(r.aVal), Math.abs(r.bVal), 1)
              : null;
          const pctA = max && r.aVal != null ? Math.min(100, (Math.abs(r.aVal) / max) * 100) : 0;
          const pctB = max && r.bVal != null ? Math.min(100, (Math.abs(r.bVal) / max) * 100) : 0;

          return (
            <div key={r.key} className="space-y-1">
              <div className="flex items-center justify-between gap-1 text-[10px]">
                <span
                  className={`truncate font-mono font-semibold ${
                    r.aUnavailable ? 'text-rose-300/80' : 'text-cyan-300'
                  }`}
                >
                  {r.aText}
                </span>
                <span className="shrink-0 text-center text-slate-400">
                  {r.label}
                  {r.deltaPct != null && (
                    <span
                      className={`ml-1 rounded px-1 py-px font-mono text-[8.5px] font-bold ${
                        r.deltaPct >= 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {r.deltaPct >= 0 ? `+${r.deltaPct}%` : `${r.deltaPct}%`}
                    </span>
                  )}
                </span>
                <span
                  className={`truncate text-right font-mono font-semibold ${
                    r.bUnavailable ? 'text-rose-300/80' : 'text-amber-300'
                  }`}
                >
                  {r.bText}
                </span>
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
