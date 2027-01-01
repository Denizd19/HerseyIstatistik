'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import type {
  AuroraForecast,
  CyberThreatArc,
  EarthquakeEvent,
  EonetEvent,
} from '@/services/types';

interface GlobalBriefingModalProps {
  open: boolean;
  onClose: () => void;
  earthquakes: EarthquakeEvent[];
  eonetEvents: EonetEvent[];
  cyberThreats?: CyberThreatArc[];
  flightCount: number;
  aurora: AuroraForecast | null;
}

interface BriefingResult {
  mode: 'LIVE' | 'LOCAL';
  provider: string;
  generatedAt: string;
  result: string;
}

export default function GlobalBriefingModal({
  open,
  onClose,
  earthquakes,
  eonetEvents,
  cyberThreats = [],
  flightCount,
  aurora,
}: GlobalBriefingModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<BriefingResult | null>(null);

  const generateBriefing = useCallback(async () => {
    setLoading(true);
    setError(null);

    const majorQuakes = earthquakes.filter((q) => q.mag >= 5);
    const topQuakes = [...earthquakes]
      .sort((a, b) => b.mag - a.mag)
      .slice(0, 4)
      .map((q) => `M${q.mag.toFixed(1)} ${q.place} (${q.depthKm.toFixed(0)} km)`)
      .join('; ');
    const topEvents = eonetEvents
      .slice(0, 4)
      .map((e) => `${e.categoryLabelTr}: ${e.title}`)
      .join('; ');
    const critCyber = cyberThreats.filter((c) => c.severity === 'critical').length;

    const summaryPrompt = [
      `Anlık Küresel Durum Özeti Talebi (${new Date().toISOString().slice(0, 16)} UTC):`,
      `- Son 24 saatte ${earthquakes.length} deprem (${majorQuakes.length} adet M5+). En büyükleri: ${topQuakes || 'Kayıt yok'}.`,
      `- NASA EONET aktif doğal olay sayısı: ${eonetEvents.length}. Öne çıkanlar: ${topEvents || 'Kayıt yok'}.`,
      `- NOAA Uzay Havası: Kp ${aurora ? aurora.kpIndex.toFixed(1) : 'bilinmiyor'} (${aurora?.stormLevelTr ?? 'veri yok'}).`,
      `- Küresel izlenen aktif uçuş sayısı: ${flightCount.toLocaleString('tr-TR')}.`,
      `- İnternet & siber anomali kayıtları: ${cyberThreats.length} aktif akış (${critCyber} kritik seviye).`,
      `Bu anlık verilerden kısa, maddeli bir Türkçe yönetici brifingi üret.`,
    ].join('\n');

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: summaryPrompt, allowFallback: true }),
      });
      const json = (await res.json()) as Partial<BriefingResult> & { error?: string };
      if (!res.ok || !json.result) {
        setError(json.error || `Brifing oluşturulamadı (HTTP ${res.status}).`);
        return;
      }
      setData(json as BriefingResult);
    } catch {
      setError('Brifing sunucusuna bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [earthquakes, eonetEvents, cyberThreats, flightCount, aurora]);

  useEffect(() => {
    if (open && !data && !loading) {
      void generateBriefing();
    }
  }, [open, data, loading, generateBriefing]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Küresel AI Durum Brifingi"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-hud flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-violet-400/40 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-300" />
            <div>
              <h2 className="text-sm font-bold text-white">Anlık Küresel Durum Brifingi</h2>
              <p className="text-[10px] text-slate-400">
                USGS + NASA EONET + NOAA Kp + ADS-B + Siber telemetri özeti
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void generateBriefing()}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-40"
              title="Brifingi Yenile"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Brifingi kapat"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-300">
              <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
              <span>Canlı küresel verilerden 30 saniyelik brifing hazırlanıyor...</span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-rose-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void generateBriefing()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold"
              >
                <RotateCcw className="h-3 w-3" /> Tekrar Dene
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2 text-[10px]">
                <span className="text-slate-300">{data.provider}</span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono font-bold ${
                    data.mode === 'LIVE'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {data.mode === 'LIVE' ? 'LIVE AI' : 'LOCAL · Kural Tabanlı Özet'}
                </span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-100">
                {data.result}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
