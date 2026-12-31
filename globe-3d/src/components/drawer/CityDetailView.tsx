'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  ChevronDown,
  CloudSun,
  ExternalLink,
  Loader2,
  MapPin,
  Newspaper,
  Plane,
  Radio,
  Search,
  Video,
  Wind,
} from 'lucide-react';
import { formatCityPopulation, normalizeCityQuery } from '@/lib/cityCatalog';
import type {
  CityDetailPayload,
  CityInfo,
  CountryMacroStat,
  LiveWebcamItem,
} from '@/services/types';
import { useGlobeStore } from '@/store/useGlobeStore';

const FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const FMT1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

function Unavailable({ label = 'UNAVAILABLE' }: { label?: string }) {
  return (
    <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-500">
      {label}
    </span>
  );
}

function Gate({
  loading,
  failed,
  children,
}: {
  loading: boolean;
  failed: boolean;
  children: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-4 text-[11px] text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
        Canlı veriler yükleniyor…
      </div>
    );
  }
  if (failed) {
    return (
      <div className="py-2 text-center text-[10px] text-rose-300">
        Detay servisine ulaşılamadı.
      </div>
    );
  }
  return <>{children}</>;
}

function Section({
  icon: Icon,
  title,
  children,
  onOpen,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => {
            if (!v) onOpen?.();
            return !v;
          });
        }}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
        aria-expanded={open}
      >
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <Icon className="h-3.5 w-3.5 text-cyan-300" />
          {title}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="border-t border-white/[0.06] p-3">{children}</div>}
    </div>
  );
}

export function CityDetailView({
  city,
  countries,
}: {
  city: CityInfo;
  countries: CountryMacroStat[];
}) {
  const [detail, setDetail] = useState<CityDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [wantDetail, setWantDetail] = useState(false);

  const requestDetail = useCallback(() => setWantDetail(true), []);

  // Live detail fetch is lazy: fires only when the user opens a section.
  useEffect(() => {
    if (!wantDetail) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    void fetch(`/api/cities/detail?id=${encodeURIComponent(city.id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as CityDetailPayload;
      })
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wantDetail, city.id]);

  const weather = detail?.weather ?? null;
  const aq = weather?.airQuality ?? null;
  const wiki = detail?.wikipedia ?? null;
  const nearby = detail?.nearby ?? null;

  return (
    <div className="space-y-3">
      {/* Always visible: population only */}
      <div className="rounded-lg bg-white/[0.04] px-3 py-2 text-xs tabular-nums">
        <div className="text-[10px] text-slate-400">Nüfus</div>
        <div className="font-mono font-bold text-white">
          {city.population > 0 ? `${FMT.format(city.population)}` : <Unavailable />}
        </div>
      </div>

      {city.isCapital && (
        <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-[10px] font-bold text-amber-200">
          ★ {city.countryName} Başkenti
        </div>
      )}

      {/* All live sections stay collapsed until the user opens them */}
      <Section icon={MapPin} title="Konum & Zaman" onOpen={requestDetail}>
        <Gate loading={loading} failed={failed}>
          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="rounded-lg bg-white/[0.04] px-3 py-2">
              <div className="text-[10px] text-slate-400">Koordinat</div>
              <div className="font-mono font-bold text-white">
                {city.lat.toFixed(2)}, {city.lng.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg bg-white/[0.04] px-3 py-2">
              <div className="text-[10px] text-slate-400">Rakım</div>
              <div className="font-mono font-bold text-white">
                {detail?.elevationM != null ? `${FMT.format(detail.elevationM)} m` : <Unavailable />}
              </div>
            </div>
            <div className="rounded-lg bg-white/[0.04] px-3 py-2">
              <div className="text-[10px] text-slate-400">Yerel Saat</div>
              <div className="font-mono font-bold text-emerald-300">
                {detail?.localTime ?? <Unavailable />}
              </div>
            </div>
            <div className="rounded-lg bg-white/[0.04] px-3 py-2">
              <div className="text-[10px] text-slate-400">Saat Dilimi</div>
              <div className="font-mono font-bold text-white">{city.timezone}</div>
            </div>
          </div>
        </Gate>
      </Section>

      <Section icon={Newspaper} title={wiki ? `Hakkında (${wiki.title})` : 'Hakkında'} onOpen={requestDetail}>
        <Gate loading={loading} failed={failed}>
          {wiki ? (
            <>
              <p className="text-[11px] leading-snug text-slate-300">{wiki.extract}</p>
              <div className="mt-1 text-[9px] text-slate-500">Kaynak: Wikipedia</div>
            </>
          ) : (
            <Unavailable label="ÖZET YOK" />
          )}
        </Gate>
      </Section>

      <Section icon={CloudSun} title="Anlık Hava Durumu" onOpen={requestDetail}>
        <Gate loading={loading} failed={failed}>
          {weather ? (
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-white">
                  {FMT1.format(weather.temperatureC)}°C
                </span>
                <span className="text-[11px] text-slate-300">{weather.conditionTr}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                <span className="text-slate-400">Hissedilen</span>
                <span className="text-right font-mono text-white">{FMT1.format(weather.apparentTemperatureC)}°C</span>
                <span className="text-slate-400">Nem</span>
                <span className="text-right font-mono text-white">%{weather.humidityPct}</span>
                <span className="text-slate-400">Rüzgar</span>
                <span className="text-right font-mono text-white">{FMT1.format(weather.windSpeedKmh)} km/sa</span>
                <span className="text-slate-400">Basınç</span>
                <span className="text-right font-mono text-white">{weather.pressureMslHpa} hPa</span>
                <span className="text-slate-400">Bulut</span>
                <span className="text-right font-mono text-white">%{weather.cloudCoverPct}</span>
              </div>
              {weather.hourly.length > 0 && (
                <div className="mt-1 flex gap-1 overflow-x-auto pb-1">
                  {weather.hourly.slice(0, 12).map((h) => (
                    <div
                      key={h.hour}
                      className="shrink-0 rounded-md bg-white/[0.05] px-1.5 py-1 text-center font-mono text-[9px]"
                    >
                      <div className="text-slate-400">{h.hour}</div>
                      <div className="font-bold text-white">{h.tempC}°</div>
                      <div className="text-sky-300">%{h.precipProbPct}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-[9px] text-slate-500">{weather.sourceName} • {weather.timezone}</div>
            </div>
          ) : (
            <Unavailable />
          )}
        </Gate>
      </Section>

      <Section icon={Wind} title="Hava Kalitesi (AQI)" onOpen={requestDetail}>
        <Gate loading={loading} failed={failed}>
          {aq ? (
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-lg bg-white/[0.04] py-1.5">
                <div className="font-mono font-bold text-white">{aq.aqi ?? '—'}</div>
                <div className="text-[9px] text-slate-400">AQI</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] py-1.5">
                <div className="font-mono font-bold text-white">{aq.pm25 ?? '—'}</div>
                <div className="text-[9px] text-slate-400">PM2.5</div>
              </div>
              <div className="rounded-lg bg-white/[0.04] py-1.5">
                <div className="font-mono font-bold text-white">{aq.pm10 ?? '—'}</div>
                <div className="text-[9px] text-slate-400">PM10</div>
              </div>
            </div>
          ) : (
            <Unavailable />
          )}
        </Gate>
      </Section>

      <Section icon={Radio} title="Yakındaki Canlı Akışlar" onOpen={requestDetail}>
        <Gate loading={loading} failed={failed}>
          {nearby ? (
            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Plane className="h-3 w-3 text-sky-300" /> Uçuş (150 km)
                </span>
                <span className="font-mono font-bold text-white">
                  {nearby.flightCount > 0 ? nearby.flightCount : <Unavailable />}
                </span>
              </div>
              {nearby.flights.slice(0, 3).map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1 font-mono text-[10px]"
                >
                  <span className="text-sky-200">✈ {f.callsign}</span>
                  <span className="text-slate-400">
                    {FMT.format(Math.round((f.altitudeM * 3.28084) / 100) * 100)} ft • {Math.round(f.distanceKm)} km
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Activity className="h-3 w-3 text-orange-300" /> Deprem (300 km / 7g)
                </span>
                <span className="font-mono font-bold text-white">
                  {nearby.earthquakes.length > 0 ? nearby.earthquakes.length : <Unavailable />}
                </span>
              </div>
              {nearby.earthquakes.slice(0, 3).map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1 font-mono text-[10px]"
                >
                  <span className="text-orange-200">M {e.mag.toFixed(1)} — {e.place}</span>
                  <span className="text-slate-400">{new Date(e.time).toLocaleDateString('tr-TR')}</span>
                </div>
              ))}
            </div>
          ) : (
            <Unavailable />
          )}
        </Gate>
      </Section>

      {nearby && nearby.cameras.length > 0 && (
        <Section icon={Video} title="Şehir Kameraları" onOpen={requestDetail}>
          <Gate loading={loading} failed={failed}>
            <div className="space-y-1">
              {nearby.cameras.map((cam) => (
                <CityCameraRow key={cam.id} cam={cam} />
              ))}
            </div>
          </Gate>
        </Section>
      )}

      {nearby && nearby.news.length > 0 && (
        <Section icon={Newspaper} title="Güncel Haberler" onOpen={requestDetail}>
          <Gate loading={loading} failed={failed}>
            <div className="space-y-1.5">
              {nearby.news.map((n) => (
                <a
                  key={n.id}
                  href={n.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[10px] leading-snug text-slate-300 hover:bg-white/[0.07] hover:text-white"
                >
                  <span className="line-clamp-2">{n.title}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-[9px] text-slate-500">
                    {n.source ?? n.countryName}
                    <ExternalLink className="h-2.5 w-2.5" />
                  </span>
                </a>
              ))}
            </div>
          </Gate>
        </Section>
      )}

      {/* Back to country */}
      <BackToCountryButton city={city} countries={countries} />
    </div>
  );
}

function CityCameraRow({ cam }: { cam: LiveWebcamItem }) {
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  return (
    <button
      type="button"
      onClick={() => openWebcam(cam)}
      className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-left text-[10px] text-slate-200 hover:border-rose-400/40 hover:bg-rose-500/10"
    >
      <span className="truncate font-semibold">📹 {cam.title}</span>
      <span className="shrink-0 font-mono text-[9px] text-rose-300">{cam.streamType.toUpperCase()}</span>
    </button>
  );
}

function BackToCountryButton({
  city,
  countries,
}: {
  city: CityInfo;
  countries: CountryMacroStat[];
}) {
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);
  const country = useMemo(
    () => countries.find((c) => c.iso3 === city.countryIso3) ?? null,
    [countries, city.countryIso3]
  );

  return (
    <button
      type="button"
      disabled={!country}
      onClick={() => {
        if (!country) return;
        selectEntity({ type: 'country', data: country });
        flyTo({ lat: country.lat, lng: country.lng, altitude: 1.1 });
      }}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-[11px] font-bold text-cyan-100 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Building2 className="h-3.5 w-3.5" />
      Ülkeye Dön: {city.countryName}
    </button>
  );
}

const COUNTRY_CITY_LIST_LIMIT = 14;

export function CountryCitiesCard({
  countryIso3,
  cities,
}: {
  countryIso3: string;
  cities: CityInfo[];
}) {
  const [query, setQuery] = useState('');
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const all = useMemo(
    () =>
      cities
        .filter((c) => c.countryIso3 === countryIso3)
        .sort((a, b) => a.rank - b.rank),
    [cities, countryIso3]
  );

  const q = normalizeCityQuery(query.trim());
  const list = useMemo(() => {
    if (!q) return all.slice(0, COUNTRY_CITY_LIST_LIMIT);
    return all
      .filter(
        (c) =>
          normalizeCityQuery(c.name).includes(q) ||
          normalizeCityQuery(c.asciiName).includes(q) ||
          (c.admin1 ? normalizeCityQuery(c.admin1).includes(q) : false)
      )
      .slice(0, COUNTRY_CITY_LIST_LIMIT);
  }, [all, q]);

  if (all.length === 0) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        <MapPin className="h-3.5 w-3.5 text-cyan-300" />
        Bu Ülkenin Şehirleri ({all.length})
      </div>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Şehir veya il ara…"
          className="w-full rounded-lg border border-white/10 bg-black/30 py-1.5 pl-7 pr-2 text-[11px] text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
        />
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto">
        {list.length === 0 ? (
          <div className="py-3 text-center text-[10px] text-slate-500">
            Eşleşen şehir bulunamadı.
          </div>
        ) : (
          list.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                selectEntity({ type: 'city', data: c });
                flyTo({ lat: c.lat, lng: c.lng, altitude: 0.4 });
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-cyan-500/15"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold text-white">
                  {c.name}
                  {c.isCapital ? <span className="ml-1 text-[9px] text-amber-300">★</span> : null}
                </span>
                <span className="block truncate text-[9px] text-slate-500">
                  {c.admin1 ?? c.countryName}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[9px] text-slate-400">
                {formatCityPopulation(c.population)}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
