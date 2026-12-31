export type LayerId =
  | 'earthquakes'
  | 'eonet'
  | 'forestWatch'
  | 'airQuality'
  | 'electricity'
  | 'aurora'
  | 'population'
  | 'demography'
  | 'flights'
  | 'maritime'
  | 'iss'
  | 'submarineCables'
  | 'cyberThreats'
  | 'connectivity'
  | 'news'
  | 'webcams';

export type LayerSourceMode = 'live' | 'cache' | 'fallback';

export type ProjectionMode = '3d' | '2d';

export type EarthquakeFeed =
  | 'significant_hour'
  | 'significant_day'
  | 'significant_week'
  | 'significant_month'
  | '4.5_hour'
  | '4.5_day'
  | '4.5_week'
  | '4.5_month'
  | '2.5_hour'
  | '2.5_day'
  | '2.5_week'
  | '2.5_month'
  | '1.0_hour'
  | '1.0_day'
  | '1.0_week'
  | '1.0_month'
  | 'all_hour'
  | 'all_day'
  | 'all_week'
  | 'all_month';

export type PopulationMetric =
  | 'population'
  | 'lifeExp'
  | 'gdpUsd'
  | 'inflation'
  | 'carbonIntensity';

export type PopulationRenderMode = 'polygons' | 'heatmap';

export type AirQualityRenderMode = 'hexbin' | 'heatmap';

export type GlobeLightingMode = 'solar' | 'night' | 'day';

export interface CameraState {
  lat: number;
  lng: number;
  altitude: number;
}

export interface EarthquakeEvent {
  id: string;
  title: string;
  place: string;
  mag: number;
  magType?: string | null;
  depthKm: number;
  lat: number;
  lng: number;
  time: number;
  updated?: number | null;
  tz?: number | null;
  felt?: number | null;
  cdi?: number | null;
  mmi?: number | null;
  alert?: 'green' | 'yellow' | 'orange' | 'red' | null;
  status?: string | null;
  tsunami?: boolean;
  sig?: number | null;
  net?: string | null;
  nst?: number | null;
  dmin?: number | null;
  rms?: number | null;
  gap?: number | null;
  url: string;
}

export interface EonetEvent {
  id: string;
  title: string;
  category: 'wildfires' | 'severeStorms' | 'volcanoes' | 'seaLakeIce' | 'other';
  categoryLabelTr: string;
  lat: number;
  lng: number;
  date: string;
  sourceUrl: string;
}

export interface ForestHotspot {
  id: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
  lossHa: number;
  fireConfidence: number;
  baseYear: number;
}

export interface AirQualityPoint {
  id: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  pm25: number;
  no2: number;
  ozone: number;
  uvIndex: number;
  aqiScore: number;
}

export interface ElectricityZoneStat {
  zone: string;
  countryIso3: string;
  countryName: string;
  lat: number;
  lng: number;
  carbonIntensity: number; // gCO2eq/kWh
  renewablePct: number;
  fossilPct: number;
}

export interface AuroraForecast {
  kpIndex: number;
  stormLevelTr: string;
  solarWindKms: number;
  updatedAt: string;
  northOvalLat: number;
  southOvalLat: number;
  source: LayerSourceMode;
}

export interface CountryYearlyStat {
  year: number;
  population?: number;
  gdpUsd?: number;
  lifeExp?: number;
  inflationPct?: number;
}

export interface CountryMacroStat {
  iso3: string;
  isoNumeric: string;
  nameTr: string;
  region: string;
  population: number;
  popYear: number;
  birthRate: number;
  deathRate: number;
  lifeExp: number;
  whoLifeExp: number | null;
  gdpUsd: number | null;
  inflationPct: number | null;
  carbonIntensity: number | null;
  renewablePct: number | null;
  lat: number;
  lng: number;
  /** World Bank yıllık serileri (1990–2026 aralığında yalnızca dolu göstergeler) */
  yearly?: CountryYearlyStat[];
}

export type FlightCategory =
  | 'commercial'
  | 'cargo'
  | 'private'
  | 'military'
  | 'helicopter';

export interface FlightTrack {
  id: string;
  icao24?: string;
  callsign: string;
  category?: FlightCategory;
  origin: string;
  destination: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  lat: number;
  lng: number;
  altitudeM: number;
  velocityMs: number;
  headingDeg: number;
  country: string;
  simulated: boolean;
}

export interface FlightEnrichmentData {
  icao24: string;
  callsign: string;
  registration: string | null;
  aircraftType: string | null;
  manufacturer: string | null;
  airline: string | null;
  originIata: string | null;
  originName: string | null;
  destIata: string | null;
  destName: string | null;
  photoUrl: string | null;
  photographer: string | null;
  photoLink: string | null;
}

export interface FlightArc {
  id: string;
  callsign: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  origin: string;
  destination: string;
  color: [string, string];
}

export interface MaritimeVessel {
  id: string;
  name: string;
  vesselType: 'Konteyner' | 'Tanker' | 'LNG' | 'Kargo';
  lat: number;
  lng: number;
  headingDeg: number;
  speedKnots: number;
  originPort: string;
  destPort: string;
  flag: string;
}

export interface MaritimePort {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  annualTeuM: number;
}

export interface IssTelemetry {
  lat: number;
  lng: number;
  altitudeKm: number;
  velocityKmh: number;
  visibility: string;
  footprintKm: number;
  timestamp: number;
  source: LayerSourceMode;
}

export interface SatelliteOrbitItem {
  id: string;
  noradId: number;
  name: string;
  category: 'ISS' | 'Gözlem' | 'Teleskop' | 'Takımyıldız';
  lat: number;
  lng: number;
  altitudeKm: number;
  velocityKmh: number;
  swathKm: number;
  orbitPath: Array<{ lat: number; lng: number; alt: number }>;
  color: string;
  simulated?: boolean;
}

export interface SubmarineCable {
  id: string;
  name: string;
  lengthKm: number;
  capacityTbps: number;
  rfsYear: number;
  owners: string;
  countries: string[];
  color: string;
  coordinates: Array<[number, number]>; // [lat, lng]
  landingPoints: Array<{ city: string; lat: number; lng: number }>;
}

export interface CyberThreatArc {
  id: string;
  attackType: 'DDoS L3/L4' | 'HTTP L7' | 'BGP Anomali' | 'Kesinti';
  sourceCountry: string;
  targetCountry: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  gbps: number;
  severity: 'medium' | 'high' | 'critical';
  timestamp: number;
}

export interface GeopoliticalNewsItem {
  id: string;
  canonicalId?: string;
  title: string;
  summary: string;
  source: string;
  url: string;
  region: string;
  countryName: string;
  countryIso2?: string;
  countryIso3?: string;
  lat: number;
  lng: number;
  publishedAt: string;
  category: 'diplomasi' | 'ekonomi' | 'guvenlik' | 'enerji';
  tone: 'pozitif' | 'notr' | 'gerilim';
  /** Canlı kaynak yerine gösterilen sentetik örnek kayıt olduğunda true */
  simulated?: boolean;
}

export type CameraStreamType = 'hls' | 'still' | 'embed';
export type CameraCategory = 'city' | 'traffic' | 'nature' | 'coastal' | 'weather';
export type CameraStatus = 'LIVE' | 'CACHED' | 'UNAVAILABLE';

export interface LiveWebcamItem {
  id: string;
  title: string;
  countryCode: string;
  countryName: string;
  /** Backwards-compatible alias for countryName */
  country: string;
  city: string;
  lat: number;
  lng: number;
  streamType: CameraStreamType;
  streamUrl: string;
  previewUrl: string;
  sourceUrl: string;
  category: CameraCategory;
  provider: string;
  attribution: string;
  status: CameraStatus;
  lastVerified: string;
}

export interface PointWeatherHourlyPoint {
  hour: string;
  tempC: number;
  pressureHpa: number;
  uvIndex: number;
  precipProbPct: number;
}

export interface PointAirQualitySnapshot {
  pm25: number | null;
  pm10: number | null;
  o3: number | null;
  no2: number | null;
  so2: number | null;
  co: number | null;
  aqi: number | null;
  sourceName: string;
}

export interface PointWeatherData {
  lat: number;
  lng: number;
  locationLabel: string;
  temperatureC: number;
  apparentTemperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windGustsKmh: number | null;
  pressureMslHpa: number;
  pressureHpa: number;
  precipitationMm: number;
  cloudCoverPct: number;
  visibilityKm: number | null;
  uvIndex: number;
  timezone: string;
  sunrise?: string | null;
  sunset?: string | null;
  weatherCode: number;
  conditionTr: string;
  hourly: PointWeatherHourlyPoint[];
  airQuality: PointAirQualitySnapshot | null;
  updatedAt: string;
  fetchedAtUtc: string;
  sourceName: string;
  source: LayerSourceMode;
  errorNote?: string;
}

export type Election2027Status =
  | 'Kesinleşti'
  | 'Planlandı'
  | 'Anayasal Takvim'
  | 'Belirsiz / Doğrulanmadı';

export interface Election2027Record {
  countryIso2: string;
  countryIso3: string;
  countryNameTr: string;
  hasElectionIn2027: boolean;
  electionType: string;
  dateOrWindow: string;
  status: Election2027Status;
  sourceNote: string;
}

export interface ConnectivityCountryStat {
  iso2: string;
  iso3: string;
  countryNameTr: string;
  downloadMbps: number;
  uploadMbps: number;
  latencyMs: number;
  jitterMs: number;
  coverage5gPct: number | null;
  qualityScore: number; // 0..100 composite index
  updatedAt: string;
  sourceName: string;
  source: LayerSourceMode;
  sourceNote?: string;
}

export interface ConnectivityPayload {
  source: LayerSourceMode;
  sourceName: string;
  updatedAt: number;
  statusNote?: string;
  countries: ConnectivityCountryStat[];
}

export type DiseaseId =
  | 'malaria'
  | 'cholera'
  | 'dengue'
  | 'mpox'
  | 'flu'
  | 'covid19';

export type EpidemicRiskLevel = 'dusuk' | 'orta' | 'yuksek' | 'kritik';

export interface EpidemicCountryStat {
  iso3: string;
  nameTr: string;
  lat: number;
  lng: number;
  disease: DiseaseId;
  value: number;
  deaths: number | null;
  incidencePer100k: number;
  year: number;
  riskLevel: EpidemicRiskLevel;
  unitLabel: string;
  sourceLabel: string;
}

export interface EpidemicOutbreakHotspot {
  id: string;
  disease: DiseaseId;
  title: string;
  countryIso3: string;
  countryName: string;
  lat: number;
  lng: number;
  severity: 'orta' | 'yuksek' | 'kritik';
  casesReported: number;
  date: string;
  summary: string;
  sourceUrl: string;
}

export interface EpidemicDiseasePayload {
  disease: DiseaseId;
  labelTr: string;
  indicatorCode: string;
  unitLabel: string;
  colorHex: string;
  source: LayerSourceMode;
  updatedAt: number;
  countries: EpidemicCountryStat[];
  hotspots: EpidemicOutbreakHotspot[];
}

/** Compact global city record (GeoNames cities15000-derived catalog). */
export interface CityInfo {
  /** GeoNames geonameid (stable deep-link id) */
  id: string;
  name: string;
  asciiName: string;
  countryIso2: string;
  countryIso3: string;
  countryName: string;
  /** Admin-1 (il/eyalet/bölge) display name, null when unknown */
  admin1: string | null;
  lat: number;
  lng: number;
  population: number;
  timezone: string;
  isCapital: boolean;
  /** 1 = largest city of its country */
  rank: number;
}

/** Aggregated live detail payload returned by GET /api/cities/detail. */
export interface CityDetailPayload {
  city: CityInfo;
  elevationM: number | null;
  /** Local wall-clock time at fetch moment, e.g. "14:32:07" */
  localTime: string | null;
  weather: PointWeatherData | null;
  nearby: {
    flightCount: number;
    flights: Array<{
      id: string;
      callsign: string;
      lat: number;
      lng: number;
      altitudeM: number;
      velocityMs: number;
      headingDeg: number;
      distanceKm: number;
    }>;
    earthquakes: EarthquakeEvent[];
    cameras: LiveWebcamItem[];
    news: GeopoliticalNewsItem[];
  };
  wikipedia: {
    title: string;
    extract: string;
    thumbnailUrl: string | null;
  } | null;
  source: LayerSourceMode;
  updatedAt: number;
}

export type SelectedEntity =
  | { type: 'country'; data: CountryMacroStat }
  | { type: 'city'; data: CityInfo }
  | { type: 'earthquake'; data: EarthquakeEvent }
  | { type: 'eonet'; data: EonetEvent }
  | { type: 'forest'; data: ForestHotspot }
  | { type: 'airQuality'; data: AirQualityPoint }
  | { type: 'electricity'; data: ElectricityZoneStat }
  | { type: 'aurora'; data: AuroraForecast }
  | { type: 'flight'; data: FlightTrack }
  | { type: 'vessel'; data: MaritimeVessel }
  | { type: 'port'; data: MaritimePort }
  | { type: 'iss'; data: IssTelemetry }
  | { type: 'satellite'; data: SatelliteOrbitItem }
  | { type: 'cable'; data: SubmarineCable }
  | { type: 'cyber'; data: CyberThreatArc }
  | { type: 'news'; data: GeopoliticalNewsItem }
  | { type: 'webcam'; data: LiveWebcamItem }
  | { type: 'weatherPoint'; data: PointWeatherData }
  | { type: 'epidemicCountry'; data: EpidemicCountryStat }
  | { type: 'epidemicHotspot'; data: EpidemicOutbreakHotspot };
