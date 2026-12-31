'use client';

import React, { useEffect, useState } from 'react';
import ProvenanceBadge from '@/components/ProvenanceBadge';
import { getCountryMinimumWage } from '@/services/minimumWageService';

interface FxApiResponse {
  source: 'live' | 'cache' | 'unavailable';
  sourceName: string;
  updatedAt: number;
  base: string;
  date: string | null;
  rates: Record<string, number> | null;
}

interface CountryMinimumWageCardProps {
  iso3: string;
}

const FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

// Module-level 10-minute shared FX cache so switching countries fires /api/fx only once
let fxCache: { data: FxApiResponse; expiresAt: number } | null = null;
let fxInFlight: Promise<FxApiResponse | null> | null = null;

function getSharedFxUsd(): Promise<FxApiResponse | null> {
  if (fxCache && fxCache.expiresAt > Date.now()) {
    return Promise.resolve(fxCache.data);
  }
  if (fxInFlight) return fxInFlight;

  fxInFlight = fetch('/api/fx?base=USD')
    .then((r) => r.json() as Promise<FxApiResponse>)
    .then((data) => {
      fxCache = { data, expiresAt: Date.now() + 10 * 60_000 };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      fxInFlight = null;
    });
  return fxInFlight;
}

export default function CountryMinimumWageCard({ iso3 }: CountryMinimumWageCardProps) {
  const rec = getCountryMinimumWage(iso3);
  const [fx, setFx] = useState<FxApiResponse | null>(() =>
    fxCache && fxCache.expiresAt > Date.now() ? fxCache.data : null
  );

  useEffect(() => {
    let cancelled = false;
    void getSharedFxUsd().then((j) => {
      if (!cancelled && j) setFx(j);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const usdRate = rec && fx?.rates ? (rec.currency === 'USD' ? 1 : fx.rates[rec.currency] ?? null) : null;
  const approxUsdMonthly =
    rec?.monthlyAmount && usdRate && usdRate > 0 ? rec.monthlyAmount / usdRate : null;

  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs tabular-nums">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-white">Asgari Ücret & Refah Endeksleri</span>
        <span className="font-mono text-[10px] text-slate-400">
          {rec ? `${rec.effectiveYear} • ${rec.currency}` : 'ILOSTAT'}
        </span>
      </div>

      {rec ? (
        <>
          <ProvenanceBadge
            sourceName="ILOSTAT / Ulusal Tarife + WHR/GPI 2026"
            status={rec.status}
            note={rec.sourceNote}
          />
          {rec.status === 'UNAVAILABLE' ? (
            <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">
              Yasal ulusal asgari ücret bulunmuyor (toplu sözleşme / bölgesel tarife).
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="text-[10px] text-slate-400">Aylık Tarife</div>
                <div className="font-mono text-sm font-bold text-emerald-300">
                  {rec.monthlyAmount != null
                    ? `${FMT.format(rec.monthlyAmount)} ${rec.currency}`
                    : '—'}
                </div>
                {approxUsdMonthly != null && (
                  <div className="font-mono text-[9px] text-slate-400">
                    ≈ ${Math.round(approxUsdMonthly).toLocaleString('tr-TR')} USD (Frankfurter)
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-white/[0.04] p-2">
                <div className="text-[10px] text-slate-400">Saatlik Tarife</div>
                <div className="font-mono text-sm font-bold text-cyan-300">
                  {rec.hourlyAmount != null
                    ? `${FMT.format(rec.hourlyAmount)} ${rec.currency}`
                    : '—'}
                </div>
                {fx?.date && usdRate != null && rec.currency !== 'USD' && (
                  <div className="font-mono text-[9px] text-slate-400">
                    1 USD = {FMT.format(usdRate)} {rec.currency}
                  </div>
                )}
              </div>
            </div>
          )}

          {(rec.whr2026Score != null || rec.gpi2026Score != null) && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                <div className="text-[9px] text-slate-400">WHR 2026 Mutluluk</div>
                <div className="font-mono font-bold text-amber-300">
                  {rec.whr2026Score != null ? `${rec.whr2026Score.toFixed(2)} / 10` : '—'}
                </div>
              </div>
              <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                <div className="text-[9px] text-slate-400">GPI 2026 Barış</div>
                <div className="font-mono font-bold text-sky-300">
                  {rec.gpi2026Score != null ? rec.gpi2026Score.toFixed(2) : '—'}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <ProvenanceBadge
          sourceName="ILOSTAT Ulusal Asgari Ücret"
          status="UNAVAILABLE"
          note="Bu ülke için doğrulanmış ulusal asgari ücret kaydı mevcut değil (uydurma rakam üretilmedi)."
        />
      )}
    </div>
  );
}
