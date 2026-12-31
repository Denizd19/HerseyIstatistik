'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import BottomControlBar from './BottomControlBar';
import CommandPaletteModal from './CommandPaletteModal';
import EpidemicLegend from './EpidemicLegend';
import GlobalBriefingModal from './GlobalBriefingModal';
import GlobeErrorBoundary from './GlobeErrorBoundary';
import LandingModePicker, { PROJECTION_PREF_KEY } from './LandingModePicker';
import LeftLayerPanel from './LeftLayerPanel';
import MercatorMap2D from './MercatorMap2D';
import OperationsHubPanel from './OperationsHubPanel';
import PriorityAlertFeed from './PriorityAlertFeed';
import RightDetailDrawer from './RightDetailDrawer';
import TopHudBar, { type TopWorkspaceTab } from './TopHudBar';
import WeatherLegend from './WeatherLegend';
import WebcamPreviewModal from './WebcamPreviewModal';
import FlightRadarView from './radar/FlightRadarView';
import type { AdsbProviderId } from '@/lib/adsbProviders';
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
} from '@/services/flightService';
import { fetchForestHotspots } from '@/services/forestWatchService';
import { fetchMaritimeData } from '@/services/maritimeService';
import { fetchGeopoliticalNews } from '@/services/newsService';
import { fetchPopulationData } from '@/services/populationService';
import { fetchSatellites } from '@/services/satelliteService';
import { fetchSubmarineCables } from '@/services/submarineCableService';
import { fetchCameras, PUBLIC_WEBCAMS } from '@/services/webcamService';
import { fetchOwmStatus } from '@/services/weather/owmService';
import { useWeatherStore } from '@/store/useWeatherStore';
import type {
  AirQualityPoint,
  AuroraForecast,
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
  const [vessels, setVessels] = useState<MaritimeVessel[]>([]);
  const [ports, setPorts] = useState<MaritimePort[]>([]);
  const [satellites, setSatellites] = useState<SatelliteOrbitItem[]>([]);
  const [cables, setCables] = useState<SubmarineCable[]>([]);
  const [cyberThreats, setCyberThreats] = useState<CyberThreatArc[]>([]);
  const [news, setNews] = useState<GeopoliticalNewsItem[]>([]);
  const [epidemicData, setEpidemicData] = useState<EpidemicDiseasePayload | null>(null);
  const [connectivityData, setConnectivityData] = useState<ConnectivityPayload | null>(null);
  const [cameras, setCameras] = useState<LiveWebcamItem[]>(PUBLIC_WEBCAMS);
  const [streamStatus, setStreamStatus] = useState<StreamConnectionStatus>('fallback');
  const [activeTab, setActiveTab] = useState<TopWorkspaceTab>('overview');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [deepLinkDone, setDeepLinkDone] = useState({ country: false, cam: false });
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

  const projectionMode = useGlobeStore((s) => s.projectionMode);
  const earthquakeFeed = useGlobeStore((s) => s.earthquakeFeed);
  const selectedYear = useGlobeStore((s) => s.selectedYear);
  const isPlayingTimeline = useGlobeStore((s) => s.isPlayingTimeline);
  const setSelectedYear = useGlobeStore((s) => s.setSelectedYear);
  const setSourceStatus = useGlobeStore((s) => s.setSourceStatus);
  const setProjectionMode = useGlobeStore((s) => s.setProjectionMode);
  const hydrateFromUrlParams = useGlobeStore((s) => s.hydrateFromUrlParams);
  const camera = useGlobeStore((s) => s.camera);
  const layers = useGlobeStore((s) => s.layers);
  const selectedEntity = useGlobeStore((s) => s.selectedEntity);
  const activeDrawerTab = useGlobeStore((s) => s.activeDrawerTab);
  const activeWebcam = useGlobeStore((s) => s.activeWebcam);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const flyTo = useGlobeStore((s) => s.flyTo);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Deep-Link v2 hydration for ?country=<ISO3> and ?cam=<cameraId> once data arrives
  useEffect(() => {
    if (deepLinkDone.country || countries.length === 0) return;
    const iso = new URLSearchParams(window.location.search).get('country')?.trim().toUpperCase();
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
  }, [countries, deepLinkDone.country, selectEntity, flyTo]);

  useEffect(() => {
    if (deepLinkDone.cam || cameras.length === 0) return;
    const camId = new URLSearchParams(window.location.search).get('cam')?.trim();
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
  }, [cameras, deepLinkDone.cam, openWebcam, flyTo]);

  // Hydrate initial view, mode, year & layers from URL query params or localStorage
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlMode = params.get('mode');
    if (params.size > 0) hydrateFromUrlParams(params);

    if (urlMode === '3d' || urlMode === '2d') {
      setShowModePicker(false);
      setModeChecked(true);
      return;
    }

    try {
      const saved = window.localStorage.getItem(PROJECTION_PREF_KEY);
      if (saved === '3d' || saved === '2d') {
        setProjectionMode(saved);
        setShowModePicker(false);
        setModeChecked(true);
        return;
      }
    } catch {
      // ignore storage errors
    }

    setShowModePicker(true);
    setModeChecked(true);
  }, [hydrateFromUrlParams, setProjectionMode]);

  // Keep URL query params synced with mode, year, camera + active layers (only after initial mode check)
  useEffect(() => {
    if (!modeChecked || showModePicker) return;
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', projectionMode);
      url.searchParams.set('year', String(selectedYear));
      url.searchParams.set('lat', camera.lat.toFixed(2));
      url.searchParams.set('lng', camera.lng.toFixed(2));
      url.searchParams.set('altitude', camera.altitude.toFixed(2));
      url.searchParams.set(
        'layers',
        Object.entries(layers)
          .filter(([, on]) => on)
          .map(([k]) => k)
          .join(',')
      );
      if (selectedEntity?.type === 'country') {
        url.searchParams.set('country', selectedEntity.data.iso3);
        url.searchParams.set('tab', activeDrawerTab);
      } else {
        url.searchParams.delete('country');
        url.searchParams.delete('tab');
      }
      if (activeWebcam) {
        url.searchParams.set('cam', activeWebcam.id);
      } else {
        url.searchParams.delete('cam');
      }
      window.history.replaceState(null, '', url.toString());
    }, 350);
    return () => clearTimeout(timer);
  }, [modeChecked, showModePicker, projectionMode, selectedYear, camera, layers, selectedEntity, activeDrawerTab, activeWebcam]);

  // Historical Time-Lapse autoplay (1990..2026)
  useEffect(() => {
    if (!isPlayingTimeline) return;
    const timer = setInterval(() => {
      setSelectedYear(selectedYear >= 2026 ? 1990 : selectedYear + 1);
    }, 450);
    return () => clearInterval(timer);
  }, [isPlayingTimeline, selectedYear, setSelectedYear]);

  // 1) USGS Earthquakes (60s, gated by layer, rolling window 250)
  useEffect(() => {
    if (!layers.earthquakes) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchEarthquakes(earthquakeFeed);
        if (!cancelled) {
          setEarthquakes(res.items.slice(0, 250));
          setEarthquakeBbox(res.bbox ?? null);
          setSourceStatus('earthquakes', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('earthquakes', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void load();
    }, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.earthquakes, earthquakeFeed, setSourceStatus]);

  // 2) NASA EONET Natural Disasters (5m, gated by layer, rolling window 80)
  useEffect(() => {
    if (!layers.eonet) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchEonetEvents();
        if (!cancelled) {
          setEonetEvents(res.items.slice(0, 80));
          setSourceStatus('eonet', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('eonet', 'fallback');
      }
    };
    void load();
    const timer = setInterval(load, 5 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.eonet, setSourceStatus]);

  // 3) Global Forest Watch Hotspots (15m, gated by layer)
  useEffect(() => {
    if (!layers.forestWatch) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchForestHotspots();
        if (!cancelled) {
          setForestHotspots(res.items);
          setSourceStatus('forestWatch', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('forestWatch', 'fallback');
      }
    };
    void load();
    const timer = setInterval(load, 15 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.forestWatch, setSourceStatus]);

  // 4) Open-Meteo Air Quality (15m, gated by layer)
  useEffect(() => {
    if (!layers.airQuality) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchAirQualityData();
        if (!cancelled) {
          setAirQuality(res.items);
          setSourceStatus('airQuality', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('airQuality', 'fallback');
      }
    };
    void load();
    const timer = setInterval(load, 15 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.airQuality, setSourceStatus]);

  // 5) Electricity Carbon Intensity (15m, gated by layer)
  useEffect(() => {
    if (!layers.electricity) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchElectricityZones();
        if (!cancelled) {
          setElectricityZones(res.items);
          setSourceStatus('electricity', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('electricity', 'fallback');
      }
    };
    void load();
    const timer = setInterval(load, 15 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.electricity, setSourceStatus]);

  // 6) NOAA SWPC Aurora Forecast (10m)
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchAuroraForecast();
        if (!cancelled) {
          setAurora(res);
          setSourceStatus('aurora', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('aurora', 'fallback');
      }
    };
    void load();
    const timer = setInterval(load, 10 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [setSourceStatus]);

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
    if (!layers.flights && activeTab !== 'flight-radar') return;
    return subscribeToFlights(
      (batch) => {
        setFlights(batch.items);
        setSourceStatus('flights', batch.source);
        setFlightMeta({
          source: batch.source,
          provider: batch.provider ?? 'fallback',
          providerName: batch.providerName ?? 'OpenSky / ADS-B',
          statusNote: batch.statusNote ?? 'ADS-B telemetri güncellendi',
          updatedAt: batch.updatedAt,
        });
      },
      (st) => setStreamStatus(st)
    );
  }, [layers.flights, activeTab, setSourceStatus]);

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

  // 9) Maritime AIS Vessels & Ports (10s, gated by layer, rolling window 50)
  useEffect(() => {
    if (!layers.maritime) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchMaritimeData();
        if (!cancelled) {
          setVessels(res.vessels.slice(0, 50));
          setPorts(res.ports);
          setSourceStatus('maritime', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('maritime', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void load();
    }, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.maritime, setSourceStatus]);

  // 10) ISS & Multi-Satellite Orbits (4s, gated by layer)
  useEffect(() => {
    if (!layers.iss) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchSatellites();
        if (!cancelled) {
          setSatellites(res.items);
          setSourceStatus('iss', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('iss', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void load();
    }, 10_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.iss, setSourceStatus]);

  // 11) Submarine Fiber Optic Cables (gated by layer)
  useEffect(() => {
    if (!layers.submarineCables) return;
    let cancelled = false;
    fetchSubmarineCables()
      .then((res) => {
        if (!cancelled) {
          setCables(res.items);
          setSourceStatus('submarineCables', res.source);
        }
      })
      .catch(() => {
        if (!cancelled) setSourceStatus('submarineCables', 'fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [layers.submarineCables, setSourceStatus]);

  // 12) Cyber Threat Arcs (6s rolling window 24, gated by layer)
  useEffect(() => {
    if (!layers.cyberThreats) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchCyberThreats();
        if (!cancelled) {
          setCyberThreats(res.items.slice(0, 24));
          setSourceStatus('cyberThreats', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('cyberThreats', 'fallback');
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void load();
    }, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.cyberThreats, setSourceStatus]);

  // 13) Geopolitical News (GDELT, 15m, gated by layer)
  useEffect(() => {
    if (!layers.news) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetchGeopoliticalNews();
        if (!cancelled) {
          setNews(res.items);
          setSourceStatus('news', res.source);
        }
      } catch {
        if (!cancelled) setSourceStatus('news', 'fallback');
      }
    };
    void load();
    const timer = setInterval(load, 15 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [layers.news, setSourceStatus]);

  // 15) Live Cameras + Server OWM availability check (no client API keys)
  useEffect(() => {
    void fetchOwmStatus()
      .then((st) => useWeatherStore.getState().setOwmAvailable(st.owmAvailable))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!layers.webcams) return;
    let cancelled = false;
    fetchCameras()
      .then((res) => {
        if (!cancelled && res.items.length > 0) setCameras(res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [layers.webcams]);

  // 16) Global 4.5G/5G Connectivity & Speed (Cloudflare Radar + local reference)
  useEffect(() => {
    let cancelled = false;
    fetchConnectivityData()
      .then((res) => {
        if (cancelled) return;
        setConnectivityData(res);
        setSourceStatus('connectivity', res.source);
      })
      .catch(() => {
        if (!cancelled) setSourceStatus('connectivity', 'fallback');
      });
    return () => {
      cancelled = true;
    };
  }, [setSourceStatus]);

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

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#030712]">
      {activeTab === 'flight-radar' ? (
        <GlobeErrorBoundary>
          <FlightRadarView
            flights={flights}
            flightSource={flightMeta.source}
            flightProvider={flightMeta.provider}
            flightProviderName={flightMeta.providerName}
            flightStatusNote={flightMeta.statusNote}
            flightUpdatedAt={flightMeta.updatedAt}
            countries={countries}
            satellites={satellites}
            vessels={vessels}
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
                flights={flights}
                vessels={vessels}
                ports={ports}
                satellites={satellites}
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
                earthquakes={earthquakes}
                eonetEvents={eonetEvents}
                flights={flights}
                vessels={vessels}
                satellites={satellites}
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
            vessels={vessels}
          />
          <RightDetailDrawer
            countries={countries}
            news={news}
            eonetEvents={eonetEvents}
            forestHotspots={forestHotspots}
            earthquakes={earthquakes}
            earthquakeBbox={earthquakeBbox}
            flights={flights}
            vessels={vessels}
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
          <OperationsHubPanel
            open={hubOpen}
            onClose={() => setHubOpen(false)}
            flights={flights}
            earthquakes={earthquakes}
            earthquakeBbox={earthquakeBbox}
            cameras={cameras}
          />
          <BottomControlBar hubOpen={hubOpen} onToggleHub={() => setHubOpen((v) => !v)} />
        </>
      )}

      <TopHudBar
        worldAnchor={worldAnchor}
        earthquakeCount={earthquakes.length}
        eonetCount={eonetEvents.length}
        flightCount={flights.length}
        aurora={aurora}
        streamStatus={streamStatus}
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
        flights={flights}
        cameras={cameras}
        cables={cables}
        earthquakes={earthquakes}
      />
      <GlobalBriefingModal
        open={briefingOpen}
        onClose={() => setBriefingOpen(false)}
        earthquakes={earthquakes}
        eonetEvents={eonetEvents}
        flightCount={flights.length}
        aurora={aurora}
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
