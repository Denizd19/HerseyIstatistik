/**
 * Global city catalog (GeoNames cities15000-derived, CC0) served as a static
 * asset at /data/cities.json (~3.4k cities across 244 countries).
 * Loaded lazily once and cached — keeps it out of the JS bundle.
 */

import type { CityInfo } from '@/services/types';

export type { CityInfo };

export type CityLodTier = 'far' | 'mid' | 'near';

let catalogPromise: Promise<CityInfo[]> | null = null;
let catalogCache: CityInfo[] | null = null;

/** Fetches and decodes the city catalog once; subsequent calls reuse the cache. */
export function loadCityCatalog(): Promise<CityInfo[]> {
  if (catalogCache) return Promise.resolve(catalogCache);
  if (!catalogPromise) {
    catalogPromise = fetch('/data/cities.json', { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`cities.json: HTTP ${res.status}`);
        return res.json() as Promise<CityInfo[]>;
      })
      .then((data) => {
        catalogCache = Array.isArray(data) ? data : [];
        return catalogCache;
      })
      .catch(() => {
        catalogPromise = null;
        return [] as CityInfo[];
      });
  }
  return catalogPromise;
}

/** Synchronous accessor — only valid after loadCityCatalog() resolved. */
export function getCityCatalog(): CityInfo[] {
  return catalogCache ?? [];
}

export function findCityById(id: string, cities?: CityInfo[]): CityInfo | null {
  const list = cities ?? catalogCache;
  if (!list) return null;
  return list.find((c) => c.id === id) ?? null;
}

/** Accent/diacritic + Turkish-case-insensitive normalization for search. */
export function normalizeCityQuery(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

/**
 * Searches the catalog by city name (accent-tolerant), ascii name, admin1,
 * country name or ISO codes. "city, country" style queries are supported by
 * matching each whitespace/comma token against name OR country fields.
 */
export function searchCities(
  query: string,
  cities: CityInfo[],
  limit = 8
): CityInfo[] {
  const q = normalizeCityQuery(query.trim());
  if (!q || cities.length === 0) return [];

  const scored: Array<{ city: CityInfo; score: number }> = [];
  for (const c of cities) {
    const name = normalizeCityQuery(c.name);
    const ascii = normalizeCityQuery(c.asciiName);
    const admin = c.admin1 ? normalizeCityQuery(c.admin1) : '';
    const country = normalizeCityQuery(c.countryName);
    const iso2 = c.countryIso2.toLowerCase();
    const iso3 = c.countryIso3.toLowerCase();

    let score = 0;
    if (name === q || ascii === q) score = 100;
    else if (name.startsWith(q) || ascii.startsWith(q)) score = 80;
    else if (name.includes(q) || ascii.includes(q)) score = 60;
    else if (admin && admin.includes(q)) score = 45;
    else if (country === q || iso2 === q || iso3 === q) score = 30;
    else if (country.includes(q)) score = 20;

    // "izmir, türkiye" or "izmir türkiye" style: every token must match name/admin1 or country
    if (score === 0 && /[\s,]/.test(q)) {
      const tokens = q.split(/[\s,]+/).filter(Boolean);
      const ok =
        tokens.length > 0 &&
        tokens.every(
          (t) =>
            name.includes(t) ||
            ascii.includes(t) ||
            (admin && admin.includes(t)) ||
            country.includes(t) ||
            iso2 === t ||
            iso3 === t
        );
      if (ok) score = 50;
    }

    if (score > 0) scored.push({ city: c, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.city.isCapital) - Number(a.city.isCapital) ||
      b.city.population - a.city.population
  );
  return scored.slice(0, limit).map((s) => s.city);
}

/** Central angle (degrees) between two lat/lng points. */
export function angularDistanceDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(a))) * 180) / Math.PI;
}

/**
 * Approximate visible-cap half-angle (degrees) for a three-globe camera at the
 * given altitude (globe radii above surface). acos(R / (R+h)).
 */
export function visibleCapRadiusDeg(altitude: number): number {
  const alt = Math.max(0.05, altitude);
  const cos = 1 / (1 + alt);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

/** LOD tier for the 3D globe from camera altitude. */
export function cityLodTierForAltitude(altitude: number): CityLodTier {
  if (altitude >= 1.1) return 'far';
  if (altitude >= 0.45) return 'mid';
  return 'near';
}

/** LOD tier for the 2D Mercator view from its zoom factor k. */
export function cityLodTierForZoom(k: number): CityLodTier {
  if (k < 4.5) return 'far';
  if (k < 6.5) return 'mid';
  return 'near';
}

export interface CityViewport {
  /** Camera center (3D sub-point or 2D view center) */
  lat: number;
  lng: number;
  /** Max angular distance in degrees; null = no spatial filter */
  radiusDeg: number | null;
}

const TIER_LIMITS: Record<CityLodTier, number> = { far: 60, mid: 90, near: 220 };
const MEGACITY_POP = 4_000_000;

function byImportance(a: CityInfo, b: CityInfo): number {
  return (
    Number(b.isCapital) - Number(a.isCapital) ||
    b.population - a.population ||
    a.rank - b.rank
  );
}

/**
 * Selects the cities to render for a LOD tier:
 * - far:  national capitals + megacities only (global, no viewport filter)
 * - mid:  viewport cities, rank <= 30, capped at 90
 * - near: all viewport cities, capped at 220, importance-sorted
 */
export function selectCitiesForLod(
  cities: CityInfo[],
  tier: CityLodTier,
  view: CityViewport
): CityInfo[] {
  if (tier === 'far') {
    return cities
      .filter((c) => c.isCapital || c.population >= MEGACITY_POP)
      .sort(byImportance)
      .slice(0, TIER_LIMITS.far);
  }

  const radius = view.radiusDeg;
  const inView =
    radius == null
      ? cities
      : cities.filter(
          (c) => angularDistanceDeg(view.lat, view.lng, c.lat, c.lng) <= radius
        );

  const filtered =
    tier === 'mid' ? inView.filter((c) => c.rank <= 30) : inView;
  return filtered.sort(byImportance).slice(0, TIER_LIMITS[tier]);
}

export interface LatLngBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * 2D variant: filters cities inside a lat/lng bounding box (viewport corners
 * inverted through the projection). Antimeridian-spanning boxes (>180° lng
 * span) are treated as unfiltered on longitude.
 */
export function selectCitiesInBounds(
  cities: CityInfo[],
  tier: CityLodTier,
  bounds: LatLngBounds | null
): CityInfo[] {
  if (tier === 'far') return selectCitiesForLod(cities, 'far', { lat: 0, lng: 0, radiusDeg: null });

  let pool = cities;
  if (bounds) {
    const lngSpan = bounds.maxLng - bounds.minLng;
    const wrapOk = lngSpan <= 180;
    pool = cities.filter((c) => {
      if (c.lat < bounds.minLat || c.lat > bounds.maxLat) return false;
      if (!wrapOk) return true;
      return c.lng >= bounds.minLng && c.lng <= bounds.maxLng;
    });
  }
  const filtered = tier === 'mid' ? pool.filter((c) => c.rank <= 30) : pool;
  return filtered.sort(byImportance).slice(0, TIER_LIMITS[tier]);
}

/** Compact population label: 15.8M / 850K / 42K. */
export function formatCityPopulation(pop: number): string {
  if (pop >= 1_000_000) return `${(pop / 1_000_000).toFixed(1)}M`;
  if (pop >= 1_000) return `${Math.round(pop / 1_000)}B`;
  return String(pop);
}
