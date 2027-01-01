import { create } from 'zustand';
import { type RefreshRatePreset } from '@/lib/liveRefresh';
import { readFiniteNumberParam } from '@/lib/urlParams';
import { clearUserPrefs, type PersistedUserPrefs } from '@/lib/userPrefs';
import type {
  AirQualityRenderMode,
  CameraState,
  EarthquakeFeed,
  GlobeLightingMode,
  LayerId,
  LayerSourceMode,
  LiveWebcamItem,
  PopulationMetric,
  PopulationRenderMode,
  ProjectionMode,
  SelectedEntity,
} from '@/services/types';

export type DrawerTabId =
  | 'overview'
  | 'atmosphere'
  | 'radar'
  | 'disasters'
  | 'elections-news'
  | 'layers';

const VALID_DRAWER_TABS = new Set<string>([
  'overview',
  'atmosphere',
  'radar',
  'disasters',
  'elections-news',
  'layers',
]);

export type TrackedSourceKey =
  | 'earthquakes'
  | 'eonet'
  | 'forestWatch'
  | 'airQuality'
  | 'electricity'
  | 'aurora'
  | 'population'
  | 'flights'
  | 'maritime'
  | 'iss'
  | 'submarineCables'
  | 'cyberThreats'
  | 'connectivity'
  | 'news';

export interface GlobeStoreState {
  layers: Record<LayerId, boolean>;
  projectionMode: ProjectionMode;
  populationMetric: PopulationMetric;
  populationMode: PopulationRenderMode;
  airQualityMode: AirQualityRenderMode;
  earthquakeFeed: EarthquakeFeed;
  minMagnitude: number;
  lightingMode: GlobeLightingMode;
  showClouds: boolean;
  showGraticules: boolean;
  enableTiledMap: boolean;
  autoRotate: boolean;
  isLiveUpdates: boolean;
  leftPanelOpen: boolean;
  prefsHydrated: boolean;
  layerDensity: number;
  selectedYear: number;
  isPlayingTimeline: boolean;
  camera: CameraState;
  flyTarget: CameraState | null;
  selectedEntity: SelectedEntity | null;
  compareCountryIso3: string | null;
  activeDrawerTab: DrawerTabId;
  activeWebcam: LiveWebcamItem | null;
  sourceStatus: Record<TrackedSourceKey, LayerSourceMode>;
  livePaused: boolean;
  refreshRate: RefreshRatePreset;
  manualRefreshTick: number;
  lastSyncAt: number;
  toggleLayer: (id: LayerId) => void;
  setLayerEnabled: (id: LayerId, enabled: boolean) => void;
  setCompareCountryIso3: (iso3: string | null) => void;
  setActiveDrawerTab: (tab: DrawerTabId) => void;
  setProjectionMode: (mode: ProjectionMode) => void;
  toggleProjectionMode: () => void;
  setPopulationMetric: (metric: PopulationMetric) => void;
  setPopulationMode: (mode: PopulationRenderMode) => void;
  setAirQualityMode: (mode: AirQualityRenderMode) => void;
  setEarthquakeFeed: (feed: EarthquakeFeed) => void;
  setMinMagnitude: (mag: number) => void;
  setLightingMode: (mode: GlobeLightingMode) => void;
  toggleClouds: () => void;
  toggleGraticules: () => void;
  toggleAutoRotate: () => void;
  stopAutoRotateOnInteract: () => void;
  toggleLiveUpdates: () => void;
  setLeftPanelOpen: (open: boolean) => void;
  setPrefsHydrated: (hydrated: boolean) => void;
  hydrateFromUserPrefs: (prefs: PersistedUserPrefs | null) => void;
  resetPreferences: () => void;
  setLayerDensity: (density: number) => void;
  setSelectedYear: (year: number) => void;
  togglePlayTimeline: () => void;
  setCamera: (cam: CameraState) => void;
  flyTo: (cam: CameraState) => void;
  clearFlyTarget: () => void;
  resetCamera: () => void;
  selectEntity: (entity: SelectedEntity | null) => void;
  closeEntityPanel: () => void;
  openWebcam: (cam: LiveWebcamItem) => void;
  closeWebcam: () => void;
  setLivePaused: (paused: boolean) => void;
  toggleLivePaused: () => void;
  setRefreshRate: (rate: RefreshRatePreset) => void;
  triggerManualRefresh: () => void;
  markLiveSync: () => void;
  setSourceStatus: (key: TrackedSourceKey, mode: LayerSourceMode) => void;
  hydrateFromUrlParams: (params: URLSearchParams) => void;
}

export const ALL_LAYER_IDS: LayerId[] = [
  'earthquakes',
  'eonet',
  'forestWatch',
  'airQuality',
  'electricity',
  'aurora',
  'population',
  'demography',
  'flights',
  'maritime',
  'iss',
  'submarineCables',
  'cyberThreats',
  'connectivity',
  'news',
  'webcams',
];

export const DEFAULT_CAMERA: CameraState = { lat: 36, lng: 32, altitude: 2.15 };

/**
 * Minimal first-visit defaults: only core country borders/choropleth enabled.
 * All optional telemetry layers start OFF (lazy-fetched only when enabled).
 */
export const DEFAULT_LAYERS: Record<LayerId, boolean> = {
  earthquakes: false,
  eonet: false,
  forestWatch: false,
  airQuality: false,
  electricity: false,
  aurora: false,
  population: true,
  demography: false,
  flights: false,
  maritime: false,
  iss: false,
  submarineCables: false,
  cyberThreats: false,
  connectivity: false,
  news: false,
  webcams: false,
};

export const useGlobeStore = create<GlobeStoreState>((set) => ({
  layers: { ...DEFAULT_LAYERS },
  projectionMode: '3d',
  populationMetric: 'population',
  populationMode: 'polygons',
  airQualityMode: 'hexbin',
  earthquakeFeed: 'all_day',
  minMagnitude: 2.5,
  lightingMode: 'solar',
  showClouds: true,
  showGraticules: true,
  enableTiledMap: true,
  autoRotate: true,
  isLiveUpdates: true,
  leftPanelOpen: false,
  prefsHydrated: false,
  layerDensity: 0.8,
  selectedYear: 2026,
  isPlayingTimeline: false,
  camera: DEFAULT_CAMERA,
  flyTarget: null,
  selectedEntity: null,
  compareCountryIso3: null,
  activeDrawerTab: 'overview',
  activeWebcam: null,
  livePaused: false,
  refreshRate: 'normal',
  manualRefreshTick: 0,
  lastSyncAt: Date.now(),
  sourceStatus: {
    earthquakes: 'cache',
    eonet: 'cache',
    forestWatch: 'fallback',
    airQuality: 'cache',
    electricity: 'fallback',
    aurora: 'cache',
    population: 'cache',
    flights: 'fallback',
    maritime: 'fallback',
    iss: 'cache',
    submarineCables: 'fallback',
    cyberThreats: 'fallback',
    connectivity: 'fallback',
    news: 'fallback',
  },

  toggleLayer: (id) =>
    set((state) => ({
      layers: { ...state.layers, [id]: !state.layers[id] },
    })),

  setLayerEnabled: (id, enabled) =>
    set((state) =>
      state.layers[id] === enabled
        ? state
        : { layers: { ...state.layers, [id]: enabled } }
    ),

  setCompareCountryIso3: (iso3) =>
    set({ compareCountryIso3: iso3 ? iso3.toUpperCase() : null }),

  setProjectionMode: (mode) => set({ projectionMode: mode }),
  toggleProjectionMode: () =>
    set((state) => ({
      projectionMode: state.projectionMode === '3d' ? '2d' : '3d',
      autoRotate: state.projectionMode === '3d' ? false : state.autoRotate,
    })),

  setPopulationMetric: (metric) => set({ populationMetric: metric }),
  setPopulationMode: (mode) => set({ populationMode: mode }),
  setAirQualityMode: (mode) => set({ airQualityMode: mode }),
  setEarthquakeFeed: (feed) => set({ earthquakeFeed: feed }),
  setMinMagnitude: (mag) => set({ minMagnitude: mag }),
  setLightingMode: (mode) => set({ lightingMode: mode }),
  toggleClouds: () => set((state) => ({ showClouds: !state.showClouds })),
  toggleGraticules: () => set((state) => ({ showGraticules: !state.showGraticules })),
  toggleAutoRotate: () => set((state) => ({ autoRotate: !state.autoRotate })),
  stopAutoRotateOnInteract: () =>
    set((state) => (state.autoRotate ? { autoRotate: false } : state)),
  toggleLiveUpdates: () =>
    set((state) => ({
      isLiveUpdates: !state.isLiveUpdates,
      livePaused: state.isLiveUpdates,
    })),
  setLeftPanelOpen: (leftPanelOpen) => set({ leftPanelOpen }),
  setPrefsHydrated: (prefsHydrated) => set({ prefsHydrated }),
  hydrateFromUserPrefs: (prefs) =>
    set((state) => {
      if (!prefs) return state;
      const mergedLayers: Record<LayerId, boolean> = { ...DEFAULT_LAYERS };
      for (const id of ALL_LAYER_IDS) {
        if (typeof prefs.layers[id] === 'boolean') {
          mergedLayers[id] = prefs.layers[id]!;
        }
      }
      return {
        layers: mergedLayers,
        projectionMode: prefs.projectionMode,
        isLiveUpdates: prefs.isLiveUpdates,
        livePaused: !prefs.isLiveUpdates,
        refreshRate: prefs.refreshRate ?? 'normal',
        leftPanelOpen: prefs.leftPanelOpen,
        layerDensity: prefs.layerDensity,
        camera: prefs.camera ?? state.camera,
      };
    }),
  resetPreferences: () => {
    clearUserPrefs();
    set({
      layers: { ...DEFAULT_LAYERS },
      projectionMode: '3d',
      isLiveUpdates: true,
      livePaused: false,
      refreshRate: 'normal',
      leftPanelOpen: false,
      layerDensity: 0.8,
      camera: DEFAULT_CAMERA,
      flyTarget: DEFAULT_CAMERA,
      selectedEntity: null,
      compareCountryIso3: null,
      activeWebcam: null,
      activeDrawerTab: 'overview',
      autoRotate: true,
    });
  },
  setLayerDensity: (density) => set({ layerDensity: density }),
  setSelectedYear: (year) =>
    set({ selectedYear: Math.max(1990, Math.min(2026, Math.round(year))) }),
  togglePlayTimeline: () =>
    set((state) => ({ isPlayingTimeline: !state.isPlayingTimeline })),
  setCamera: (cam) => set({ camera: cam }),
  flyTo: (cam) => set({ flyTarget: cam, autoRotate: false }),
  clearFlyTarget: () => set({ flyTarget: null }),
  resetCamera: () => set({ flyTarget: DEFAULT_CAMERA }),
  selectEntity: (entity) =>
    set((state) => ({
      selectedEntity: entity,
      autoRotate: entity ? false : state.autoRotate,
    })),
  closeEntityPanel: () =>
    set({ selectedEntity: null, compareCountryIso3: null }),
  setActiveDrawerTab: (tab) => set({ activeDrawerTab: tab }),
  openWebcam: (cam) =>
    set({
      activeWebcam: cam,
      selectedEntity: { type: 'webcam', data: cam },
      autoRotate: false,
    }),
  closeWebcam: () =>
    set((state) => ({
      activeWebcam: null,
      selectedEntity:
        state.selectedEntity?.type === 'webcam' ? null : state.selectedEntity,
    })),
  setLivePaused: (paused) =>
    set({ livePaused: paused, isLiveUpdates: !paused }),
  toggleLivePaused: () =>
    set((state) => ({
      livePaused: !state.livePaused,
      isLiveUpdates: state.livePaused,
    })),
  setRefreshRate: (refreshRate) => set({ refreshRate }),
  triggerManualRefresh: () =>
    set((state) => ({ manualRefreshTick: state.manualRefreshTick + 1 })),
  markLiveSync: () => set({ lastSyncAt: Date.now() }),

  setSourceStatus: (key, mode) =>
    set((state) => ({
      sourceStatus: { ...state.sourceStatus, [key]: mode },
    })),

  hydrateFromUrlParams: (params) =>
    set((state) => {
      const lat = readFiniteNumberParam(params, 'lat');
      const lng = readFiniteNumberParam(params, 'lng');
      const altitude = readFiniteNumberParam(params, 'altitude');
      const year = readFiniteNumberParam(params, 'year');
      const mode = params.get('mode');
      const rawTab = params.get('tab');
      const rawCompare = params.get('compare')?.trim().toUpperCase() || null;
      const compareIso3 =
        rawCompare && /^[A-Z]{3}$/.test(rawCompare) ? rawCompare : null;
      const rawLayers = params.get('layers');

      const nextCamera: CameraState = {
        lat: lat != null ? Math.max(-85, Math.min(85, lat)) : state.camera.lat,
        lng: lng != null ? Math.max(-180, Math.min(180, lng)) : state.camera.lng,
        altitude: altitude != null ? Math.max(0.25, Math.min(4.5, altitude)) : state.camera.altitude,
      };

      const nextLayers = { ...state.layers };
      if (rawLayers !== null) {
        const activeSet = new Set(rawLayers.split(',').filter(Boolean));
        ALL_LAYER_IDS.forEach((id) => {
          nextLayers[id] = activeSet.has(id);
        });
      }

      const hasCamParams =
        params.has('lat') || params.has('lng') || params.has('altitude');

      return {
        camera: nextCamera,
        flyTarget: hasCamParams ? nextCamera : state.flyTarget,
        projectionMode: mode === '2d' ? '2d' : mode === '3d' ? '3d' : state.projectionMode,
        activeDrawerTab:
          rawTab && VALID_DRAWER_TABS.has(rawTab)
            ? (rawTab as DrawerTabId)
            : state.activeDrawerTab,
        compareCountryIso3: compareIso3,
        selectedYear: year != null && year >= 1990 && year <= 2026 ? Math.round(year) : state.selectedYear,
        layers: nextLayers,
      };
    }),
}));
