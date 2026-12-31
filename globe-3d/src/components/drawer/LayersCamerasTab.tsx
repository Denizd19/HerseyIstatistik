'use client';

import React from 'react';
import { Video } from 'lucide-react';
import type { LayerId, LiveWebcamItem } from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore } from '@/store/useGlobeStore';
import { useWeatherStore, type WeatherLayerKey } from '@/store/useWeatherStore';

interface LayersCamerasTabProps {
  cameras: LiveWebcamItem[];
}

const QUICK_GLOBE_LAYERS: Array<{ id: LayerId; label: string; src: string }> = [
  { id: 'flights', label: 'Canlı Uçuşlar', src: 'OpenSky / adsb.lol' },
  { id: 'earthquakes', label: 'Depremler', src: 'USGS GeoJSON' },
  { id: 'eonet', label: 'Doğal Olaylar', src: 'NASA EONET' },
  { id: 'iss', label: 'ISS & Uydular', src: 'WhereTheISS / TLE' },
  { id: 'submarineCables', label: 'Denizaltı Kabloları', src: 'Submarine Cable Map' },
  { id: 'cyberThreats', label: 'Siber / Ağ Anomali', src: 'Cloudflare Radar' },
  { id: 'connectivity', label: '4.5G/5G Kalite', src: 'Cloudflare Radar / 4.5G-5G' },
  { id: 'webcams', label: 'Canlı Kameralar (LOD)', src: 'Windy v3 / HLS' },
];

const QUICK_WEATHER_LAYERS: Array<{ id: WeatherLayerKey; label: string; src: string }> = [
  { id: 'rainRadar', label: 'Yağış Radarı', src: 'RainViewer' },
  { id: 'clouds', label: 'Uydu Bulutları', src: 'NOAA / NASA GIBS' },
  { id: 'windParticles', label: 'Rüzgar Akışı', src: 'Open-Meteo Grid' },
  { id: 'temperature', label: 'Sıcaklık / Basınç', src: 'Open-Meteo / OWM' },
];

export default function LayersCamerasTab({ cameras }: LayersCamerasTabProps) {
  const layers = useGlobeStore((s) => s.layers);
  const toggleLayer = useGlobeStore((s) => s.toggleLayer);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const flyTo = useGlobeStore((s) => s.flyTo);

  const weatherLayers = useWeatherStore((s) => s.layers);
  const toggleWeatherLayer = useWeatherStore((s) => s.toggleWeatherLayer);

  const epidemicEnabled = useEpidemicStore((s) => s.isEnabled);
  const toggleEpidemic = useEpidemicStore((s) => s.toggleLayer);

  return (
    <div className="space-y-3 text-xs">
      <div className="space-y-1">
        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
          Küresel Katmanlar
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

      {/* Direct HLS Live Cameras */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-rose-300">
          <Video className="h-3 w-3" />
          <span>Canlı HLS Kameralar ({cameras.length})</span>
        </div>
        <div className="space-y-1">
          {cameras.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                flyTo({ lat: cam.lat, lng: cam.lng, altitude: 0.6 });
                openWebcam(cam);
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-left hover:border-rose-400/45 hover:bg-rose-500/10"
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-medium text-slate-100">{cam.title}</div>
                <div className="truncate text-[9px] text-slate-400">
                  {cam.city}, {cam.country} • {cam.provider ?? 'HLS'}
                </div>
              </div>
              <span className="shrink-0 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[8px] font-bold text-rose-200">
                İZLE
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
