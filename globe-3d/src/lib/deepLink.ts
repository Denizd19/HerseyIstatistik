import { readFiniteNumberParam } from '@/lib/urlParams';
import type { CameraState, LayerId, ProjectionMode } from '@/services/types';

export interface SceneDeepLinkState {
  mode: ProjectionMode;
  year: number;
  camera: CameraState;
  layers: Record<LayerId, boolean>;
  countryIso3?: string | null;
  cityId?: string | null;
  compareIso3?: string | null;
  tab?: string | null;
  camId?: string | null;
}

export interface ParsedSceneDeepLink {
  mode?: ProjectionMode;
  year?: number;
  lat?: number;
  lng?: number;
  altitude?: number;
  layers?: string[];
  countryIso3?: string;
  cityId?: string;
  compareIso3?: string;
  tab?: string;
  camId?: string;
  hasAnySceneParam: boolean;
}

/**
 * Serializes full 3D/2D globe scene state into URLSearchParams (Deep-Link v2).
 */
export function serializeSceneDeepLink(
  state: SceneDeepLinkState,
  baseParams?: URLSearchParams
): URLSearchParams {
  const params = new URLSearchParams(baseParams ? baseParams.toString() : '');
  params.set('mode', state.mode);
  params.set('year', String(state.year));
  params.set('lat', state.camera.lat.toFixed(2));
  params.set('lng', state.camera.lng.toFixed(2));
  params.set('altitude', state.camera.altitude.toFixed(2));
  params.set(
    'layers',
    Object.entries(state.layers)
      .filter(([, on]) => on)
      .map(([k]) => k)
      .join(',')
  );

  if (state.cityId) {
    params.set('city', state.cityId);
    params.delete('country');
    params.delete('compare');
    params.delete('tab');
  } else {
    params.delete('city');
  }

  if (state.countryIso3 && !state.cityId) {
    params.set('country', state.countryIso3.toUpperCase());
    if (state.tab) params.set('tab', state.tab);
    else params.delete('tab');
    if (state.compareIso3 && state.compareIso3.toUpperCase() !== state.countryIso3.toUpperCase()) {
      params.set('compare', state.compareIso3.toUpperCase());
    } else {
      params.delete('compare');
    }
  } else if (!state.cityId) {
    params.delete('country');
    params.delete('compare');
    params.delete('tab');
  }

  if (state.camId) {
    params.set('cam', state.camId);
  } else {
    params.delete('cam');
  }

  return params;
}

/**
 * Parses URLSearchParams into a normalized Deep-Link v2 scene snapshot.
 */
export function parseSceneDeepLink(params: URLSearchParams): ParsedSceneDeepLink {
  const rawMode = params.get('mode');
  const mode: ProjectionMode | undefined =
    rawMode === '2d' ? '2d' : rawMode === '3d' ? '3d' : undefined;
  const rawYear = readFiniteNumberParam(params, 'year');
  const year =
    rawYear != null && rawYear >= 1990 && rawYear <= 2026 ? Math.round(rawYear) : undefined;
  const lat = readFiniteNumberParam(params, 'lat') ?? undefined;
  const lng = readFiniteNumberParam(params, 'lng') ?? undefined;
  const altitude = readFiniteNumberParam(params, 'altitude') ?? undefined;
  const rawLayers = params.get('layers');
  const layers = rawLayers !== null ? rawLayers.split(',').filter(Boolean) : undefined;
  const countryIso3 = params.get('country')?.trim().toUpperCase() || undefined;
  const cityId = params.get('city')?.trim() || undefined;
  const compareIso3 = params.get('compare')?.trim().toUpperCase() || undefined;
  const tab = params.get('tab')?.trim() || undefined;
  const camId = params.get('cam')?.trim() || undefined;

  const hasAnySceneParam = Boolean(mode || countryIso3 || cityId || compareIso3 || tab || camId);

  return {
    mode,
    year,
    lat,
    lng,
    altitude,
    layers,
    countryIso3,
    cityId,
    compareIso3,
    tab,
    camId,
    hasAnySceneParam,
  };
}
