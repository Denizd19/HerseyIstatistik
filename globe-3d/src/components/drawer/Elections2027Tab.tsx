'use client';

import React from 'react';
import { CalendarDays } from 'lucide-react';
import ProvenanceBadge from '@/components/ProvenanceBadge';
import {
  getActive2027Elections,
  getElection2027ForCountry,
} from '@/services/electionsService';
import type { Election2027Status } from '@/services/types';

interface Elections2027TabProps {
  countryIso3?: string | null;
  countryName?: string | null;
}

function statusBadgeClass(status: Election2027Status): string {
  switch (status) {
    case 'Kesinleşti':
      return 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200';
    case 'Planlandı':
      return 'border-cyan-400/45 bg-cyan-500/20 text-cyan-200';
    case 'Anayasal Takvim':
      return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
    case 'Belirsiz / Doğrulanmadı':
      return 'border-slate-500/45 bg-slate-500/20 text-slate-300';
  }
}

export default function Elections2027Tab({
  countryIso3,
  countryName,
}: Elections2027TabProps) {
  const record = getElection2027ForCountry(countryIso3);
  const global2027 = getActive2027Elections();

  return (
    <div className="space-y-3 text-xs">
      <ProvenanceBadge
        sourceName="2027 Seçim Takvimi (elections-2027.json)"
        status="MODEL"
        note="Kesinleşmemiş tarihler uydurulmaz; yalnızca anayasal pencere veya resmi takvim durumu gösterilir."
      />

      {countryIso3 ? (
        record ? (
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono text-slate-400">
                  {record.countryIso2} / {record.countryIso3}
                </div>
                <div className="text-sm font-bold text-white">{record.countryNameTr}</div>
              </div>
              <span
                className={`shrink-0 rounded-md border px-2 py-0.5 text-[9px] font-bold ${statusBadgeClass(
                  record.status
                )}`}
              >
                {record.status}
              </span>
            </div>

            <div className="rounded-lg bg-white/[0.04] px-2.5 py-2">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">Seçim Türü</div>
              <div className="mt-0.5 font-semibold text-cyan-200">{record.electionType}</div>
            </div>

            <div className="rounded-lg bg-white/[0.04] px-2.5 py-2">
              <div className="text-[9px] uppercase tracking-wider text-slate-400">
                Tarih / Anayasal Pencere
              </div>
              <div className="mt-0.5 font-medium text-white">{record.dateOrWindow}</div>
            </div>

            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10px] leading-relaxed text-slate-300">
              <span className="font-semibold text-slate-200">Kaynak Notu: </span>
              {record.sourceNote}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-500/30 bg-slate-500/10 p-3 text-[11px] text-slate-300">
            <div className="font-semibold text-white">{countryName ?? countryIso3}</div>
            <p className="mt-1 text-slate-400">
              Bu ülke için 2027 yılına ait doğrulanmış resmi seçim kaydı henüz veri setinde yok
              (<span className="text-slate-200">Belirsiz / Doğrulanmadı</span>).
            </p>
          </div>
        )
      ) : null}

      {/* Global 2027 Election Calendar Quick List */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <CalendarDays className="h-3.5 w-3.5 text-cyan-400" />
          <span>2027 Küresel Seçim Takvimi ({global2027.length} Ülke)</span>
        </div>
        <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
          {global2027.map((e) => (
            <div
              key={e.countryIso2}
              className={`rounded-lg border px-2.5 py-2 ${
                e.countryIso3 === countryIso3
                  ? 'border-cyan-400/50 bg-cyan-500/10'
                  : 'border-white/[0.07] bg-white/[0.025]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">
                  {e.countryNameTr}{' '}
                  <span className="font-mono text-[9px] text-slate-500">({e.countryIso2})</span>
                </span>
                <span
                  className={`rounded border px-1.5 py-px text-[8px] font-bold ${statusBadgeClass(
                    e.status
                  )}`}
                >
                  {e.status}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-cyan-200/90">{e.electionType}</div>
              <div className="text-[9px] text-slate-400">{e.dateOrWindow}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
