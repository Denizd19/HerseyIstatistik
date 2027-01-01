'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import BottomControlBar from './BottomControlBar';
import CommandPaletteModal from './CommandPaletteModal';
import DataAttributionModal from './DataAttributionModal';
import EpidemicLegend from './EpidemicLegend';
import GlobalBriefingModal from './GlobalBriefingModal';
import GlobeErrorBoundary from './GlobeErrorBoundary';
import LandingModePicker, { PROJECTION_PREF_KEY } from './LandingModePicker';
import LeftLayerPanel from './LeftLayerPanel';
import MercatorMap2D from './MercatorMap2D';
import OperationsHubPanel from './OperationsHubPanel';
import PriorityAlertFeed from './PriorityAlertFeed';
import RadarTimelineBar from './RadarTimelineBar';
import RightDetailDrawer from './RightDetailDrawer';
import TopHudBar, { type TopWorkspaceTab } from './TopHudBar';
import WeatherLegend from './WeatherLegend';
import WebcamPreviewModal from './WebcamPreviewModal';
import FlightRadarView from './radar/FlightRadarView';
import type { AdsbProviderId } from '@/lib/adsbProviders';
import {
  extrapolateFlightTrack,
  extrapolateSatellite,
  extrapolateVessel,
} from '@/lib/deadReckoning';
import { findCityById, loadCityCatalog } from '@/lib/cityCatalog';
import { parseSceneDeepLink, serializeSceneDeepLink } from '@/lib/deepLink';
import { loadUserPrefs, saveUserPrefs } from '@/lib/userPrefs';
import {
  getLayerPollingMs,
  isLiveUpdateAllowed,
  nextPollingBackoffMs,
} from '@/lib/liveRefresh';
import { fetchAirQualityData } from '@/services/airQualityService';
import { fetchAuroraForecast } from '@/services/auroraService';
import { fetchConnectivityData } from '@/services/connectivityService';
import { fetchCyberThreats } from '@/services/cyberService';
import type { DemographyAnchor } from '@/services/demographyCounterService';
import { fetchEarthquakes } from '@/services/earthquakeService';
import { fetchElectricityZones } from '@/services/electricityService';
import { fetchEpidemicData } from '@/services/epidemicService';
import { fetchEonetEvents } from '@/services/eonetService';
import {
  fetchFlightsRest,
  subscribeToFlights,
  type StreamConnectionStatus,
  type StreamTransport,
} from '@/services/flightService';
import { fetchForestHotspots } from '@/services/forestWatchService';
import { fetchMaritimeData } from '@/services/maritimeService';
import { fetchGeopoliticalNews } from '@/services/newsService';
import { fetchPopulationData } from '@/services/populationService';
import { fetchSatellites } from '@/services/satelliteService';
import { fetchSubmarineCables } from '@/services/submarineCableService';
import { fetchCameras, PUBLIC_WEBCAMS } from '@/services/webcamService';
import { fetchOwmStatus } from '@/services/weather/owmService';
import {
  fetchRainViewerMetadata,
  radarStatusToLayerSource,
} from '@/services/weather/rainViewerService';
import { useWeatherStore } from '@/store/useWeatherStore';
import type {
  AirQualityPoint,
  AuroraForecast,
  CityInfo,
  ConnectivityPayload,
  CountryMacroStat,
  CyberThreatArc,
  EarthquakeEvent,
  ElectricityZoneStat,
  EonetEvent,
  EpidemicDiseasePayload,
  FlightTrack,
  ForestHotspot,
  GeopoliticalNewsItem,
  LiveWebcamItem,
  MaritimePort,
  MaritimeVessel,
  SatelliteOrbitItem,
  SubmarineCable,
} from '@/services/types';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore } from '@/store/useGlobeStore';

const GlobeCanvas = dynamic(() => import('./GlobeCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#030712] text-slate-300">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-700 border-t-cyan-400" />
      <p className="mt-3 text-sm">Sinematik 3D Dünya Küresi yükleniyor...</p>
    </div>
  ),
});

const DEFAULT_WORLD_ANCHOR: DemographyAnchor = {
  population: 8_231_642_810,
  popYear: 2025,
  birthRate: 16.5,
  deathRate: 7.7,
};

export default function GlobeDashboard() {
  const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
  const [earthquakeBbox, setEarthquakeBbox] = useState<number[] | null>(null);
  const [hubOpen, setHubOpen] = useState(false);
  const [eonetEvents, setEonetEvents] = useState<EonetEvent[]>([]);
  const [forestHotspots, setForestHotspots] = useState<ForestHotspot[]>([]);
  const [airQuality, setAirQuality] = useState<AirQualityPoint[]>([]);
  const [electricityZones, setElectricityZones] = useState<ElectricityZoneStat[]>([]);
  const [aurora, setAurora] = useState<AuroraForecast | null>(null);
  const [countries, setCountries] = useState<CountryMacroStat[]>([]);
  const [worldAnchor, setWorldAnchor] = useState<DemographyAnchor>(DEFAULT_WORLD_ANCHOR);
  const [flights, setFlights] = useState<FlightTrack[]>([]);
  const [flightsAt, setFlightsAt] = useState(0);
  const [vessels, setVessels] = useState<MaritimeVessel[]>([]);
  const [vesselsAt, setVesselsAt] = useState(0);
  const [ports, setPorts] = useState<MaritimePort[]>([]);
  const [satellites, setSatellites] = useState<SatelliteOrbitItem[]>([]);
  const [satellitesAt, setSatellitesAt] = useState(0);
  const [liveTick, setLiveTick] = useState(0);
  const [visibleTick, setVisibleTick] = useState(0);
  const [cables, setCables] = useState<SubmarineCable[]>([]);
  const [cyberThreats, setCyberThreats] = useState<CyberThreatArc[]>([]);
  const [news, setNews] = useState<GeopoliticalNewsItem[]>([]);
  const [epidemicData, setEpidemicData] = useState<EpidemicDiseasePayload | null>(null);
  const [connectivityData, setConnectivityData] = useState<ConnectivityPayload | null>(null);
  const [cameras, setCameras] = useState<LiveWebcamItem[]>(PUBLIC_WEBCAMS);
  const [cities, setCities] = useState<CityInfo[]>([]);
  const [streamStatus, setStreamStatus] = useState<StreamConnectionStatus>('fallback');
  const [streamTransport, setStreamTransport] = useState<StreamTransport>('none');
  const [activeTab, setActiveTab] = useState<TopWorkspaceTab>('overview');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [deepLinkDone, setDeepLinkDone] = useState({ country: false, cam: false, city: false });
  const [showModePicker, setShowModePicker] = useState(false);
  const [modeChecked, setModeChecked] = useState(false);
  const [flightMeta, setFlightMeta] = useState<{
    source: 'live' | 'cache' | 'fallback';
    provider: AdsbProviderId | 'fallback';
    providerName: string;
    statusNote: string;
    updatedAt: number;
  }>({
    source: 'fallback',
    provider: 'fallback',
    providerName: 'OpenSky / ADS-B',
    statusNote: 'Küresel ADS-B akışı bekleniyor...',
    updatedAt: Date.now(),
  });

  const epidemicEnabled = useEpidemicStore((s) => s.isEnabled);
  const selectedDisease = useEpidemicStore((s) => s.selectedDisease);
  const setEpidemicSourceStatus = useEpidemicStore((s) => s.setSourceStatus);

  const rainRadarEnabled = useWeatherStore((s) => s.layers.rainRadar);
  const isRadarPlaying = useWeatherStore((s) => s.isRadarPlaying);
  const radarFramesCount = useWeatherStore((s) => s.radarFrames.length);
  const setRadarMeta = useWeatherStore((s) => s.setRadarMeta);
  const stepRadarFrame = useWeatherStore((s) => s.stepRadarFrame);
  const setWeatherSourceStatus = useWeatherStore((s) => s.setWeatherSourceStatus);

  const projectionMode = useGlobeStore((s) => s.projectionMode);
  const earthquakeFeed = useGlobeStore((s) => s.earthquakeFeed);
  const selectedYear = useGlobeStore((s) => s.selectedYear);
  const isPlayingTimeline = useGlobeStore((s) => s.isPlayingTimeline);
  const setSelectedYear = useGlobeStore((s) => s.setSelectedYear);
  const setSourceStatus = useGlobeStore((s) => s.setSourceStatus);
  const setProjectionMode = useGlobeStore((s) => s.setProjectionMode);
  const hydrateFromUrlParams = useGlobeStore((s) => s.hydrateFromUrlParams);
  const hydrateFromUserPrefs = useGlobeStore((s) => s.hydrateFromUserPrefs);
  const setPrefsHydrated = useGlobeStore((s) => s.setPrefsHydrated);
  const prefsHydrated = useGlobeStore((s) => s.prefsHydrated);
  const isLiveUpdates = useGlobeStore((s) => s.isLiveUpdates);
  const leftPanelOpen = useGlobeStore((s) => s.leftPanelOpen);
  const layerDensity = useGlobeStore((s) => s.layerDensity);
  const camera = useGlobeStore((s) => s.camera);
  const layers = useGlobeStore((s) => s.layers);
  const selectedEntity = useGlobeStore((s) => s.selectedEntity);
  const compareCountryIso3 = useGlobeStore((s) => s.compareCountryIso3);
  const activeDrawerTab = useGlobeStore((s) => s.activeDrawerTab);
  const activeWebcam = useGlobeStore((s) => s.activeWebcam);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const flyTo = useGlobeStore((s) => s.flyTo);
  const livePaused = useGlobeStore((s) => s.livePaused);
  const refreshRate = useGlobeStore((s) => s.refreshRate);
  const manualRefreshTick = useGlobeStore((s) => s.manualRefreshTick);
  const markLiveSync = useGlobeStore((s) => s.markLiveSync);

  // Snapshot the initial query string during render — before the debounced URL
  // sync effect can rewrite it — so async deep-link resolution (?country/?cam)
  // always sees the original params even if the user closes panels meanwhile.
  const [deepLinkParams] = useState<URLSearchParams | null>(() =>
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search)
  );

  // Global Ctrl+K / Cmd+K shortcut + Escape-to-close for the topmost overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key !== 'Escape') return;
      if (paletteOpen) {
        setPaletteOpen(false);
        return;
      }
      if (briefingOpen) {
        setBriefingOpen(false);
        return;
      }
      if (hubOpen) {
        setHubOpen(false);
        return;
      }
      const st = useGlobeStore.getState();
      if (st.activeWebcam) {
        st.closeWebcam();
        return;
      }
      if (st.selectedEntity) st.closeEntityPanel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, briefingOpen, hubOpen]);

  // Visibility change: bump tick so polling effects refresh immediately on return
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') setVisibleTick((t) => t + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Only tick while at least one animated layer is enabled — zero re-renders
  // when flights/maritime/satellites are all off.
  const wantsLiveMotion =
    layers.flights || activeTab === 'flight-radar' || layers.maritime || layers.iss;

  // 1 Hz dead-reckoning ticker — paused when tab hidden, live paused, or no motion layer on
  useEffect(() => {
    if (livePaused || !wantsLiveMotion) return;
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) {
        setLiveTick((t) => t + 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [livePaused, wantsLiveMotion]);

  // Client-side extrapolated positions between server updates (reconciled on each fetch)
  const liveFlights = useMemo(() => {
    if (!layers.flights && activeTab !== 'flight-radar') return flights;
    const dt = flightsAt > 0 ? (Date.now() - flightsAt) / 1000 : 0;
    if (dt <= 0) return flights;
    return flights.map((f) => extrapolateFlightTrack(f, dt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flights, flightsAt, liveTick, layers.flights, activeTab]);

  const liveVessels = useMemo(() => {
    if (!layers.maritime) return vessels;
    const dt = vesselsAt > 0 ? (Date.now() - vesselsAt) / 1000 : 0;
    if (dt <= 0) return vessels;
    return vessels.map((v) => extrapolateVessel(v, dt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vessels, vesselsAt, liveTick, layers.maritime]);

  const liveSatellites = useMemo(() => {
    if (!layers.iss) return satellites;
    const dt = satellitesAt > 0 ? (Date.now() - satellitesAt) / 1000 : 0;
    if (dt <= 0) return satellites;
    return satellites.map((s) => extrapolateSatellite(s, dt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [satellites, satellitesAt, liveTick, layers.iss]);

  // Lazy-load the global city catalog once (static /data/cities.json asset)
  useEffect(() => {
    let cancelled = false;
    void loadCityCatalog().then((list) => {
      if (!cancelled && list.length > 0) setCities(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Deep-Link v2 hydration for ?country=<ISO3>, ?city=<geonameId> and ?cam=<cameraId>
  useEffect(() => {
    if (deepLinkDone.country || countries.length === 0 || !deepLinkParams) return;
    const iso = deepLinkParams.get('country')?.trim().toUpperCase();
    if (!iso) {
      setDeepLinkDone((p) => ({ ...p, country: true }));
      return;
    }
    const hit = countries.find((c) => c.iso3.toUpperCase() === iso);
    if (hit) {
      selectEntity({ type: 'country', data: hit });
      flyTo({ lat: hit.lat, lng: hit.lng, altitude: 1.25 });
    }
    setDeepLinkDone((p) => ({ ...p, country: true }));
  }, [countries, deepLinkDone.country, deepLinkParams, selectEntity, flyTo]);

  useEffect(() => {
    if (deepLinkDone.cam || cameras.length === 0 || !deepLinkParams) return;
    const camId = deepLinkParams.get('cam')?.trim();
    if (!camId) {
      setDeepLinkDone((p) => ({ ...p, cam: true }));
      return;
    }
    const hit = cameras.find((c) => c.id === camId);
    if (hit) {
      openWebcam(hit);
      flyTo({ lat: hit.lat, lng: hit.lng, altitude: 0.6 });
    }
    setDeepLinkDone((p) => ({ ...p, cam: true }));
  }, [cameras, deepLinkDone.cam, deepLinkParams, openWebcam, flyTo]);

  useEffect(() => {
    if (deepLinkDone.city || cities.length === 0 || !deepLinkParams) return;
    const cityId = deepLinkParams.get('city')?.trim();
    if (!cityId) {
      setDeepLinkDone((p) => ({ ...p, city: true }));
      return;
    }
    const hit = findCityById(cityId, cities);
    if (hit) {
      selectEntity({ type: 'city', data: hit });
      flyTo({ lat: hit.lat, lng: hit.lng, altitude: 0.4 });
    }
    setDeepLinkDone((p) => ({ ...p, city: true }));
  }, [cities, deepLinkDone.city, deepLinkParams, selectEntity, flyTo]);

  // Hydrate initial view, mode, year & layers:
  // 1) Load per-user localStorage preferences (globe3d:prefs:v1) on client mount (SSR-safe)
  // 2) Apply URL deep-link params ON TOP so shared links always override localStorage
  useEffect(() => {
    const savedPrefs = loadUserPrefs();
    if (savedPrefs) {
      hydrateFromUserPrefs(savedPrefs);
    }

    const params = new URLSearchParams(window.location.search);
    const parsed = parseSceneDeepLink(params);
    if (params.size > 0) hydrateFromUrlParams(params);

    setPrefsHydrated(true);

    if (parsed.hasAnySceneParam || savedPrefs) {
      setShowModePicker(false);
      setModeChecked(true);
      return;
    }

    try {
      const legacySaved = window.localStorage.getItem(PROJECTION_PREF_KEY);
      if (legacySaved === '3d' || legacySaved === '2d') {
        setProjectionMode(legacySaved);
        setShowModePicker(false);
        setModeChecked(true);
        return;
      }
    } catch {
      // ignore storage errors
    }

    setShowModePicker(true);
    setModeChecked(true);
  }, [hydrateFromUserPrefs, hydrateFromUrlParams, setPrefsHydrated, setProjectionMode]);

  // Persist user preferences to localStorage (globe3d:prefs:v1) after client hydration
  useEffect(() => {
    if (!prefsHydrated || !modeChecked || showModePicker) return;
    const timer = setTimeout(() => {
      saveUserPrefs({
        layers,
        projectionMode,
        isLiveUpdates: !livePaused,
        refreshRate,
        leftPanelOpen,
        layerDensity,
        camera,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [prefsHydrated, modeChecked, showModePicker, layers, projectionMode, livePaused, refreshRate, leftPanelOpen, layerDensity, camera]);

  // Keep URL query params synced with mode, year, camera + active layers + Deep-Link v2
  useEffect(() => {
    if (!modeChecked || showModePicker) return;
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      const nextParams = serializeSceneDeepLink(
        {
          mode: projectionMode,
          year: selectedYear,
          camera,
          layers,
          countryIso3: selectedEntity?.type === 'country' ? selectedEntity.data.iso3 : null,
          cityId: selectedEntity?.type === 'city' ? selectedEntity.data.id : null,
          compareIso3: compareCountryIso3,
          tab: activeDrawerTab,
          camId: activeWebcam?.id ?? null,
        },
        url.searchParams
      );
      url.search = nextParams.toString();
      window.history.replaceState(null, '', url.toString());
    }, 350);
    return () => clearTimeout(timer);
  }, [
    modeChecked,
    showModePicker,
    projectionMode,
    selectedYear,
    camera,
    layers,
    selectedEntity,
    compareCountryIso3,
    activeDrawerTab,
    activeWebcam,
  ]);

  // Historical Time-Lapse autoplay (1990..2026) — stable deps so interval is never recreated per tick
  useEffect(() => {
    if (!isPlayingTimeline) return;
    const timer = setInterval(() => {
      const curYear = useGlobeStore.getState().selectedYear;
      setSelectedYear(curYear >= 2026 ? 1990 : curYear + 1);
    }, 450);
    return () => clearInterval(timer);
  }, [isPlayingTimeline, setSelectedYear]);

  // 1) USGS Earthquakes (medium tier, gated by hydration + layer, rolling window 250, AbortController + backoff)
  useEffect(() => {
    if (!prefsHydrated || !layers.earthquakes || livePaused) return;
    let cancelled = false;
    let activeAbort: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveErrors = 0;
    const baseMs = getLayerPollingMs('medium', refreshRate);

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = nextPollingBackoffMs(baseMs, consecutiveErrors, 5 * 60_000);
      timer = setTimeout(() => {
        if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) {
          void load();
        } else {
          scheduleNext();
        }
      }, delay);
    };

    const load = async () => {
      activeAbort?.abort();
      const ctrl = new AbortController();
      activeAbort = ctrl;
      try {
        const res = await fetchEarthquakes(earthquakeFeed, ctrl.signal);
        if (!cancelled && !ctrl.signal.aborted) {
          consecutiveErrors = 0;
          if (res.items.length > 0) {
            setEarthquakes(res.items.slice(0, 250));
          }
          setEarthquakeBbox(res.bbox ?? null);
          setSourceStatus('earthquakes', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled && !ctrl.signal.aborted) {
          consecutiveErrors += 1;
          setSourceStatus('earthquakes', 'fallback');
        }
      } finally {
        scheduleNext();
      }
    };
    void load();
    return () => {
      cancelled = true;
      activeAbort?.abort();
      if (timer) clearTimeout(timer);
    };
  }, [prefsHydrated, layers.earthquakes, earthquakeFeed, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 2) NASA EONET Natural Disasters (medium tier, gated by layer, rolling window 80, AbortController)
  useEffect(() => {
    if (!layers.eonet || livePaused) return;
    let cancelled = false;
    let activeAbort: AbortController | null = null;
    const load = async () => {
      activeAbort?.abort();
      const ctrl = new AbortController();
      activeAbort = ctrl;
      try {
        const res = await fetchEonetEvents(ctrl.signal);
        if (!cancelled && !ctrl.signal.aborted) {
          setEonetEvents(res.items.slice(0, 80));
          setSourceStatus('eonet', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled && !ctrl.signal.aborted) setSourceStatus('eonet', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('medium', refreshRate));
    return () => {
      cancelled = true;
      activeAbort?.abort();
      clearInterval(timer);
    };
  }, [layers.eonet, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 3) Global Forest Watch Hotspots (15m slow tier, gated by layer)
  useEffect(() => {
    if (!layers.forestWatch || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchForestHotspots();
        if (!cancelled) {
          setForestHotspots(res.items);
          setSourceStatus('forestWatch', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('forestWatch', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('low', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.forestWatch, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 4) Open-Meteo Air Quality (low tier, gated by layer, AbortController)
  useEffect(() => {
    if (!layers.airQuality || livePaused) return;
    let cancelled = false;
    let activeAbort: AbortController | null = null;
    const load = async () => {
      activeAbort?.abort();
      const ctrl = new AbortController();
      activeAbort = ctrl;
      try {
        const res = await fetchAirQualityData(ctrl.signal);
        if (!cancelled && !ctrl.signal.aborted) {
          setAirQuality(res.items);
          setSourceStatus('airQuality', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled && !ctrl.signal.aborted) setSourceStatus('airQuality', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('low', refreshRate));
    return () => {
      cancelled = true;
      activeAbort?.abort();
      clearInterval(timer);
    };
  }, [layers.airQuality, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 5) Electricity Carbon Intensity (15m, gated by layer)
  useEffect(() => {
    if (!layers.electricity || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchElectricityZones();
        if (!cancelled) {
          setElectricityZones(res.items);
          setSourceStatus('electricity', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('electricity', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('low', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.electricity, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 6) NOAA SWPC Aurora Forecast (10m)
  useEffect(() => {
    if (!layers.aurora || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchAuroraForecast();
        if (!cancelled) {
          setAurora(res);
          setSourceStatus('aurora', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('aurora', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('low', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.aurora, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 7) World Bank + WHO GHO Population & Macro
  useEffect(() => {
    let cancelled = false;
    fetchPopulationData()
      .then((res) => {
        if (cancelled) return;
        setCountries(res.countries);
        setWorldAnchor(res.world);
        setSourceStatus('population', res.source);
      })
      .catch(() => {
        if (!cancelled) setSourceStatus('population', 'fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [setSourceStatus]);

  // 8) Live Flights (OpenSky global 10,000+ / adsb.lol / adsb.fi / airplanes.live / AvioADSB / ADS-B Exchange)
  useEffect(() => {
    if ((!layers.flights && activeTab !== 'flight-radar') || livePaused) return;
    return subscribeToFlights(
      (batch) => {
        setFlights(batch.items);
        setFlightsAt(Date.now());
        setSourceStatus('flights', batch.source);
        markLiveSync();
        setFlightMeta({
          source: batch.source,
          provider: batch.provider ?? 'fallback',
          providerName: batch.providerName ?? 'OpenSky / ADS-B',
          statusNote: batch.statusNote ?? 'ADS-B telemetri güncellendi',
          updatedAt: batch.updatedAt,
        });
      },
      (st) => setStreamStatus(st),
      (t) => setStreamTransport(t),
      getLayerPollingMs('high', refreshRate)
    );
  }, [layers.flights, activeTab, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 8b) Regional adsb.lol zoom enrichment when zoomed close (altitude < 0.72)
  useEffect(() => {
    if (!layers.flights || camera.altitude >= 0.72) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void fetchFlightsRest({ lat: camera.lat, lng: camera.lng, dist: 250 })
        .then((batch) => {
          if (cancelled || batch.items.length === 0) return;
          setFlights((prev) => {
            // Bölgesel yüklemeleri başa koy ki 10.500 sınırındaki slice sonradan eklenenleri kesmesin
            const merged = new Map(batch.items.map((f) => [f.id, f] as const));
            for (const f of prev) {
              if (!merged.has(f.id)) merged.set(f.id, f);
            }
            return Array.from(merged.values()).slice(0, 10_500);
          });
        })
        .catch(() => {});
    }, 1100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [layers.flights, camera.lat, camera.lng, camera.altitude]);

  // 9) Maritime AIS Vessels & Ports (high tier, gated by layer, rolling window 50, AbortController)
  useEffect(() => {
    if (!layers.maritime || livePaused) return;
    let cancelled = false;
    let activeAbort: AbortController | null = null;
    const load = async () => {
      activeAbort?.abort();
      const ctrl = new AbortController();
      activeAbort = ctrl;
      try {
        const res = await fetchMaritimeData(ctrl.signal);
        if (!cancelled && !ctrl.signal.aborted) {
          setVessels(res.vessels.slice(0, 50));
          setPorts(res.ports);
          setVesselsAt(Date.now());
          setSourceStatus('maritime', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled && !ctrl.signal.aborted) setSourceStatus('maritime', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('high', refreshRate));
    return () => {
      cancelled = true;
      activeAbort?.abort();
      clearInterval(timer);
    };
  }, [layers.maritime, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 10) ISS & Multi-Satellite Orbits (5m slow tier, gated by layer)
  useEffect(() => {
    if (!layers.iss || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchSatellites();
        if (!cancelled) {
          setSatellites(res.items);
          setSatellitesAt(Date.now());
          setSourceStatus('iss', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('iss', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('high', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.iss, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 11) Submarine Fiber Optic Cables (10m slow tier, gated by layer)
  useEffect(() => {
    if (!layers.submarineCables || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchSubmarineCables();
        if (!cancelled) {
          setCables(res.items);
          setSourceStatus('submarineCables', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('submarineCables', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('low', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.submarineCables, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 12) Cyber Threat Arcs (6s fast tier, rolling window 24, gated by layer)
  useEffect(() => {
    if (!layers.cyberThreats || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchCyberThreats();
        if (!cancelled) {
          setCyberThreats(res.items.slice(0, 24));
          setSourceStatus('cyberThreats', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('cyberThreats', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('high', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.cyberThreats, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 13) Geopolitical News (GDELT, low tier, gated by layer, AbortController)
  useEffect(() => {
    if (!layers.news || livePaused) return;
    let cancelled = false;
    let activeAbort: AbortController | null = null;
    const load = async () => {
      activeAbort?.abort();
      const ctrl = new AbortController();
      activeAbort = ctrl;
      try {
        const res = await fetchGeopoliticalNews(ctrl.signal);
        if (!cancelled && !ctrl.signal.aborted) {
          setNews(res.items);
          setSourceStatus('news', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled && !ctrl.signal.aborted) setSourceStatus('news', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, getLayerPollingMs('low', refreshRate));
    return () => {
      cancelled = true;
      activeAbort?.abort();
      clearInterval(timer);
    };
  }, [layers.news, livePaused, refreshRate, manualRefreshTick, visibleTick, setSourceStatus, markLiveSync]);

  // 15) Live Cameras + Server OWM availability check (no client API keys)
  useEffect(() => {
    void fetchOwmStatus()
      .then((st) => useWeatherStore.getState().setOwmAvailable(st.owmAvailable))
      .catch(() => {});
  }, []);

  // 15b) Shared RainViewer Radar Metadata (lazy fetch ONLY when hydrated & rainRadar is ON, 3-min SWR + exponential backoff, preserves last valid frames on error)
  useEffect(() => {
    if (!prefsHydrated || !rainRadarEnabled) return;
    let cancelled = false;
    let activeAbort: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveErrors = 0;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = nextPollingBackoffMs(3 * 60_000, consecutiveErrors, 10 * 60_000);
      timer = setTimeout(() => {
        if (isLiveUpdateAllowed(document.visibilityState === 'hidden', livePaused)) {
          void loadMeta();
        } else {
          scheduleNext();
        }
      }, delay);
    };

    const loadMeta = async () => {
      activeAbort?.abort();
      const ctrl = new AbortController();
      activeAbort = ctrl;
      try {
        const meta = await fetchRainViewerMetadata(ctrl.signal);
        if (!cancelled && !ctrl.signal.aborted) {
          if (meta.past.length > 0) {
            consecutiveErrors = 0;
            setRadarMeta(
              meta.host,
              meta.past,
              radarStatusToLayerSource(meta.status),
              meta.status,
              meta.updatedAt
            );
            markLiveSync();
          } else {
            consecutiveErrors += 1;
            const prevFrames = useWeatherStore.getState().radarFrames;
            if (prevFrames.length > 0) {
              // Preserve last valid frames instead of wiping radar on transient empty payload
              setWeatherSourceStatus('rainRadar', 'cache');
            } else {
              setRadarMeta(meta.host, [], 'fallback', 'UNAVAILABLE', meta.updatedAt);
            }
          }
        }
      } catch {
        if (!cancelled && !ctrl.signal.aborted) {
          consecutiveErrors += 1;
          const prevFrames = useWeatherStore.getState().radarFrames;
          if (prevFrames.length > 0) {
            setWeatherSourceStatus('rainRadar', 'cache');
          } else {
            setRadarMeta('https://tilecache.rainviewer.com', [], 'fallback', 'UNAVAILABLE');
            setWeatherSourceStatus('rainRadar', 'fallback');
          }
        }
      } finally {
        scheduleNext();
      }
    };
    void loadMeta();
    return () => {
      cancelled = true;
      activeAbort?.abort();
      if (timer) clearTimeout(timer);
    };
  }, [prefsHydrated, rainRadarEnabled, livePaused, manualRefreshTick, visibleTick, setRadarMeta, setWeatherSourceStatus, markLiveSync]);

  // 15c) Shared RainViewer 2-hour playback timer (works in both 3D Globe and 2D Mercator)
  useEffect(() => {
    if (!rainRadarEnabled || !isRadarPlaying || radarFramesCount <= 1) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') stepRadarFrame();
    }, 950);
    return () => clearInterval(timer);
  }, [rainRadarEnabled, isRadarPlaying, radarFramesCount, stepRadarFrame]);

  useEffect(() => {
    if (!layers.webcams || livePaused) return;
    let cancelled = false;
    const load = () => {
      fetchCameras()
        .then((res) => {
          if (!cancelled && res.items.length > 0) {
            setCameras(res.items);
            markLiveSync();
          }
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) load();
    }, getLayerPollingMs('medium', refreshRate));
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.webcams, livePaused, refreshRate, manualRefreshTick, visibleTick, markLiveSync]);

  // 16) Global 4.5G/5G Connectivity & Speed (Cloudflare Radar + local reference, 5m slow tier)
  useEffect(() => {
    if (!layers.connectivity || livePaused) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchConnectivityData();
        if (!cancelled) {
          setConnectivityData(res);
          setSourceStatus('connectivity', res.source);
          markLiveSync();
        }
      } catch {
        if (!cancelled) setSourceStatus('connectivity', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (isLiveUpdateAllowed(document.visibilityState === 'hidden', false)) void load();
    }, 5 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.connectivity, livePaused, visibleTick, setSourceStatus, markLiveSync]);

  // 14) Disease-Filterable Epidemic Map (loads ONLY when enabled, clears on toggle off)
  useEffect(() => {
    if (!epidemicEnabled) {
      setEpidemicData(null);
      return;
    }
    let cancelled = false;
    fetchEpidemicData(selectedDisease)
      .then((res) => {
        if (cancelled) return;
        setEpidemicData(res);
        setEpidemicSourceStatus(res.source);
      })
      .catch(() => {
        if (!cancelled) setEpidemicSourceStatus('fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [epidemicEnabled, selectedDisease, setEpidemicSourceStatus]);

  // Hold map/globe mount until client prefs + URL hydration finishes so 3D/2D never half-mounts and jumps
  if (!prefsHydrated || !modeChecked) {
    return (
      <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#030712] text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-cyan-500/30 border-t-cyan-400" />
          <span className="font-mono text-xs tracking-wider text-slate-400">
            HerŞeyİstatistik yükleniyor…
          </span>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#030712]">
      {activeTab === 'flight-radar' ? (
        <GlobeErrorBoundary>
          <FlightRadarView
            flights={liveFlights}
            flightSource={flightMeta.source}
            flightProvider={flightMeta.provider}
            flightProviderName={flightMeta.providerName}
            flightStatusNote={flightMeta.statusNote}
            flightUpdatedAt={flightMeta.updatedAt}
            countries={countries}
            satellites={liveSatellites}
            vessels={liveVessels}
            ports={ports}
            cameras={cameras}
            aurora={aurora}
          />
        </GlobeErrorBoundary>
      ) : (
        <>
          <GlobeErrorBoundary>
            {projectionMode === '3d' ? (
              <GlobeCanvas
                earthquakes={earthquakes}
                eonetEvents={eonetEvents}
                forestHotspots={forestHotspots}
                airQuality={airQuality}
                electricityZones={electricityZones}
                aurora={aurora}
                countries={countries}
                cities={cities}
                flights={liveFlights}
                vessels={liveVessels}
                ports={ports}
                satellites={liveSatellites}
                cables={cables}
                cyberThreats={cyberThreats}
                news={news}
                epidemicData={epidemicData}
                connectivityData={connectivityData}
                cameras={cameras}
              />
            ) : (
              <MercatorMap2D
                countries={countries}
                cities={cities}
                earthquakes={earthquakes}
                eonetEvents={eonetEvents}
                flights={liveFlights}
                vessels={liveVessels}
                satellites={liveSatellites}
                cables={cables}
                cyberThreats={cyberThreats}
                news={news}
                epidemicData={epidemicData}
                connectivityData={connectivityData}
                cameras={cameras}
                airQuality={airQuality}
                electricityZones={electricityZones}
                forestHotspots={forestHotspots}
              />
            )}
          </GlobeErrorBoundary>

          <LeftLayerPanel
            countries={countries}
            earthquakes={earthquakes}
            eonetEvents={eonetEvents}
            cables={cables}
            vessels={liveVessels}
          />
          <RightDetailDrawer
            countries={countries}
            cities={cities}
            news={news}
            eonetEvents={eonetEvents}
            forestHotspots={forestHotspots}
            earthquakes={earthquakes}
            earthquakeBbox={earthquakeBbox}
            flights={liveFlights}
            vessels={liveVessels}
            satellites={liveSatellites}
            cameras={cameras}
            connectivityData={connectivityData}
            onOpenStandaloneRadar={() => setActiveTab('flight-radar')}
          />
          <div className="pointer-events-none fixed bottom-[76px] right-3 z-20 flex flex-col items-end gap-2">
            <EpidemicLegend epidemicData={epidemicData} />
            <WeatherLegend />
            <PriorityAlertFeed
              earthquakes={earthquakes}
              eonetEvents={eonetEvents}
              cyberThreats={cyberThreats}
              aurora={aurora}
            />
          </div>
          <RadarTimelineBar />
          <OperationsHubPanel
            open={hubOpen}
            onClose={() => setHubOpen(false)}
            flights={liveFlights}
            earthquakes={earthquakes}
            earthquakeBbox={earthquakeBbox}
            cameras={cameras}
          />
          <BottomControlBar
            hubOpen={hubOpen}
            onToggleHub={() => setHubOpen((v) => !v)}
            onOpenSources={() => setSourcesOpen(true)}
          />
        </>
      )}

      <TopHudBar
        worldAnchor={worldAnchor}
        earthquakeCount={earthquakes.length}
        eonetCount={eonetEvents.length}
        flightCount={flights.length}
        aurora={aurora}
        streamStatus={streamStatus}
        streamTransport={streamTransport}
        flightProviderName={flightMeta.providerName}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenBriefing={() => setBriefingOpen(true)}
      />
      <WebcamPreviewModal cameras={cameras} />
      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        countries={countries}
        cities={cities}
        flights={liveFlights}
        cameras={cameras}
        cables={cables}
        earthquakes={earthquakes}
        eonetEvents={eonetEvents}
      />
      <GlobalBriefingModal
        open={briefingOpen}
        onClose={() => setBriefingOpen(false)}
        earthquakes={earthquakes}
        eonetEvents={eonetEvents}
        cyberThreats={cyberThreats}
        flightCount={flights.length}
        aurora={aurora}
      />
      <DataAttributionModal
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
      />
      {showModePicker && (
        <LandingModePicker
          onSelect={(mode, remember) => {
            setProjectionMode(mode);
            if (remember) {
              try {
                window.localStorage.setItem(PROJECTION_PREF_KEY, mode);
              } catch {
                // ignore storage errors
              }
            }
            const url = new URL(window.location.href);
            url.searchParams.set('mode', mode);
            window.history.replaceState(null, '', url.toString());
            setShowModePicker(false);
          }}
        />
      )}
    </main>
  );
}
