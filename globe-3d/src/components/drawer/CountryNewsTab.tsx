'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import { ISO3_TO_ISO2 } from '@/lib/newsDedupe';
import { fetchCountryNews, type NewsResponse } from '@/services/newsService';
import type { GeopoliticalNewsItem } from '@/services/types';

interface CountryNewsTabProps {
  countryIso3?: string | null;
  countryName?: string | null;
}

export default function CountryNewsTab({
  countryIso3,
  countryName,
}: CountryNewsTabProps) {
  const [lang, setLang] = useState<'all' | 'tr' | 'en'>('all');
  const [items, setItems] = useState<GeopoliticalNewsItem[]>([]);
  const [meta, setMeta] = useState<Pick<NewsResponse, 'source' | 'sourceName' | 'updatedAt' | 'statusNote'> | null>(null);
  const [loading, setLoading] = useState(true);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [syncSeq, setSyncSeq] = useState(0);

  const iso2 = countryIso3 ? ISO3_TO_ISO2[countryIso3.toUpperCase()] : undefined;

  useEffect(() => {
    // Immediately clear previous country's news & abort any in-flight request
    const controller = new AbortController();
    setItems([]);
    setMeta(null);
    setLoading(true);
    setSecondsAgo(0);

    const load = async () => {
      try {
        const res = await fetchCountryNews(
          {
            countryIso2: iso2,
            countryIso3: countryIso3 ?? undefined,
            countryName: countryName ?? undefined,
            lang,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setItems(res.items);
        setMeta({
          source: res.source,
          sourceName: res.sourceName,
          updatedAt: res.updatedAt,
          statusNote: res.statusNote,
        });
        setSecondsAgo(0);
        setLoading(false);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || controller.signal.aborted) return;
        setMeta({
          source: 'fallback',
          sourceName: 'GDELT (Bağlantı Hatası)',
          updatedAt: Date.now(),
          statusNote: 'Ülke haberleri çekilemedi. Eski veya farklı ülke haberleri gösterilmiyor.',
        });
        setLoading(false);
      }
    };

    void load();
    // Continuous background sync every 90s while this tab is open
    const pollTimer = setInterval(() => {
      void load();
    }, 90_000);

    return () => {
      controller.abort();
      clearInterval(pollTimer);
    };
  }, [iso2, countryIso3, countryName, lang, syncSeq]);

  // Live "Son Senkronizasyon" seconds ticker
  useEffect(() => {
    const t = setInterval(() => setSecondsAgo((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [countryIso3, lang, syncSeq]);

  return (
    <div className="space-y-2.5 text-xs">
      {/* Scope, Language Filter & Sync Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] p-0.5 text-[10px]">
          {([
            ['all', 'Tümü'],
            ['tr', 'TR'],
            ['en', 'EN'],
          ] as const).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLang(id)}
              className={`rounded px-2 py-0.5 font-semibold ${
                lang === id ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[9px] text-slate-400 tabular-nums">
          <span>Son senk: {secondsAgo} sn</span>
          <button
            type="button"
            onClick={() => setSyncSeq((s) => s + 1)}
            aria-label="Haberleri senkronize et"
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {meta && (
        <ProvenanceBadge
          sourceName={`${meta.sourceName ?? 'GDELT'} • ${countryName ?? 'Küresel'}${iso2 ? ` (${iso2})` : ''}`}
          status={mapSourceModeToProvenance(meta.source)}
          updatedAt={meta.updatedAt}
          note={meta.statusNote}
        />
      )}

      {loading && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
          <span>{countryName ?? 'Küresel'} için canlı haberler senkronize ediliyor...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-slate-400">
          {meta?.statusNote ??
            `${countryName ?? 'Bu bölge'} için son 24 saatte doğrulanmış canlı haber bulunamadı.`}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <a
              key={n.canonicalId ?? n.id}
              href={n.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 transition-colors hover:border-cyan-400/45 hover:bg-cyan-500/[0.06]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="line-clamp-2 text-[11px] font-semibold leading-snug text-slate-100">
                  {n.title}
                </div>
                <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[9px] text-slate-400">
                <span className="font-medium text-cyan-300">{n.source}</span>
                <span>•</span>
                <span>{n.countryName}</span>
                <span>•</span>
                <span className="font-mono">
                  {new Date(n.publishedAt).toLocaleTimeString('tr-TR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span
                  className={`ml-auto rounded px-1 py-px font-bold uppercase ${
                    n.tone === 'gerilim'
                      ? 'bg-rose-500/20 text-rose-300'
                      : n.tone === 'pozitif'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {n.tone}
                </span>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
