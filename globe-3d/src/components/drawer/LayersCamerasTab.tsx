'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, RotateCcw, Search, Video } from 'lucide-react';
import type { CameraStreamType, LayerId, LiveWebcamItem } from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore } from '@/store/useGlobeStore';
import { useWeatherStore, type WeatherLayerKey } from '@/store/useWeatherStore';

interface LayersCamerasTabProps {
  cameras: LiveWebcamItem[];
  focusedCountryCode?: string | null;
  focusedCountryName?: string | null;
}

const QUICK_GLOBE_LAYERS: Array<{ id: LayerId; label: string; src: string }> = [
  { id: 'flights', label: 'Canlı Uçuşlar', src: 'OpenSky / adsb.lol' },
  { id: 'earthquakes', label: 'Depremler', src: 'USGS GeoJSON' },
  { id: 'eonet', label: 'Doğal Olaylar', src: 'NASA EONET' },
  { id: 'iss', label: 'ISS & Uydular', src: 'WhereTheISS / TLE' },
  { id: 'submarineCables', label: 'Denizaltı Kabloları', src: 'TeleGeography' },
  { id: 'cyberThreats', label: 'Siber / Ağ Anomali', src: 'Cloudflare Radar' },
  { id: 'connectivity', label: '4.5G/5G Kalite', src: 'Cloudflare Radar / 4.5G-5G' },
  { id: 'webcams', label: 'Canlı Kameralar (LOD)', src: 'Resmî Şehir / Trafik / HLS' },
];

const QUICK_WEATHER_LAYERS: Array<{ id: WeatherLayerKey; label: string; src: string }> = [
  { id: 'rainRadar', label: 'Yağış Radarı', src: 'RainViewer' },
  { id: 'clouds', label: 'Uydu Bulutları', src: 'NOAA / NASA GIBS' },
  { id: 'windParticles', label: 'Rüzgar Akışı', src: 'Open-Meteo Grid' },
  { id: 'temperature', label: 'Sıcaklık / Basınç', src: 'Open-Meteo / OWM' },
];

function streamBadge(type: CameraStreamType): { text: string; cls: string } {
  if (type === 'hls') {
    return { text: 'HLS CANLI', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/35' };
  }
  if (type === 'still') {
    return { text: 'ANLIK KARE', cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35' };
  }
  return { text: '24/7 ŞEHİR', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/35' };
}

export default function LayersCamerasTab({
  cameras,
  focusedCountryCode,
  focusedCountryName,
}: LayersCamerasTabProps) {
  const layers = useGlobeStore((s) => s.layers);
  const toggleLayer = useGlobeStore((s) => s.toggleLayer);
  const resetPreferences = useGlobeStore((s) => s.resetPreferences);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const weatherLayers = useWeatherStore((s) => s.layers);
  const toggleWeatherLayer = useWeatherStore((s) => s.toggleWeatherLayer);

  const epidemicEnabled = useEpidemicStore((s) => s.isEnabled);
  const toggleEpidemic = useEpidemicStore((s) => s.toggleLayer);

  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [camQuery, setCamQuery] = useState('');

  // Country summary with camera counts
  const countries = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();
    for (const c of cameras) {
      const key = c.countryCode || c.countryName;
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { code: c.countryCode, name: c.countryName, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [cameras]);

  // Auto-prioritize clicked country on the map
  useEffect(() => {
    if (!focusedCountryCode && !focusedCountryName) return;
    const match = countries.find(
      (c) =>
        (focusedCountryCode && c.code.toUpperCase() === focusedCountryCode.toUpperCase()) ||
        (focusedCountryName && c.name.toLowerCase() === focusedCountryName.toLowerCase())
    );
    if (match) {
      setSelectedCountry(match.code);
    }
  }, [focusedCountryCode, focusedCountryName, countries]);

  // Filter and group by City
  const groupedByCity = useMemo(() => {
    const q = camQuery.trim().toLowerCase();
    const filtered = cameras.filter((c) => {
      if (selectedCountry !== 'ALL' && c.countryCode !== selectedCountry) return false;
      if (q) {
        const hit =
          c.city.toLowerCase().includes(q) ||
          c.countryName.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.provider.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const cityMap = new Map<string, LiveWebcamItem[]>();
    for (const c of filtered) {
      const label = `${c.city} (${c.countryName})`;
      const list = cityMap.get(label) ?? [];
      list.push(c);
      cityMap.set(label, list);
    }
    return Array.from(cityMap.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [cameras, selectedCountry, camQuery]);

  return (
    <div className="space-y-3 text-xs">
      {/* Real Country -> City Live Cameras Section */}
      <div className="space-y-2 rounded-xl border border-rose-500/25 bg-rose-950/15 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
            <Video className="h-3.5 w-3.5" />
            <span>Ülke & Şehir Canlı Kameraları ({cameras.length})</span>
          </div>
        </div>

        {/* Country / City Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={camQuery}
            onChange={(e) => setCamQuery(e.target.value)}
            placeholder="Ülke, şehir veya meydan ara (Oslo, Londra, Tokyo...)"
            className="w-full rounded-lg border border-white/10 bg-slate-950/80 py-1.5 pl-8 pr-2.5 text-[11px] text-white placeholder:text-slate-500 focus:border-rose-400/60 focus:outline-none"
          />
        </div>

        {/* Country Selector Pills with Counts */}
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSelectedCountry('ALL')}
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
              selectedCountry === 'ALL'
                ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
            }`}
          >
            Tümü ({cameras.length})
          </button>
          {countries.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => setSelectedCountry(c.code)}
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                selectedCountry === c.code
                  ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {c.name} ({c.count})
            </button>
          ))}
        </div>

        {/* City-by-City Grouped Camera List */}
        <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
          {groupedByCity.length === 0 ? (
            <div className="rounded-lg bg-white/[0.03] p-2.5 text-[11px] text-slate-400">
              Eşleşen şehir/ülke kamerası bulunamadı.
            </div>
          ) : (
            groupedByCity.map(([cityHeader, cityCams]) => (
              <div key={cityHeader} className="space-y-1">
                <div className="flex items-center justify-between px-1 text-[10px] font-bold text-slate-300">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-rose-400" />
                    {cityHeader}
                  </span>
                  <span className="font-mono text-[9px] text-slate-500">{cityCams.length}</span>
                </div>
                {cityCams.map((cam) => {
                  const badge = streamBadge(cam.streamType);
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => {
                        flyTo({ lat: cam.lat, lng: cam.lng, altitude: 0.55 });
                        openWebcam(cam);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-left hover:border-rose-400/45 hover:bg-rose-500/10"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-slate-100">
                          {cam.title}
                        </div>
                        <div className="truncate text-[9px] text-slate-400">
                          {cam.provider} • {cam.attribution}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] font-bold ${badge.cls}`}
                      >
                        {badge.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Global Layers */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
            Küresel Katmanlar
          </div>
          <button
            type="button"
            onClick={() => {
              resetPreferences();
              useEpidemicStore.getState().setEnabled(false);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 hover:border-amber-400/45 hover:text-amber-200"
            title="Kaydedilmiş tercihleri temizle ve sade varsayılanlara dön"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Varsayılana Sıfırla
          </button>
        </div>
        {QUICK_GLOBE_LAYERS.map((item) => {
          const on = layers[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'connectivity' && !on && epidemicEnabled) {
                  useEpidemicStore.getState().setEnabled(false);
                }
                toggleLayer(item.id);
              }}
              className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-left hover:border-cyan-400/35"
            >
              <div>
                <div className="text-[11px] font-semibold text-slate-100">{item.label}</div>
                <div className="text-[9px] text-slate-500">{item.src}</div>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-bold ${
                  on ? 'bg-cyan-500/25 text-cyan-200' : 'bg-slate-800 text-slate-500'
                }`}
              >
                {on ? 'AÇIK' : 'KAPALI'}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={toggleEpidemic}
          className="flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-left hover:border-rose-400/35"
        >
          <div>
            <div className="text-[11px] font-semibold text-slate-100">Salgın Haritası</div>
            <div className="text-[9px] text-slate-500">WHO GHO / Disease.sh</div>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-bold ${
              epidemicEnabled ? 'bg-rose-500/25 text-rose-200' : 'bg-slate-800 text-slate-500'
            }`}
          >
            {epidemicEnabled ? 'AÇIK' : 'KAPALI'}
          </span>
        </button>
      </div>

      {/* Weather Layers */}
      <div className="space-y-1">
        <div className="text-[9px] font-bold uppercase tracking-wider text-sky-400/90">
          Canlı Hava Katmanları
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_WEATHER_LAYERS.map((w) => {
            const on = weatherLayers[w.id];
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => toggleWeatherLayer(w.id)}
                className={`rounded-lg border px-2 py-1.5 text-left ${
                  on
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-100'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="truncate text-[10px] font-semibold">{w.label}</div>
                <div className="truncate text-[8px] text-slate-500">{w.src}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
