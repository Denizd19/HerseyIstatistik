'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  Sparkles,
  Square,
} from 'lucide-react';
import { AI_INPUT_MAX_CHARS, AI_INPUT_MIN_CHARS } from '@/lib/aiRateLimit';

interface AnalyzeSuccess {
  mode: 'LIVE' | 'LOCAL';
  provider: string;
  remainingQuota: number;
  generatedAt: string;
  result: string;
}

const SAMPLE_TEXT =
  'Türkiye 2026 yılında enerji ithalatını azaltmak için güneş ve rüzgar kurulu gücünü %14 artırdı. Aynı dönemde enflasyon ve bölgesel ticaret koridorlarındaki navlun maliyetleri makroekonomik dengeyi etkilemeye devam ediyor.';

export default function AiAnalyzerClient() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyzeSuccess | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const runAnalysis = useCallback(async () => {
    const trimmed = input.trim();
    if (trimmed.length < AI_INPUT_MIN_CHARS) {
      setError(`Lütfen en az ${AI_INPUT_MIN_CHARS} karakterlik bir metin veya soru girin.`);
      return;
    }
    if (trimmed.length > AI_INPUT_MAX_CHARS) {
      setError(`Metin en fazla ${AI_INPUT_MAX_CHARS.toLocaleString('tr-TR')} karakter olabilir.`);
      return;
    }

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
        signal: ctrl.signal,
      });
      const payload = (await res.json()) as Partial<AnalyzeSuccess> & { error?: string };
      if (!res.ok) {
        setError(payload.error || `İstek başarısız oldu (HTTP ${res.status}).`);
        return;
      }
      if (payload.result) {
        setData(payload as AnalyzeSuccess);
      } else {
        setError('Sunucudan boş yanıt döndü.');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError('Analiz kullanıcı tarafından iptal edildi.');
      } else {
        setError('Sunucuya bağlanılamadı. Ağ bağlantınızı kontrol edip tekrar deneyin.');
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  }, [input]);

  const cancelAnalysis = () => {
    abortRef.current?.abort();
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleCopy = async () => {
    if (!data?.result) return;
    try {
      await navigator.clipboard.writeText(data.result);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Panoya kopyalama tarayıcı tarafından engellendi.');
    }
  };

  const handleDownload = () => {
    if (!data?.result) return;
    const blob = new Blob([data.result], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `herseyistatistik-analiz-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !loading) {
      e.preventDefault();
      void runAnalysis();
    }
  };

  return (
    <main className="min-h-screen bg-[#030712] px-4 py-6 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        {/* Minimal Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              3D/2D Küreye Dön
            </Link>
            <div>
              <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white sm:text-xl">
                <Sparkles className="h-4 w-4 text-cyan-400" />
                Küresel İstatistik & Haber AI Analizcisi
              </h1>
              <p className="text-xs text-slate-400">
                Ülke raporu, haber veya istatistik metni girin; özet, sayısal bulgular ve doğrulama
                notları çıkarılsın.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] text-slate-400">
            Kısayol: Ctrl + Enter
          </span>
        </header>

        {/* Single-Screen Glass Workspace */}
        <section className="glass-hud flex flex-col gap-4 rounded-2xl border border-white/10 p-4 sm:p-6">
          {/* 1 Input Area */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ai-input" className="font-semibold text-slate-200">
                Analiz Edilecek Metin veya Konu
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInput(SAMPLE_TEXT);
                    setError(null);
                  }}
                  className="text-[11px] text-cyan-300 hover:text-cyan-200"
                >
                  Örnek Metin Doldur
                </button>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    input.length > AI_INPUT_MAX_CHARS ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  {input.length.toLocaleString('tr-TR')} / {AI_INPUT_MAX_CHARS.toLocaleString('tr-TR')}
                </span>
              </div>
            </div>

            <textarea
              id="ai-input"
              rows={5}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Örn: Bir ülkenin makroekonomik verisini, haber metnini veya küresel bir istatistik sorusunu buraya yapıştırın..."
              className="w-full resize-y rounded-xl border border-white/10 bg-slate-950/85 p-3.5 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>

          {/* 1 Trigger Button (+ Cancel when loading) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void runAnalysis()}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analiz Ediliyor...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Analiz Et
                  </>
                )}
              </button>

              {loading && (
                <button
                  type="button"
                  onClick={cancelAnalysis}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                >
                  <Square className="h-3.5 w-3.5" />
                  İptal Et
                </button>
              )}
            </div>

            {/* Copy / Download Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!data?.result}
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Kopyala
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!data?.result}
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                İndir (.md)
              </button>
            </div>
          </div>

          {/* 1 Result Box (Loading / Error / Empty / Data) */}
          <div className="min-h-[220px] rounded-xl border border-white/10 bg-slate-950/75 p-4">
            {error && (
              <div className="flex flex-col items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void runAnalysis()}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
                >
                  <RotateCcw className="h-3 w-3" />
                  Tekrar Dene
                </button>
              </div>
            )}

            {!error && loading && (
              <div className="flex h-44 flex-col items-center justify-center gap-2 text-xs text-slate-300">
                <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                <span>Sunucu üzerinden güvenli analiz yapılıyor (zaman aşımı: 12 sn)...</span>
              </div>
            )}

            {!error && !loading && !data && (
              <div className="flex h-44 flex-col items-center justify-center gap-1.5 text-center text-xs text-slate-400">
                <Sparkles className="h-5 w-5 text-slate-500" />
                <div className="font-semibold text-slate-300">Henüz analiz sonucu yok</div>
                <p className="max-w-md text-[11px] text-slate-500">
                  Yukarıya bir ülke verisi veya haber metni girip <b>Analiz Et</b> düğmesine basın
                  (veya <b>Ctrl + Enter</b> kullanın).
                </p>
              </div>
            )}

            {!error && !loading && data && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-[11px]">
                  <span className="font-medium text-slate-300">{data.provider}</span>
                  <div className="flex items-center gap-2 font-mono text-[10px]">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-bold ${
                        data.mode === 'LIVE'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {data.mode === 'LIVE' ? 'CANLI AI' : 'LOCAL · Kural Tabanlı Özet'}
                    </span>
                    <span className="text-slate-400">
                      Kalan dk kotası: {data.remainingQuota}
                    </span>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-100">
                  {data.result}
                </pre>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
