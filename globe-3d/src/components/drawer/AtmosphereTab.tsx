'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import type { PointWeatherData, PointWeatherHourlyPoint } from '@/services/types';
import { fetchPointWeather } from '@/services/weather/pointWeatherService';

const FMT1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

function HourlyTempChart({ hourly }: { hourly: PointWeatherHourlyPoint[] }) {
  if (hourly.length < 2) return null;
  const temps = hourly.map((h) => h.tempC);
  const minT = Math.min(...temps);
  const maxT = Math.max(...temps);
  const span = Math.max(2, maxT - minT);

  const pts = hourly.map((h, i) => {
    const x = 14 + (i / (hourly.length - 1)) * 252;
    const y = 62 - ((h.tempC - minT) / span) * 44;
    return { x, y, ...h };
  });

  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `14,68 ${polyline} ${pts[pts.length - 1]!.x.toFixed(1)},68`;

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
      <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400">
        <span>24 Saatlik Sıcaklık Eğrisi</span>
        <span className="font-mono text-sky-300 tabular-nums">
          {FMT1.format(minT)}°C – {FMT1.format(maxT)}°C
        </span>
      </div>
      <svg viewBox="0 0 280 82" className="h-20 w-full">
        <defs>
          <linearGradient id="tempAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#tempAreaGrad)" />
        <polyline
          points={polyline}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {pts.map((p, idx) => (
          <g key={p.hour}>
            <circle cx={p.x} cy={p.y} r="2.2" fill="#e0f2fe" />
            {idx % 3 === 0 && (
              <text
                x={p.x}
                y={78}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="7.5"
                fontFamily="monospace"
              >
                {p.hour}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

interface AtmosphereTabProps {
  lat: number;
  lng: number;
  label: string;
  initialData?: PointWeatherData | null;
}

export default function AtmosphereTab({
  lat,
  lng,
  label,
  initialData = null,
}: AtmosphereTabProps) {
  const [weather, setWeather] = useState<PointWeatherData | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (
      initialData &&
      refreshTick === 0 &&
      Math.abs(initialData.lat - lat) < 0.05 &&
      Math.abs(initialData.lng - lng) < 0.05
    ) {
      setWeather(initialData);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchPointWeather(lat, lng, label)
      .then((res) => {
        if (!cancelled) {
          setWeather(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lat, lng, label, initialData, refreshTick]);

  if (loading && !weather) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
        <span>Open-Meteo &amp; CAMS atmosfer verisi yükleniyor...</span>
      </div>
    );
  }

  if (!weather) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
        Bu koordinat için atmosfer verisi alınamadı.
      </div>
    );
  }

  const aq = weather.airQuality;

  return (
    <div className="space-y-2.5 text-xs tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <ProvenanceBadge
            sourceName={weather.sourceName || 'Open-Meteo + CAMS'}
            status={mapSourceModeToProvenance(weather.source)}
            updatedAt={weather.fetchedAtUtc || weather.updatedAt}
            note={weather.errorNote}
          />
        </div>
        <button
          type="button"
          onClick={() => setRefreshTick((t) => t + 1)}
          aria-label="Hava durumunu yenile"
          className="shrink-0 rounded-lg border border-white/10 bg-white/[0.04] p-2 text-slate-300 hover:border-sky-400/50 hover:text-sky-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Hero Temperature & Sea-Level Pressure */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3 text-center">
          <div className="font-mono text-2xl font-extrabold text-white">
            {FMT1.format(weather.temperatureC)}°C
          </div>
          <div className="mt-0.5 text-[10px] font-semibold text-sky-200">
            {weather.conditionTr}
          </div>
          <div className="mt-0.5 text-[9px] text-slate-400">
            Hissedilen {FMT1.format(weather.apparentTemperatureC)}°C
          </div>
        </div>
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-center">
          <div className="font-mono text-xl font-extrabold text-violet-200">
            {weather.pressureMslHpa ?? weather.pressureHpa}
          </div>
          <div className="mt-0.5 text-[10px] font-semibold text-violet-300">
            hPa (Deniz Seviyesi)
          </div>
          <div className="mt-0.5 text-[9px] text-slate-400">
            Saat Dilimi: {weather.timezone || 'UTC'}
          </div>
          {(weather.sunrise || weather.sunset) && (
            <div className="mt-0.5 font-mono text-[9px] text-amber-200/90">
              ☀ {weather.sunrise?.slice(11, 16) ?? '—'} / ☾ {weather.sunset?.slice(11, 16) ?? '—'}
            </div>
          )}
        </div>
      </div>

      {/* Core Meteorological KPIs */}
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
          <div className="text-[9px] text-slate-400">Nem</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-cyan-300">
            %{weather.humidityPct}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
          <div className="text-[9px] text-slate-400">Rüzgar</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-teal-300">
            {FMT1.format(weather.windSpeedKmh)} km/s
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
          <div className="text-[9px] text-slate-400">Hamle / Yön</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-white">
            {weather.windGustsKmh != null ? `${Math.round(weather.windGustsKmh)}` : '—'} • {weather.windDirectionDeg}°
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
          <div className="text-[9px] text-slate-400">Bulut / Yağış</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-200">
            %{weather.cloudCoverPct ?? 0} • {FMT1.format(weather.precipitationMm ?? 0)} mm
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
          <div className="text-[9px] text-slate-400">Görüş</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-200">
            {weather.visibilityKm != null ? `${FMT1.format(weather.visibilityKm)} km` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
          <div className="text-[9px] text-slate-400">UV İndeksi</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-amber-300">
            {FMT1.format(weather.uvIndex)}
          </div>
        </div>
      </div>

      {/* Hourly Temperature Series */}
      <HourlyTempChart hourly={weather.hourly ?? []} />

      {/* Open-Meteo CAMS Air Quality Breakdown */}
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[9px] uppercase tracking-wider text-emerald-300">
          <span>Hava Kalitesi &amp; Gazlar (CAMS)</span>
          {aq?.aqi != null && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono font-bold text-emerald-200">
              AQI {aq.aqi}
            </span>
          )}
        </div>
        {aq ? (
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[10px]">
            <div className="rounded bg-white/[0.04] p-1.5">
              <div className="text-[8px] text-slate-400">PM2.5</div>
              <div className="font-bold text-amber-300">{aq.pm25 ?? '—'}</div>
            </div>
            <div className="rounded bg-white/[0.04] p-1.5">
              <div className="text-[8px] text-slate-400">PM10</div>
              <div className="font-bold text-amber-200">{aq.pm10 ?? '—'}</div>
            </div>
            <div className="rounded bg-white/[0.04] p-1.5">
              <div className="text-[8px] text-slate-400">O₃</div>
              <div className="font-bold text-sky-300">{aq.o3 ?? '—'}</div>
            </div>
            <div className="rounded bg-white/[0.04] p-1.5">
              <div className="text-[8px] text-slate-400">NO₂</div>
              <div className="font-bold text-rose-300">{aq.no2 ?? '—'}</div>
            </div>
            <div className="rounded bg-white/[0.04] p-1.5">
              <div className="text-[8px] text-slate-400">SO₂</div>
              <div className="font-bold text-violet-300">{aq.so2 ?? '—'}</div>
            </div>
            <div className="rounded bg-white/[0.04] p-1.5">
              <div className="text-[8px] text-slate-400">CO</div>
              <div className="font-bold text-slate-200">{aq.co ?? '—'}</div>
            </div>
          </div>
        ) : (
          <div className="text-[10px] text-slate-400">
            CAMS hava kalitesi verisi bu nokta için şu an alınamadı.
          </div>
        )}
      </div>
    </div>
  );
}
