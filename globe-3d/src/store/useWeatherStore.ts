import { create } from 'zustand';
import type { LayerSourceMode } from '@/services/types';

export type WeatherLayerKey =
  | 'rainRadar'
  | 'clouds'
  | 'windParticles'
  | 'temperature';

export type CloudSatelliteSource = 'gibs' | 'noaa' | 'owm';
export type TemperatureMetricMode = 'temp' | 'pressure';

export interface RainViewerFrame {
  time: number; // Unix seconds
  path: string;
}

export interface WeatherStoreState {
  layers: Record<WeatherLayerKey, boolean>;
  radarFrameIndex: number;
  isRadarPlaying: boolean;
  opacity: number; // 0.2 .. 0.9
  cloudSource: CloudSatelliteSource;
  tempMetric: TemperatureMetricMode;
  radarHost: string;
  radarFrames: RainViewerFrame[];
  owmAvailable: boolean;
  sourceStatus: Record<WeatherLayerKey, LayerSourceMode>;
  toggleWeatherLayer: (key: WeatherLayerKey) => void;
  setWeatherLayer: (key: WeatherLayerKey, enabled: boolean) => void;
  setRadarFrameIndex: (index: number) => void;
  stepRadarFrame: () => void;
  toggleRadarPlaying: () => void;
  setRadarPlaying: (playing: boolean) => void;
  setOpacity: (opacity: number) => void;
  setCloudSource: (source: CloudSatelliteSource) => void;
  setTempMetric: (metric: TemperatureMetricMode) => void;
  setRadarMeta: (host: string, frames: RainViewerFrame[], source: LayerSourceMode) => void;
  setOwmAvailable: (available: boolean) => void;
  setWeatherSourceStatus: (key: WeatherLayerKey, mode: LayerSourceMode) => void;
}

export const useWeatherStore = create<WeatherStoreState>((set) => ({
  layers: {
    rainRadar: false,
    clouds: false,
    windParticles: false,
    temperature: false,
  },
  radarFrameIndex: 0,
  isRadarPlaying: true,
  opacity: 0.65,
  cloudSource: 'noaa',
  tempMetric: 'temp',
  radarHost: 'https://tilecache.rainviewer.com',
  radarFrames: [],
  owmAvailable: Boolean(process.env.NEXT_PUBLIC_OWM_API_KEY),
  sourceStatus: {
    rainRadar: 'cache',
    clouds: 'cache',
    windParticles: 'fallback',
    temperature: 'fallback',
  },

  toggleWeatherLayer: (key) =>
    set((state) => ({
      layers: { ...state.layers, [key]: !state.layers[key] },
    })),

  setWeatherLayer: (key, enabled) =>
    set((state) => ({
      layers: { ...state.layers, [key]: enabled },
    })),

  setRadarFrameIndex: (index) =>
    set((state) => {
      const len = state.radarFrames.length;
      if (len === 0) return { radarFrameIndex: 0 };
      const clamped = ((Math.round(index) % len) + len) % len;
      return { radarFrameIndex: clamped };
    }),

  stepRadarFrame: () =>
    set((state) => {
      const len = state.radarFrames.length;
      if (len <= 1) return state;
      return { radarFrameIndex: (state.radarFrameIndex + 1) % len };
    }),

  toggleRadarPlaying: () =>
    set((state) => ({ isRadarPlaying: !state.isRadarPlaying })),

  setRadarPlaying: (playing) => set({ isRadarPlaying: playing }),

  setOpacity: (opacity) =>
    set({ opacity: Math.max(0.2, Math.min(0.9, Number(opacity.toFixed(2)))) }),

  setCloudSource: (cloudSource) => set({ cloudSource }),

  setTempMetric: (tempMetric) => set({ tempMetric }),

  setRadarMeta: (radarHost, radarFrames, source) =>
    set((state) => ({
      radarHost,
      radarFrames,
      radarFrameIndex:
        radarFrames.length > 0
          ? Math.min(
              state.radarFrameIndex === 0 ? radarFrames.length - 1 : state.radarFrameIndex,
              radarFrames.length - 1
            )
          : 0,
      sourceStatus: { ...state.sourceStatus, rainRadar: source },
    })),

  setOwmAvailable: (owmAvailable) => set({ owmAvailable }),

  setWeatherSourceStatus: (key, mode) =>
    set((state) => ({
      sourceStatus: { ...state.sourceStatus, [key]: mode },
    })),
}));
