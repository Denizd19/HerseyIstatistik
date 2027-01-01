'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import * as THREE from 'three';
import {
  buildAirQualityHeatPoints,
  buildAirQualityHexPoints,
  getAirQualityColor,
} from '@/layers/airQualityLayer';
import { buildAuroraPaths, type AuroraRingPath } from '@/layers/auroraLayer';
import {
  createConnectivityColorScale,
  getConnectivityAltitude,
  getConnectivityLabel,
} from '@/layers/connectivityLayer';
import { buildCyberArcs, type CyberArcDatum } from '@/layers/cyberLayer';
import { buildEarthquakeRings, getMagnitudeColor } from '@/layers/earthquakeLayer';
import { buildElectricityMarkers, getCarbonIntensityColor } from '@/layers/electricityLayer';
import {
  buildEpidemicHotspotMarkers,
  buildEpidemicHotspotRings,
  createEpidemicColorScale,
  DISEASE_VISUAL_META,
  getEpidemicAltitude,
} from '@/layers/epidemicLayer';
import { buildEonetMarkers, getEonetCategoryStyle } from '@/layers/eonetLayer';
import { buildFlightArcs } from '@/layers/flightLayer';
import { FlightsInstancedLayer } from '@/layers/FlightsLayer';
import { buildForestHeatPoints, buildForestMarkers } from '@/layers/forestWatchLayer';
import { buildMaritimePorts, buildMaritimeVessels } from '@/layers/maritimeLayer';
import { buildNewsMarkers, getNewsCategoryColor } from '@/layers/newsLayer';
import {
  buildPopulationHeatmapPoints,
  createCountryColorScale,
  getCountryMetricLabel,
  getCountryMetricValue,
  getWorldCountryFeatures,
  type CountryPolygonFeature,
} from '@/layers/populationLayer';
import { buildSatellitePaths, buildSatelliteSwaths, type SatelliteOrbitPathDatum } from '@/layers/satelliteLayer';
import { buildSubmarineCablePaths, type CablePathDatum } from '@/layers/submarineCableLayer';
import { buildWebcamMarkers } from '@/layers/webcamLayer';
import {
  buildFallbackCloudsTexture,
  buildGridScalarTexture,
  buildMercatorTilesToEquirectTexture,
  createWeatherOverlaySphere,
  loadEquirectImageTexture,
} from '@/layers/weather/tileSphereOverlay';
import { WindParticlesLayer } from '@/layers/weather/windParticlesLayer';
import {
  cityLodTierForAltitude,
  formatCityPopulation,
  selectCitiesForLod,
  visibleCapRadiusDeg,
} from '@/lib/cityCatalog';
import { createCinematicEarthMaterial, updateEarthSunUniforms } from '@/lib/earthShaderMaterial';
import { clusterHtmlMarkers } from '@/lib/proximityCluster';
import { isPointVisibleFromCamera } from '@/lib/geoMath';
import { escapeHtml } from '@/lib/html';
import { buildOwmTileUrl } from '@/services/weather/owmService';
import { fetchPointWeather } from '@/services/weather/pointWeatherService';
import {
  buildRainViewerTileUrl,
  fetchRainViewerMetadata,
} from '@/services/weather/rainViewerService';
import { getSatelliteCloudImageUrl } from '@/services/weather/satelliteCloudsService';
import {
  fetchWeatherGrid,
  type WeatherGridResponse,
} from '@/services/weather/windGridService';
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
  EpidemicOutbreakHotspot,
  FlightArc,
  FlightTrack,
  ForestHotspot,
  GeopoliticalNewsItem,
  LiveWebcamItem,
  MaritimePort,
  MaritimeVessel,
  SatelliteOrbitItem,
  SubmarineCable,
} from '@/services/types';
import { PUBLIC_WEBCAMS } from '@/services/webcamService';
import { useEpidemicStore } from '@/store/useEpidemicStore';
import { useGlobeStore } from '@/store/useGlobeStore';

interface GlobeCanvasProps {
  earthquakes: EarthquakeEvent[];
  eonetEvents: EonetEvent[];
  forestHotspots: ForestHotspot[];
  airQuality: AirQualityPoint[];
  electricityZones: ElectricityZoneStat[];
  aurora: AuroraForecast | null;
  countries: CountryMacroStat[];
  cities?: CityInfo[];
  flights: FlightTrack[];
  vessels: MaritimeVessel[];
  ports: MaritimePort[];
  satellites: SatelliteOrbitItem[];
  cables: SubmarineCable[];
  cyberThreats: CyberThreatArc[];
  news: GeopoliticalNewsItem[];
  epidemicData: EpidemicDiseasePayload | null;
  connectivityData?: ConnectivityPayload | null;
  cameras?: LiveWebcamItem[];
}

interface RawHtmlMarker {
  kind: 'news' | 'webcam' | 'eonet' | 'iss' | 'forest' | 'electricity' | 'epidemic' | 'city';
  id: string;
  lat: number;
  lng: number;
  altitude: number;
  color: string;
  label: string;
  news?: GeopoliticalNewsItem;
  webcam?: LiveWebcamItem;
  eonet?: EonetEvent;
  satellite?: SatelliteOrbitItem;
  forest?: ForestHotspot;
  electricity?: ElectricityZoneStat;
  epidemicHotspot?: EpidemicOutbreakHotspot;
  city?: CityInfo;
}

const EARTH_BUMP_TEX = 'https://unpkg.com/three-globe/example/img/earth-topology.png';
const EARTH_CLOUDS_TEX = 'https://unpkg.com/three-globe/example/img/earth-clouds.png';
const NIGHT_SKY_TEX = 'https://unpkg.com/three-globe/example/img/night-sky.png';

// Keyless ESRI World Imagery slippy tiles (zero API key required, replaces Carto basemaps)
const KEYLESS_IMAGERY_TILE_FN = (x: number, y: number, l: number) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${l}/${y}/${x}`;

export default function GlobeCanvas({
  earthquakes,
  eonetEvents,
  forestHotspots,
  airQuality,
  electricityZones,
  aurora,
  countries,
  cities = [],
  flights,
  vessels,
  ports,
  satellites,
  cables,
  cyberThreats,
  news,
  epidemicData,
  connectivityData = null,
  cameras = PUBLIC_WEBCAMS,
}: GlobeCanvasProps) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const earthMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const cloudMeshRef = useRef<THREE.Mesh | null>(null);
  const rainMeshRef = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null>(null);
  const satCloudMeshRef = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null>(null);
  const tempMeshRef = useRef<THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null>(null);
  const windLayerRef = useRef<WindParticlesLayer | null>(null);
  const flightsLayerRef = useRef<FlightsInstancedLayer | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const lastFlightPickAtRef = useRef<number>(0);
  const cameraAltRef = useRef<number>(2.15);
  const radarTexCacheRef = useRef<Map<string, THREE.CanvasTexture>>(new Map());
  const weatherGridRef = useRef<WeatherGridResponse | null>(null);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(false);
  const pendingGlobeReadyRef = useRef(false);
  const [dimensions, setDimensions] = useState({ width: 1280, height: 720 });
  const [globeReady, setGlobeReady] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [weatherGrid, setWeatherGrid] = useState<WeatherGridResponse | null>(null);

  const weatherLayers = useWeatherStore((s) => s.layers);
  const weatherOpacity = useWeatherStore((s) => s.opacity);
  const radarHost = useWeatherStore((s) => s.radarHost);
  const radarFrames = useWeatherStore((s) => s.radarFrames);
  const radarFrameIndex = useWeatherStore((s) => s.radarFrameIndex);
  const isRadarPlaying = useWeatherStore((s) => s.isRadarPlaying);
  const cloudSource = useWeatherStore((s) => s.cloudSource);
  const tempMetric = useWeatherStore((s) => s.tempMetric);
  const owmAvailable = useWeatherStore((s) => s.owmAvailable);
  const setRadarMeta = useWeatherStore((s) => s.setRadarMeta);
  const stepRadarFrame = useWeatherStore((s) => s.stepRadarFrame);
  const setWeatherSourceStatus = useWeatherStore((s) => s.setWeatherSourceStatus);

  const layers = useGlobeStore((s) => s.layers);
  const populationMetric = useGlobeStore((s) => s.populationMetric);
  const populationMode = useGlobeStore((s) => s.populationMode);
  const airQualityMode = useGlobeStore((s) => s.airQualityMode);
  const minMagnitude = useGlobeStore((s) => s.minMagnitude);
  const lightingMode = useGlobeStore((s) => s.lightingMode);
  const showClouds = useGlobeStore((s) => s.showClouds);
  const showGraticules = useGlobeStore((s) => s.showGraticules);
  const enableTiledMap = useGlobeStore((s) => s.enableTiledMap);
  const autoRotate = useGlobeStore((s) => s.autoRotate);
  const layerDensity = useGlobeStore((s) => s.layerDensity);
  const selectedYear = useGlobeStore((s) => s.selectedYear);
  const camera = useGlobeStore((s) => s.camera);
  const flyTarget = useGlobeStore((s) => s.flyTarget);
  const selectedEntity = useGlobeStore((s) => s.selectedEntity);

  const setCamera = useGlobeStore((s) => s.setCamera);
  const setProjectionMode = useGlobeStore((s) => s.setProjectionMode);
  const clearFlyTarget = useGlobeStore((s) => s.clearFlyTarget);
  const stopAutoRotateOnInteract = useGlobeStore((s) => s.stopAutoRotateOnInteract);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const openWebcam = useGlobeStore((s) => s.openWebcam);

  const epidemicEnabled = useEpidemicStore((s) => s.isEnabled);
  const selectedDisease = useEpidemicStore((s) => s.selectedDisease);
  const selectedEpidemicIso = useEpidemicStore((s) => s.selectedCountryIso);
  const setSelectedEpidemicIso = useEpidemicStore((s) => s.setSelectedCountryIso);

  const customEarthMaterial = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const mat = createCinematicEarthMaterial();
    earthMatRef.current = mat;
    return mat;
  }, []);

  useEffect(() => {
    return () => {
      if (customEarthMaterial) {
        const u = customEarthMaterial.uniforms;
        (u.uDayMap?.value as THREE.Texture | undefined)?.dispose();
        (u.uNightMap?.value as THREE.Texture | undefined)?.dispose();
        (u.uWaterMap?.value as THREE.Texture | undefined)?.dispose();
        customEarthMaterial.dispose();
      }
      earthMatRef.current = null;
    };
  }, [customEarthMaterial]);

  // Guard against onGlobeReady firing synchronously before React finishes mounting
  useEffect(() => {
    isMountedRef.current = true;
    if (pendingGlobeReadyRef.current) {
      pendingGlobeReadyRef.current = false;
      setGlobeReady(true);
    }
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleGlobeReady = useCallback(() => {
    if (isMountedRef.current) {
      setGlobeReady(true);
    } else {
      pendingGlobeReadyRef.current = true;
    }
  }, []);

  useEffect(() => {
    const update = () =>
      setDimensions({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Setup camera, controls, clouds mesh on mount
  useEffect(() => {
    if (!globeReady || !globeRef.current) return;
    const g = globeRef.current;

    g.pointOfView({ lat: camera.lat, lng: camera.lng, altitude: camera.altitude }, 0);
    const controls = g.controls();
    if (controls) {
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 0.42;
    }

    const scene = g.scene();
    if (scene && !cloudMeshRef.current) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        EARTH_CLOUDS_TEX,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          const radius = g.getGlobeRadius() * 1.008;
          const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(radius, 64, 64),
            new THREE.MeshPhongMaterial({
              map: tex,
              transparent: true,
              opacity: 0.36,
              depthWrite: false,
            })
          );
          mesh.visible = showClouds;
          scene.add(mesh);
          cloudMeshRef.current = mesh;
        },
        undefined,
        () => {}
      );
    }

    let disposed = false;
    let rafId = 0;
    const animateClouds = () => {
      if (cloudMeshRef.current && cloudMeshRef.current.visible) {
        cloudMeshRef.current.rotation.y += 0.00022;
      }
      rafId = requestAnimationFrame(animateClouds);
    };
    rafId = requestAnimationFrame(animateClouds);

    // Create dedicated 3D weather overlay spheres, wind particles, and GPU InstancedMesh flights
    if (scene && !rainMeshRef.current) {
      const r = g.getGlobeRadius();
      const tempSphere = createWeatherOverlaySphere(r, 1.006, weatherOpacity * 0.72);
      const rainSphere = createWeatherOverlaySphere(r, 1.01, weatherOpacity);
      const satCloudSphere = createWeatherOverlaySphere(r, 1.014, weatherOpacity);
      const windLayer = new WindParticlesLayer(r, Math.min(0.95, weatherOpacity + 0.15));
      const flightsLayer = new FlightsInstancedLayer(r);

      scene.add(tempSphere);
      scene.add(rainSphere);
      scene.add(satCloudSphere);
      scene.add(windLayer.object);
      scene.add(flightsLayer.mesh);

      tempMeshRef.current = tempSphere;
      rainMeshRef.current = rainSphere;
      satCloudMeshRef.current = satCloudSphere;
      windLayerRef.current = windLayer;
      flightsLayerRef.current = flightsLayer;
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (zoomTimerRef.current) {
        clearTimeout(zoomTimerRef.current);
        zoomTimerRef.current = null;
      }
      if (cloudMeshRef.current) {
        scene?.remove(cloudMeshRef.current);
        cloudMeshRef.current.geometry.dispose();
        const cloudMat = cloudMeshRef.current.material as THREE.MeshPhongMaterial;
        cloudMat.map?.dispose();
        cloudMat.dispose();
        cloudMeshRef.current = null;
      }
      const cache = radarTexCacheRef.current;
      cache.forEach((tex) => tex.dispose());
      cache.clear();
      if (scene) {
        if (tempMeshRef.current) {
          scene.remove(tempMeshRef.current);
          tempMeshRef.current.geometry.dispose();
          tempMeshRef.current.material.map?.dispose();
          tempMeshRef.current.material.dispose();
          tempMeshRef.current = null;
        }
        if (rainMeshRef.current) {
          scene.remove(rainMeshRef.current);
          rainMeshRef.current.geometry.dispose();
          rainMeshRef.current.material.dispose();
          rainMeshRef.current = null;
        }
        if (satCloudMeshRef.current) {
          scene.remove(satCloudMeshRef.current);
          satCloudMeshRef.current.geometry.dispose();
          satCloudMeshRef.current.material.map?.dispose();
          satCloudMeshRef.current.material.dispose();
          satCloudMeshRef.current = null;
        }
        if (windLayerRef.current) {
          scene.remove(windLayerRef.current.object);
          windLayerRef.current.dispose();
          windLayerRef.current = null;
        }
        if (flightsLayerRef.current) {
          scene.remove(flightsLayerRef.current.mesh);
          flightsLayerRef.current.dispose();
          flightsLayerRef.current = null;
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globeReady]);

  // WebGL context-lost / restored recovery guard so GPU resets never leave a frozen black screen
  useEffect(() => {
    if (!globeReady || !globeRef.current) return;
    const canvas = globeRef.current.renderer()?.domElement;
    if (!canvas) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onRestored = () => {
      setWebglLost(false);
    };
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }, [globeReady]);

  // Keep latest camera altitude in a ref for zero-rebind Dead Reckoning RAF
  useEffect(() => {
    cameraAltRef.current = camera.altitude;
  }, [camera.altitude]);

  // Sync GPU InstancedMesh flights data & visibility (supports 10,000+ live aircraft)
  useEffect(() => {
    const fl = flightsLayerRef.current;
    if (!globeReady || !fl) return;
    fl.setVisible(layers.flights);
    if (layers.flights) {
      fl.setFlights(flights, layerDensity);
    }
  }, [globeReady, layers.flights, flights, layerDensity]);

  // Sync selected flight highlight on GPU InstancedMesh
  const selectedFlightId = selectedEntity?.type === 'flight' ? selectedEntity.data.id : null;
  useEffect(() => {
    flightsLayerRef.current?.setSelectedFlightId(selectedFlightId);
  }, [selectedFlightId]);

  // Dead Reckoning RAF loop for GPU InstancedMesh flights (stops completely when layer is off)
  useEffect(() => {
    const fl = flightsLayerRef.current;
    if (!globeReady || !fl || !layers.flights) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (document.visibilityState !== 'hidden') {
        fl.step(dt, cameraAltRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [globeReady, layers.flights]);

  // Sync shared weather opacity instantaneously across all 4 weather layers
  useEffect(() => {
    if (tempMeshRef.current) tempMeshRef.current.material.opacity = weatherOpacity * 0.72;
    if (rainMeshRef.current) rainMeshRef.current.material.opacity = weatherOpacity;
    if (satCloudMeshRef.current) satCloudMeshRef.current.material.opacity = weatherOpacity;
    if (windLayerRef.current) windLayerRef.current.setOpacity(Math.min(0.95, weatherOpacity + 0.15));
  }, [weatherOpacity, globeReady]);

  // Lazily fetch global wind/temp/pressure grid ONLY when windParticles or temperature is enabled
  useEffect(() => {
    if (!weatherLayers.windParticles && !weatherLayers.temperature) return;
    if (weatherGridRef.current) return;
    let cancelled = false;
    fetchWeatherGrid()
      .then((grid) => {
        if (cancelled) return;
        weatherGridRef.current = grid;
        setWeatherGrid(grid);
        windLayerRef.current?.setGrid(grid);
        setWeatherSourceStatus('windParticles', grid.source);
        setWeatherSourceStatus('temperature', grid.source);
      })
      .catch(() => {
        if (!cancelled) {
          setWeatherSourceStatus('windParticles', 'fallback');
          setWeatherSourceStatus('temperature', 'fallback');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [weatherLayers.windParticles, weatherLayers.temperature, setWeatherSourceStatus]);

  // 1) Weather Layer: RainViewer Radar metadata (10-min refresh, ONLY while enabled)
  useEffect(() => {
    if (!weatherLayers.rainRadar) {
      if (rainMeshRef.current) rainMeshRef.current.visible = false;
      return;
    }
    let cancelled = false;
    const loadMeta = async () => {
      try {
        const meta = await fetchRainViewerMetadata();
        if (!cancelled) setRadarMeta(meta.host, meta.past, meta.source);
      } catch {
        if (!cancelled) setWeatherSourceStatus('rainRadar', 'fallback');
      }
    };
    void loadMeta();
    const timer = setInterval(loadMeta, 10 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [weatherLayers.rainRadar, setRadarMeta, setWeatherSourceStatus]);

  // RainViewer animated playback timer (stops completely when paused or layer disabled)
  useEffect(() => {
    if (!weatherLayers.rainRadar || !isRadarPlaying || radarFrames.length <= 1) return;
    const timer = setInterval(stepRadarFrame, 950);
    return () => clearInterval(timer);
  }, [weatherLayers.rainRadar, isRadarPlaying, radarFrames.length, stepRadarFrame]);

  // RainViewer texture staging + next-frame preload (prevents flicker between frames)
  useEffect(() => {
    const mesh = rainMeshRef.current;
    if (!globeReady || !mesh) return;
    if (!weatherLayers.rainRadar) {
      mesh.visible = false;
      return;
    }

    const frame = radarFrames[radarFrameIndex];
    if (!frame) return;

    let cancelled = false;
    const cache = radarTexCacheRef.current;

    const loadFrameTex = async (framePath: string): Promise<THREE.CanvasTexture | null> => {
      const hit = cache.get(framePath);
      if (hit) return hit;
      const built = await buildMercatorTilesToEquirectTexture(
        (z, x, y) => buildRainViewerTileUrl(radarHost, framePath, z, x, y),
        2,
        1024,
        512
      );
      if (!built) return null;
      cache.set(framePath, built.texture);
      return built.texture;
    };

    void loadFrameTex(frame.path).then((tex) => {
      if (cancelled || !tex || !rainMeshRef.current) return;
      rainMeshRef.current.material.map = tex;
      rainMeshRef.current.material.needsUpdate = true;
      rainMeshRef.current.visible = true;

      // Pre-load next frame in the background for flicker-free playback
      if (radarFrames.length > 1) {
        const nextFrame = radarFrames[(radarFrameIndex + 1) % radarFrames.length];
        if (nextFrame && !cache.has(nextFrame.path)) {
          void loadFrameTex(nextFrame.path);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [globeReady, weatherLayers.rainRadar, radarHost, radarFrames, radarFrameIndex]);

  // 2) Weather Layer: Satellite Clouds (NASA GIBS / NOAA nowCOAST / Optional OWM)
  useEffect(() => {
    const mesh = satCloudMeshRef.current;
    if (!globeReady || !mesh) return;
    if (!weatherLayers.clouds) {
      mesh.visible = false;
      return;
    }

    let cancelled = false;
    const applyTex = (tex: THREE.Texture, src: 'live' | 'fallback') => {
      if (cancelled || !satCloudMeshRef.current) {
        tex.dispose();
        return;
      }
      satCloudMeshRef.current.material.map?.dispose();
      satCloudMeshRef.current.material.map = tex;
      satCloudMeshRef.current.material.needsUpdate = true;
      satCloudMeshRef.current.visible = true;
      setWeatherSourceStatus('clouds', src);
    };

    const loadClouds = async () => {
      if (cloudSource === 'owm' && owmAvailable) {
        const built = await buildMercatorTilesToEquirectTexture(
          (z, x, y) => buildOwmTileUrl('clouds_new', z, x, y),
          2,
          1024,
          512
        );
        if (built) {
          applyTex(built.texture, 'live');
          return;
        }
      }

      const primary = await loadEquirectImageTexture(getSatelliteCloudImageUrl(cloudSource));
      if (primary) {
        applyTex(primary, 'live');
        return;
      }

      const secondarySource = cloudSource === 'gibs' ? 'noaa' : 'gibs';
      const secondary = await loadEquirectImageTexture(getSatelliteCloudImageUrl(secondarySource));
      if (secondary) {
        applyTex(secondary, 'live');
        return;
      }

      applyTex(buildFallbackCloudsTexture(), 'fallback');
    };

    void loadClouds();
    return () => {
      cancelled = true;
    };
  }, [globeReady, weatherLayers.clouds, cloudSource, owmAvailable, setWeatherSourceStatus]);

  // 3) Weather Layer: GPU / Three.js Wind Particles (RAF runs ONLY when enabled)
  useEffect(() => {
    const layer = windLayerRef.current;
    if (!globeReady || !layer) return;
    layer.setVisible(weatherLayers.windParticles);
    if (!weatherLayers.windParticles) return;

    if (weatherGrid) layer.setGrid(weatherGrid);

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (document.visibilityState !== 'hidden') {
        layer.step(dt);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [globeReady, weatherLayers.windParticles, weatherGrid]);

  // 4) Weather Layer: Temperature / Pressure Overlay (OWM when configured, else Open-Meteo grid)
  useEffect(() => {
    const mesh = tempMeshRef.current;
    if (!globeReady || !mesh) return;
    if (!weatherLayers.temperature) {
      mesh.visible = false;
      return;
    }

    let cancelled = false;
    const applyTex = (tex: THREE.Texture) => {
      if (cancelled || !tempMeshRef.current) {
        tex.dispose();
        return;
      }
      tempMeshRef.current.material.map?.dispose();
      tempMeshRef.current.material.map = tex;
      tempMeshRef.current.material.needsUpdate = true;
      tempMeshRef.current.visible = true;
    };

    const loadTemp = async () => {
      if (owmAvailable) {
        const owmLayer = tempMetric === 'temp' ? 'temp_new' : 'pressure_new';
        const built = await buildMercatorTilesToEquirectTexture(
          (z, x, y) => buildOwmTileUrl(owmLayer, z, x, y),
          2,
          1024,
          512
        );
        if (built) {
          applyTex(built.texture);
          setWeatherSourceStatus('temperature', 'live');
          return;
        }
      }
      if (weatherGrid) {
        applyTex(buildGridScalarTexture(weatherGrid, tempMetric));
      }
    };

    void loadTemp();
    return () => {
      cancelled = true;
    };
  }, [globeReady, weatherLayers.temperature, tempMetric, weatherGrid, owmAvailable, setWeatherSourceStatus]);

  // Sync auto-rotate state
  useEffect(() => {
    const controls = globeRef.current?.controls();
    if (controls) {
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 0.42;
    }
  }, [autoRotate, globeReady]);

  // Sync decorative cloud visibility (auto-hides when live satellite clouds are active to prevent z-fighting)
  useEffect(() => {
    if (cloudMeshRef.current) {
      cloudMeshRef.current.visible = showClouds && !weatherLayers.clouds;
    }
  }, [showClouds, weatherLayers.clouds]);

  // Sync GLSL solar terminator uniform every 60s
  useEffect(() => {
    const apply = () => updateEarthSunUniforms(earthMatRef.current, lightingMode);
    apply();
    const timer = setInterval(apply, 60_000);
    return () => clearInterval(timer);
  }, [lightingMode]);

  // Fly-to animation consumer
  useEffect(() => {
    if (!flyTarget || !globeRef.current) return;
    globeRef.current.pointOfView(flyTarget, 850);
    setCamera(flyTarget);
    clearFlyTarget();
  }, [flyTarget, setCamera, clearFlyTarget]);

  const countryByIso3 = useMemo(
    () => new Map(countries.map((c) => [c.iso3, c])),
    [countries]
  );

  const epidemicByIso3 = useMemo(
    () => new Map((epidemicData?.countries ?? []).map((c) => [c.iso3, c])),
    [epidemicData]
  );

  const epidemicMaxVal = useMemo(
    () => Math.max(10, ...(epidemicData?.countries ?? []).map((c) => c.value)),
    [epidemicData]
  );

  const epidemicColorScale = useMemo(
    () => createEpidemicColorScale(epidemicData?.countries ?? [], selectedDisease),
    [epidemicData, selectedDisease]
  );

  const connectivityByIso3 = useMemo(
    () => new Map((connectivityData?.countries ?? []).map((c) => [c.iso3, c])),
    [connectivityData]
  );

  const connectivityColorScale = useMemo(() => createConnectivityColorScale(), []);

  const polygonsData = useMemo(() => {
    if (epidemicEnabled || layers.connectivity) return getWorldCountryFeatures();
    if (!layers.population || populationMode !== 'polygons') return [];
    return getWorldCountryFeatures();
  }, [epidemicEnabled, layers.connectivity, layers.population, populationMode]);

  const popColorScale = useMemo(
    () => createCountryColorScale(countries, populationMetric, selectedYear),
    [countries, populationMetric, selectedYear]
  );

  const heatmapData = useMemo(() => {
    const out: Array<{ points: Array<{ lat: number; lng: number; weight: number }> }> = [];
    const popPts = buildPopulationHeatmapPoints(
      countries,
      layers.population && populationMode === 'heatmap',
      populationMetric,
      selectedYear
    );
    if (popPts.length > 0) out.push({ points: popPts });

    const aqPts = buildAirQualityHeatPoints(airQuality, layers.airQuality, airQualityMode);
    if (aqPts.length > 0) out.push({ points: aqPts });

    const fwPts = buildForestHeatPoints(forestHotspots, layers.forestWatch, selectedYear);
    if (fwPts.length > 0) out.push({ points: fwPts });

    return out;
  }, [countries, layers.population, populationMode, populationMetric, selectedYear, airQuality, layers.airQuality, airQualityMode, forestHotspots, layers.forestWatch]);

  const hexBinPoints = useMemo(
    () => buildAirQualityHexPoints(airQuality, layers.airQuality, airQualityMode),
    [airQuality, layers.airQuality, airQualityMode]
  );

  const ringsData = useMemo(() => {
    const quakes = buildEarthquakeRings(earthquakes, layers.earthquakes, minMagnitude, layerDensity);
    const swaths = buildSatelliteSwaths(satellites, layers.iss);
    const epRings = buildEpidemicHotspotRings(epidemicData?.hotspots ?? [], epidemicEnabled);
    return [...quakes, ...swaths, ...epRings];
  }, [earthquakes, layers.earthquakes, minMagnitude, layerDensity, satellites, layers.iss, epidemicData, epidemicEnabled]);

  const selectedCableId = selectedEntity?.type === 'cable' ? selectedEntity.data.id : null;

  const arcsData = useMemo(() => {
    const flightArcs = buildFlightArcs(flights, layers.flights, selectedFlightId);
    const cyberArcs = buildCyberArcs(cyberThreats, layers.cyberThreats);
    return [
      ...flightArcs.map((a) => ({ kind: 'flight' as const, ...a })),
      ...cyberArcs.map((a) => ({ kind: 'cyber' as const, ...a })),
    ];
  }, [flights, layers.flights, selectedFlightId, cyberThreats, layers.cyberThreats]);

  const pathsData = useMemo(() => {
    const satPaths = buildSatellitePaths(satellites, layers.iss).map((p) => ({
      kind: 'sat' as const,
      ...p,
    }));
    const cablePaths = buildSubmarineCablePaths(cables, layers.submarineCables, selectedCableId).map((p) => ({
      kind: 'cable' as const,
      ...p,
    }));
    const auroraPaths = buildAuroraPaths(aurora, layers.aurora).map((p) => ({
      kind: 'aurora' as const,
      ...p,
    }));
    return [...satPaths, ...cablePaths, ...auroraPaths];
  }, [satellites, layers.iss, cables, layers.submarineCables, selectedCableId, aurora, layers.aurora]);

  // LOD-filtered city layer: far=capitals/megacities, mid=viewport top-30,
  // near=all viewport cities. Recomputed only when camera tier/center changes.
  const cityTier = cityLodTierForAltitude(camera.altitude);
  const visibleCities = useMemo(() => {
    if (cities.length === 0) return [];
    return selectCitiesForLod(cities, cityTier, {
      lat: camera.lat,
      lng: camera.lng,
      radiusDeg: visibleCapRadiusDeg(camera.altitude),
    });
  }, [cities, cityTier, camera.lat, camera.lng, camera.altitude]);

  const pointsData = useMemo(() => {
    const pts: Array<{
      kind: 'eq' | 'flight' | 'vessel' | 'port' | 'cableLanding' | 'city';
      id: string;
      lat: number;
      lng: number;
      altitude: number;
      radius: number;
      color: string;
      eq?: EarthquakeEvent;
      flight?: FlightTrack;
      vessel?: MaritimeVessel;
      port?: MaritimePort;
      cable?: SubmarineCable;
      city?: CityInfo;
      label?: string;
    }> = [];

    for (const c of visibleCities) {
      pts.push({
        kind: 'city',
        id: `city-${c.id}`,
        lat: c.lat,
        lng: c.lng,
        altitude: 0.009,
        radius: c.isCapital ? 0.5 : c.rank <= 5 ? 0.4 : 0.3,
        color: c.isCapital ? '#fbbf24' : '#38bdf8',
        city: c,
      });
    }

    if (layers.earthquakes) {
      const filtered = earthquakes.filter((e) => e.mag >= minMagnitude);
      const cap = Math.max(20, Math.round(filtered.length * layerDensity));
      for (const eq of filtered.slice(0, cap)) {
        pts.push({
          kind: 'eq',
          id: eq.id,
          lat: eq.lat,
          lng: eq.lng,
          altitude: 0.014,
          radius: Math.max(0.22, eq.mag * 0.11),
          color: getMagnitudeColor(eq.mag),
          eq,
        });
      }
    }

    // Flights are rendered via GPU THREE.InstancedMesh (1 draw call for 10,000+ aircraft)
    // so pointsData stays free of flight dots.

    for (const v of buildMaritimeVessels(vessels, layers.maritime)) {
      pts.push({
        kind: 'vessel',
        id: v.id,
        lat: v.lat,
        lng: v.lng,
        altitude: 0.012,
        radius: 0.34,
        color: '#2dd4bf',
        vessel: v,
      });
    }

    for (const p of buildMaritimePorts(ports, layers.maritime)) {
      pts.push({
        kind: 'port',
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        altitude: 0.01,
        radius: 0.42,
        color: '#fbbf24',
        port: p,
      });
    }

    if (layers.submarineCables) {
      for (const c of cables) {
        for (const lp of c.landingPoints) {
          pts.push({
            kind: 'cableLanding',
            id: `${c.id}-${lp.city}`,
            lat: lp.lat,
            lng: lp.lng,
            altitude: 0.01,
            radius: 0.22,
            color: c.color,
            cable: c,
            label: `${lp.city} (${c.name})`,
          });
        }
      }
    }

    return pts;
  }, [earthquakes, layers.earthquakes, minMagnitude, layerDensity, vessels, ports, layers.maritime, cables, layers.submarineCables, visibleCities]);

  const htmlMarkers = useMemo(() => {
    const raw: RawHtmlMarker[] = [];

    for (const ev of buildEonetMarkers(eonetEvents, layers.eonet, layerDensity)) {
      const st = getEonetCategoryStyle(ev.category);
      raw.push({
        kind: 'eonet',
        id: ev.id,
        lat: ev.lat,
        lng: ev.lng,
        altitude: 0.028,
        color: st.color,
        label: `${ev.categoryLabelTr}: ${ev.title}`,
        eonet: ev,
      });
    }

    for (const f of buildForestMarkers(forestHotspots, layers.forestWatch)) {
      raw.push({
        kind: 'forest',
        id: f.id,
        lat: f.lat,
        lng: f.lng,
        altitude: 0.024,
        color: '#f97316',
        label: f.region,
        forest: f,
      });
    }

    for (const z of buildElectricityMarkers(electricityZones, layers.electricity)) {
      raw.push({
        kind: 'electricity',
        id: z.zone,
        lat: z.lat,
        lng: z.lng,
        altitude: 0.026,
        color: getCarbonIntensityColor(z.carbonIntensity),
        label: `${z.countryName}: ${z.carbonIntensity} gCO₂/kWh`,
        electricity: z,
      });
    }

    if (layers.iss) {
      for (const sat of satellites) {
        raw.push({
          kind: 'iss',
          id: sat.id,
          lat: sat.lat,
          lng: sat.lng,
          altitude: Math.min(0.19, 0.08 + (sat.altitudeKm - 380) / 3800),
          color: sat.color,
          label: sat.name,
          satellite: sat,
        });
      }
    }

    for (const item of buildNewsMarkers(news, layers.news)) {
      raw.push({
        kind: 'news',
        id: item.id,
        lat: item.lat,
        lng: item.lng,
        altitude: 0.032,
        color: getNewsCategoryColor(item.category, item.tone),
        label: item.title,
        news: item,
      });
    }

    for (const cam of buildWebcamMarkers(cameras, layers.webcams, camera.altitude)) {
      raw.push({
        kind: 'webcam',
        id: cam.id,
        lat: cam.lat,
        lng: cam.lng,
        altitude: 0.048,
        color: '#f43f5e',
        label: `${cam.city} Canlı Kamera`,
        webcam: cam,
      });
    }

    for (const h of buildEpidemicHotspotMarkers(epidemicData?.hotspots ?? [], epidemicEnabled)) {
      const dm = DISEASE_VISUAL_META[h.disease];
      raw.push({
        kind: 'epidemic',
        id: h.id,
        lat: h.lat,
        lng: h.lng,
        altitude: 0.036,
        color: dm.accentHex,
        label: `${dm.shortTr}: ${h.title}`,
        epidemicHotspot: h,
      });
    }

    // Near-tier city name labels (capitals + top-ranked cities only, capped)
    if (cityTier === 'near') {
      for (const c of visibleCities
        .filter((c) => c.isCapital || c.rank <= 10)
        .slice(0, 40)) {
        raw.push({
          kind: 'city',
          id: `citylbl-${c.id}`,
          lat: c.lat,
          lng: c.lng,
          altitude: 0.055,
          color: c.isCapital ? '#fbbf24' : '#7dd3fc',
          label: c.name,
          city: c,
        });
      }
    }

    return clusterHtmlMarkers(raw, camera.altitude);
  }, [eonetEvents, layers.eonet, layerDensity, forestHotspots, layers.forestWatch, electricityZones, layers.electricity, satellites, layers.iss, news, layers.news, cameras, layers.webcams, camera.altitude, epidemicData, epidemicEnabled, cityTier, visibleCities]);

  const useTilesNow = enableTiledMap && camera.altitude < 0.62;

  const handleZoom = (pov: { lat: number; lng: number; altitude: number }) => {
    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      setCamera({
        lat: Number(pov.lat.toFixed(2)),
        lng: Number(pov.lng.toFixed(2)),
        altitude: Number(pov.altitude.toFixed(2)),
      });
    }, 120);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stopAutoRotateOnInteract();
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start || !layers.flights || !flightsLayerRef.current || !globeRef.current) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return;

    const cam = globeRef.current.camera();
    if (!cam) return;
    const ndc = new THREE.Vector2(
      (e.clientX / dimensions.width) * 2 - 1,
      -(e.clientY / dimensions.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, cam);
    const picked = flightsLayerRef.current.pickFlight(raycaster);
    if (picked) {
      // Uzak yarımküredeki (küre tarafından örtülü) uçakları tıklamayla seçme
      if (isPointVisibleFromCamera(picked.lat, picked.lng, 1.04, cam.position)) {
        lastFlightPickAtRef.current = performance.now();
        selectEntity({ type: 'flight', data: picked });
      }
    }
  };

  const selectedCountryIso3 =
    selectedEntity?.type === 'country' ? selectedEntity.data.iso3 : null;

  // Stabilize polygon accessors with useCallback so react-kapsule does NOT rebuild
  // all 177 country conic geometries on camera updates or unrelated state renders.
  const polygonCapColor = useCallback(
    (d: object) => {
      const f = d as CountryPolygonFeature;
      if (epidemicEnabled) {
        const ep = epidemicByIso3.get(f.properties.iso3);
        return ep ? epidemicColorScale(ep.value) : 'rgba(15, 23, 42, 0.32)';
      }
      if (layers.connectivity) {
        const conn = connectivityByIso3.get(f.properties.iso3);
        return conn ? connectivityColorScale(conn.downloadMbps) : 'rgba(15, 23, 42, 0.34)';
      }
      const stat = countryByIso3.get(f.properties.iso3);
      const val = stat ? getCountryMetricValue(stat, populationMetric, selectedYear) : null;
      return val != null ? popColorScale(val) : 'rgba(15, 23, 42, 0.35)';
    },
    [
      epidemicEnabled,
      epidemicByIso3,
      epidemicColorScale,
      layers.connectivity,
      connectivityByIso3,
      connectivityColorScale,
      countryByIso3,
      populationMetric,
      selectedYear,
      popColorScale,
    ]
  );

  const polygonSideColor = useCallback(
    () =>
      epidemicEnabled
        ? 'rgba(244, 63, 94, 0.16)'
        : layers.connectivity
        ? 'rgba(16, 185, 129, 0.18)'
        : 'rgba(6, 182, 212, 0.14)',
    [epidemicEnabled, layers.connectivity]
  );

  const polygonStrokeColor = useCallback(
    (d: object) => {
      const f = d as CountryPolygonFeature;
      if (epidemicEnabled && selectedEpidemicIso === f.properties.iso3) {
        return '#fbbf24';
      }
      return selectedCountryIso3 === f.properties.iso3
        ? '#fbbf24'
        : 'rgba(255, 255, 255, 0.12)';
    },
    [epidemicEnabled, selectedEpidemicIso, selectedCountryIso3]
  );

  const polygonAltitude = useCallback(
    (d: object) => {
      const f = d as CountryPolygonFeature;
      if (epidemicEnabled) {
        return getEpidemicAltitude(epidemicByIso3.get(f.properties.iso3), epidemicMaxVal);
      }
      if (layers.connectivity) {
        return getConnectivityAltitude(connectivityByIso3.get(f.properties.iso3));
      }
      const stat = countryByIso3.get(f.properties.iso3);
      if (!stat) return 0.004;
      const val = getCountryMetricValue(stat, populationMetric, selectedYear);
      if (val == null) return 0.004;
      if (populationMetric === 'lifeExp') return Math.max(0.006, ((val - 48) / 40) * 0.045);
      if (populationMetric === 'gdpUsd') return Math.min(0.075, 0.006 + Math.sqrt(val / 3e13) * 0.055);
      if (populationMetric === 'inflation') return Math.min(0.07, 0.006 + Math.sqrt(Math.max(0, val) / 120) * 0.055);
      if (populationMetric === 'carbonIntensity') return Math.min(0.065, 0.006 + (val / 750) * 0.048);
      return Math.min(0.075, 0.006 + Math.sqrt(val / 1.5e9) * 0.052);
    },
    [
      epidemicEnabled,
      epidemicByIso3,
      epidemicMaxVal,
      layers.connectivity,
      connectivityByIso3,
      countryByIso3,
      populationMetric,
      selectedYear,
    ]
  );

  const polygonLabel = useCallback(
    (d: object) => {
      const f = d as CountryPolygonFeature;
      if (epidemicEnabled) {
        const ep = epidemicByIso3.get(f.properties.iso3);
        const dm = DISEASE_VISUAL_META[selectedDisease];
        const title = ep?.nameTr ?? countryByIso3.get(f.properties.iso3)?.nameTr ?? f.properties.name;
        const info = ep
          ? `${dm.shortTr}: ${ep.value.toLocaleString('tr-TR')} ${ep.unitLabel} • Risk: ${ep.riskLevel.toUpperCase()}`
          : `${dm.shortTr}: Düşük / Bildirim yok`;
        return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid ${dm.accentHex}88;font-size:12px;color:#f1f5f9;"><b>${dm.icon} ${escapeHtml(title)}</b><div style="color:${dm.accentHex};font-size:11px;margin-top:2px;">${escapeHtml(info)}</div></div>`;
      }
      if (layers.connectivity) {
        const conn = connectivityByIso3.get(f.properties.iso3);
        const title = conn?.countryNameTr ?? countryByIso3.get(f.properties.iso3)?.nameTr ?? f.properties.name;
        const info = getConnectivityLabel(conn);
        return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid rgba(16,185,129,0.55);font-size:12px;color:#f1f5f9;"><b>📶 ${escapeHtml(title)}</b><div style="color:#6ee7b7;font-size:11px;margin-top:2px;">${escapeHtml(info)}</div></div>`;
      }
      const stat = countryByIso3.get(f.properties.iso3);
      const title = stat?.nameTr ?? f.properties.name;
      const metricTxt = stat
        ? getCountryMetricLabel(stat, populationMetric, selectedYear)
        : 'Veri yok';
      return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid rgba(6,182,212,0.4);font-size:12px;color:#f1f5f9;"><b>${escapeHtml(title)}</b><div style="color:#67e8f9;font-size:11px;margin-top:2px;">${escapeHtml(metricTxt)}</div></div>`;
    },
    [
      epidemicEnabled,
      epidemicByIso3,
      selectedDisease,
      layers.connectivity,
      connectivityByIso3,
      countryByIso3,
      populationMetric,
      selectedYear,
    ]
  );

  return (
    <div
      className="fixed inset-0 h-screen w-screen bg-[#030712]"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/90 p-6 backdrop-blur-md">
          <div className="glass-hud max-w-md rounded-2xl border border-amber-400/40 p-6 text-center">
            <h3 className="text-base font-bold text-white">WebGL GPU Bağlantısı Kesildi</h3>
            <p className="mt-1.5 text-xs text-slate-300">
              Tarayıcı grafik bağlamı geçici olarak sıfırlandı. Kesintisiz devam etmek için 2D Düz
              Harita moduna geçebilir veya 3D sahneyi yenileyebilirsiniz.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setProjectionMode('2d')}
                className="rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30"
              >
                2D Düz Haritaya Geç
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                3D Sahneyi Yenile
              </button>
            </div>
          </div>
        </div>
      )}
      <Globe
        ref={globeRef}
        width={dimensions.width}
        height={dimensions.height}
        globeMaterial={customEarthMaterial}
        globeTileEngineUrl={useTilesNow ? KEYLESS_IMAGERY_TILE_FN : undefined}
        bumpImageUrl={EARTH_BUMP_TEX}
        backgroundImageUrl={NIGHT_SKY_TEX}
        backgroundColor="#030712"
        atmosphereColor="#06b6d4"
        atmosphereAltitude={0.21}
        showGraticules={showGraticules}
        onGlobeReady={handleGlobeReady}
        onGlobeClick={({ lat, lng }: { lat: number; lng: number }) => {
          // Uçak tıklamasıyla aynı anda tetiklenen yüzey tıklaması uçuş seçimini ezmesin
          if (performance.now() - lastFlightPickAtRef.current < 600) return;
          void fetchPointWeather(lat, lng)
            .then((data) => {
              if (isMountedRef.current) selectEntity({ type: 'weatherPoint', data });
            })
            .catch(() => {});
        }}
        onZoom={handleZoom}
        /* Rings: Earthquakes + Satellite Sensor Swaths */
        ringsData={ringsData}
        ringLat="lat"
        ringLng="lng"
        ringMaxRadius="maxR"
        ringPropagationSpeed="propagationSpeed"
        ringRepeatPeriod="repeatPeriod"
        ringColor={(d: object) => (d as { color: string }).color}
        /* Polygons: Elevated Country Choropleth (Epidemic Priority or Time-Lapse Population) */
        polygonsData={polygonsData}
        polygonCapColor={polygonCapColor}
        polygonSideColor={polygonSideColor}
        polygonStrokeColor={polygonStrokeColor}
        polygonAltitude={polygonAltitude}
        polygonLabel={polygonLabel}
        onPolygonClick={(d: object) => {
          const f = d as CountryPolygonFeature;
          const focusCountryCamera = (lat: number, lng: number) => {
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
            const target = {
              lat,
              lng,
              altitude: Math.min(camera.altitude, 1.35),
            };
            globeRef.current?.pointOfView(target, 800);
            setCamera(target);
          };

          if (epidemicEnabled) {
            setSelectedEpidemicIso(f.properties.iso3 || null);
            const ep = epidemicByIso3.get(f.properties.iso3);
            if (ep) {
              selectEntity({ type: 'epidemicCountry', data: ep });
              focusCountryCamera(ep.lat, ep.lng);
            } else {
              const fallbackCountry = countryByIso3.get(f.properties.iso3);
              const dm = DISEASE_VISUAL_META[selectedDisease];
              selectEntity({
                type: 'epidemicCountry',
                data: {
                  iso3: f.properties.iso3 || 'N/A',
                  nameTr: fallbackCountry?.nameTr ?? f.properties.name,
                  lat: fallbackCountry?.lat ?? 0,
                  lng: fallbackCountry?.lng ?? 0,
                  disease: selectedDisease,
                  value: 0,
                  deaths: 0,
                  incidencePer100k: 0,
                  year: 2025,
                  riskLevel: 'dusuk',
                  unitLabel: epidemicData?.unitLabel ?? dm.unitTr,
                  sourceLabel: 'WHO GHO (Düşük / Bildirim Yok)',
                },
              });
              if (fallbackCountry) focusCountryCamera(fallbackCountry.lat, fallbackCountry.lng);
            }
            return;
          }
          const stat = countryByIso3.get(f.properties.iso3);
          if (stat) {
            selectEntity({ type: 'country', data: stat });
            focusCountryCamera(stat.lat, stat.lng);
          }
        }}
        /* Heatmaps: Population / Air Quality / Forest Watch */
        heatmapsData={heatmapData}
        heatmapPoints="points"
        heatmapPointLat="lat"
        heatmapPointLng="lng"
        heatmapPointWeight="weight"
        heatmapBandwidth={4.5}
        heatmapTopAltitude={0.14}
        /* Hex Bins: Air Quality 3D Prisms */
        hexBinPointsData={hexBinPoints}
        hexBinPointLat="lat"
        hexBinPointLng="lng"
        hexBinPointWeight="pm25"
        hexBinResolution={4}
        hexAltitude={(d: object) => Math.min(0.28, 0.02 + (d as { sumWeight: number }).sumWeight / 350)}
        hexTopColor={(d: object) => {
          const bin = d as { sumWeight: number; points: AirQualityPoint[] };
          const meanPm25 = bin.points.length > 0 ? bin.sumWeight / bin.points.length : 0;
          return getAirQualityColor(meanPm25);
        }}
        hexSideColor={(d: object) => {
          const bin = d as { sumWeight: number; points: AirQualityPoint[] };
          const meanPm25 = bin.points.length > 0 ? bin.sumWeight / bin.points.length : 0;
          return getAirQualityColor(meanPm25);
        }}
        hexLabel={(d: object) => {
          const pts = (d as { points: AirQualityPoint[] }).points;
          const city = pts.reduce<AirQualityPoint | undefined>((worst, p) => (!worst || p.pm25 > worst.pm25 ? p : worst), undefined);
          if (!city) return '';
          return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid ${getAirQualityColor(city.pm25)};font-size:12px;color:#f1f5f9;"><b>${escapeHtml(city.city)}</b><div style="font-size:11px;">PM2.5: ${city.pm25.toFixed(1)} µg/m³ • AQI: ${city.aqiScore}</div></div>`;
        }}
        onHexClick={(d: object) => {
          const pts = (d as { points: AirQualityPoint[] }).points;
          const city = pts.reduce<AirQualityPoint | undefined>((worst, p) => (!worst || p.pm25 > worst.pm25 ? p : worst), undefined);
          if (city) selectEntity({ type: 'airQuality', data: city });
        }}
        /* Points: Earthquakes, Flights, Vessels, Ports, Cable Landings */
        pointsData={pointsData}
        pointLat="lat"
        pointLng="lng"
        pointAltitude="altitude"
        pointRadius="radius"
        pointColor="color"
        pointLabel={(d: object) => {
          const p = d as (typeof pointsData)[number];
          if (p.kind === 'eq' && p.eq) {
            return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid ${p.color};font-size:12px;color:#f1f5f9;"><b>M ${p.eq.mag.toFixed(1)} Deprem</b><div style="font-size:11px;color:#cbd5e1;">${escapeHtml(p.eq.place)}</div></div>`;
          }
          if (p.kind === 'flight' && p.flight) {
            return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid #38bdf8;font-size:12px;color:#f1f5f9;"><b>✈ ${escapeHtml(p.flight.callsign)}</b><div style="color:#38bdf8;font-size:11px;">${escapeHtml(p.flight.origin)} → ${escapeHtml(p.flight.destination)}</div></div>`;
          }
          if (p.kind === 'vessel' && p.vessel) {
            return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid #2dd4bf;font-size:12px;color:#f1f5f9;"><b>🚢 ${escapeHtml(p.vessel.name)}</b><div style="color:#2dd4bf;font-size:11px;">${escapeHtml(p.vessel.originPort)} → ${escapeHtml(p.vessel.destPort)}</div></div>`;
          }
          if (p.kind === 'port' && p.port) {
            return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid #fbbf24;font-size:12px;color:#f1f5f9;"><b>⚓ ${escapeHtml(p.port.name)}</b><div style="font-size:11px;">${p.port.annualTeuM}M TEU/yıl</div></div>`;
          }
          if (p.kind === 'cableLanding') {
            return `<div style="padding:5px 8px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid ${p.color};font-size:11px;color:#f1f5f9;">${escapeHtml(p.label)}</div>`;
          }
          if (p.kind === 'city' && p.city) {
            const c = p.city;
            return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid ${p.color};font-size:12px;color:#f1f5f9;"><b>🏙 ${escapeHtml(c.name)}</b><div style="font-size:11px;color:#bae6fd;">Nüfus: ${formatCityPopulation(c.population)}</div></div>`;
          }
          return '';
        }}
        onPointClick={(d: object) => {
          const p = d as (typeof pointsData)[number];
          if (p.kind === 'city' && p.city) {
            selectEntity({ type: 'city', data: p.city });
            globeRef.current?.pointOfView(
              { lat: p.city.lat, lng: p.city.lng, altitude: 0.38 },
              800
            );
          } else if (p.kind === 'eq' && p.eq) {
            selectEntity({ type: 'earthquake', data: p.eq });
            globeRef.current?.pointOfView({ lat: p.lat, lng: p.lng, altitude: 0.9 }, 750);
          } else if (p.kind === 'flight' && p.flight) {
            selectEntity({ type: 'flight', data: p.flight });
          } else if (p.kind === 'vessel' && p.vessel) {
            selectEntity({ type: 'vessel', data: p.vessel });
          } else if (p.kind === 'port' && p.port) {
            selectEntity({ type: 'port', data: p.port });
          } else if (p.kind === 'cableLanding' && p.cable) {
            selectEntity({ type: 'cable', data: p.cable });
          }
        }}
        /* Arcs: Flights + Cyber Attack Beams */
        arcsData={arcsData}
        arcStartLat="startLat"
        arcStartLng="startLng"
        arcEndLat="endLat"
        arcEndLng="endLng"
        arcColor={(d: object) => (d as FlightArc | CyberArcDatum).color}
        arcDashLength={0.45}
        arcDashGap={0.22}
        arcDashAnimateTime={(d: object) => ((d as { kind: string }).kind === 'cyber' ? 1400 : 2600)}
        arcStroke={(d: object) => ((d as { kind: string; stroke?: number }).kind === 'cyber' ? (d as CyberArcDatum).stroke : 0.45)}
        onArcClick={(d: object) => {
          const arc = d as { kind: string; threat?: CyberThreatArc };
          if (arc.kind === 'cyber' && arc.threat) {
            selectEntity({ type: 'cyber', data: arc.threat });
          }
        }}
        /* Paths: Satellite Orbits + Submarine Fiber Cables + Aurora Ovals */
        pathsData={pathsData}
        pathPoints="points"
        pathPointLat="lat"
        pathPointLng="lng"
        pathPointAlt="alt"
        pathColor={(d: object) => (d as SatelliteOrbitPathDatum | CablePathDatum | AuroraRingPath).color}
        pathStroke={(d: object) => (d as { stroke: number }).stroke}
        pathDashLength={(d: object) => ((d as { kind: string }).kind === 'cable' ? 1 : 0.22)}
        pathDashGap={(d: object) => ((d as { kind: string }).kind === 'cable' ? 0 : 0.08)}
        pathDashAnimateTime={(d: object) => ((d as { kind: string }).kind === 'cable' ? 0 : 7500)}
        pathLabel={(d: object) => {
          const p = d as { kind: string; cable?: SubmarineCable };
          if (p.kind === 'cable' && p.cable) {
            return `<div style="padding:6px 10px;border-radius:8px;background:rgba(6,10,20,0.92);border:1px solid ${p.cable.color};font-size:12px;color:#f1f5f9;"><b>🔌 ${escapeHtml(p.cable.name)}</b><div style="font-size:11px;color:#cbd5e1;">${p.cable.lengthKm.toLocaleString('tr-TR')} km • ${p.cable.capacityTbps} Tbps</div></div>`;
          }
          return '';
        }}
        onPathClick={(d: object) => {
          const p = d as { kind: string; cable?: SubmarineCable };
          if (p.kind === 'cable' && p.cable) {
            selectEntity({ type: 'cable', data: p.cable });
          } else if (p.kind === 'aurora' && aurora) {
            selectEntity({ type: 'aurora', data: aurora });
          }
        }}
        /* HTML Markers with Proximity Clustering */
        htmlElementsData={htmlMarkers}
        htmlLat="lat"
        htmlLng="lng"
        htmlAltitude="altitude"
        htmlElement={(d: object) => {
          const entry = d as (typeof htmlMarkers)[number];
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'globe-html-marker';
          el.title = entry.label;

          if (entry.isCluster) {
            el.innerHTML = `<span style="display:flex;align-items:center;justify-content:center;padding:4px 8px;border-radius:999px;background:rgba(6,182,212,0.28);border:1.5px solid #22d3ee;color:#ecfeff;font-size:10px;font-weight:800;font-family:monospace;box-shadow:0 0 14px rgba(6,182,212,0.5);">+${entry.members.length}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              globeRef.current?.pointOfView(
                { lat: entry.lat, lng: entry.lng, altitude: Math.max(0.55, camera.altitude * 0.48) },
                700
              );
            };
            return el;
          }

          const item = entry.members[0]!;
          if (item.kind === 'eonet' && item.eonet) {
            const st = getEonetCategoryStyle(item.eonet.category);
            el.innerHTML = `<span style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:999px;background:rgba(6,10,20,0.9);border:1.5px solid ${st.color};font-size:12px;box-shadow:0 0 12px ${st.color}66;">${st.icon}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              selectEntity({ type: 'eonet', data: item.eonet! });
              globeRef.current?.pointOfView({ lat: item.lat, lng: item.lng, altitude: 1.0 }, 700);
            };
          } else if (item.kind === 'forest' && item.forest) {
            el.innerHTML = `<span style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:999px;background:rgba(239,68,68,0.24);border:1.5px solid #ef4444;font-size:12px;box-shadow:0 0 12px rgba(249,115,22,0.65);">🔥</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              selectEntity({ type: 'forest', data: item.forest! });
            };
          } else if (item.kind === 'electricity' && item.electricity) {
            el.innerHTML = `<span style="display:flex;align-items:center;gap:3px;padding:2px 6px;border-radius:999px;background:rgba(6,10,20,0.9);border:1.5px solid ${item.color};color:#f1f5f9;font-size:9px;font-weight:700;font-family:monospace;">⚡${item.electricity.carbonIntensity}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              selectEntity({ type: 'electricity', data: item.electricity! });
            };
          } else if (item.kind === 'iss' && item.satellite) {
            const shortName = item.satellite.category === 'ISS' ? 'ISS' : item.satellite.name.split(' ')[0];
            el.innerHTML = `<span style="display:flex;align-items:center;gap:3px;padding:2px 7px;border-radius:999px;background:rgba(6,10,20,0.9);border:1.5px solid ${item.color};color:#ecfeff;font-size:9px;font-weight:800;font-family:monospace;box-shadow:0 0 12px ${item.color}88;white-space:nowrap;">🛰 ${escapeHtml(shortName)}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              selectEntity({ type: 'satellite', data: item.satellite! });
              globeRef.current?.pointOfView({ lat: item.lat, lng: item.lng, altitude: 1.3 }, 700);
            };
          } else if (item.kind === 'news' && item.news) {
            el.innerHTML = `<span style="display:flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;background:rgba(6,10,20,0.92);border:1px solid ${item.color};color:#f1f5f9;font-size:10px;font-weight:600;white-space:nowrap;">📰 ${escapeHtml(item.news.countryName)}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              selectEntity({ type: 'news', data: item.news! });
            };
          } else if (item.kind === 'webcam' && item.webcam) {
            el.innerHTML = `<span style="display:flex;align-items:center;gap:3px;padding:3px 8px;border-radius:999px;background:rgba(244,63,94,0.24);border:1px solid #f43f5e;color:#ffe4e6;font-size:10px;font-weight:700;white-space:nowrap;">📹 ${escapeHtml(item.webcam.city)}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              openWebcam(item.webcam!);
            };
          } else if (item.kind === 'epidemic' && item.epidemicHotspot) {
            const h = item.epidemicHotspot;
            const dm = DISEASE_VISUAL_META[h.disease];
            el.innerHTML = `<span style="display:flex;align-items:center;gap:3px;padding:3px 8px;border-radius:999px;background:rgba(15,10,24,0.94);border:1.5px solid ${dm.accentHex};color:#fff;font-size:10px;font-weight:700;box-shadow:0 0 16px ${dm.accentHex}88;white-space:nowrap;">⚕️ ${dm.icon} ${escapeHtml(h.countryName)}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              setSelectedEpidemicIso(h.countryIso3);
              selectEntity({ type: 'epidemicHotspot', data: h });
              globeRef.current?.pointOfView({ lat: h.lat, lng: h.lng, altitude: 1.05 }, 750);
            };
          } else if (item.kind === 'city' && item.city) {
            const c = item.city;
            el.innerHTML = `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(6,10,20,0.88);border:1px solid ${item.color};color:#f8fafc;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 0 10px rgba(56,189,248,0.35);">${escapeHtml(c.name)}</span>`;
            el.onclick = (e) => {
              e.stopPropagation();
              selectEntity({ type: 'city', data: c });
              globeRef.current?.pointOfView(
                { lat: c.lat, lng: c.lng, altitude: 0.38 },
                700
              );
            };
          }

          return el;
        }}
      />

      <div className="globe-vignette fixed inset-0 z-10" />
    </div>
  );
}
