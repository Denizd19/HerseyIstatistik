import type { RefreshRatePreset } from '@/lib/liveRefresh';
import type { CameraState, LayerId, ProjectionMode } from '@/services/types';

export const USER_PREFS_STORAGE_KEY = 'globe3d:prefs:v1';

export interface PersistedUserPrefs {
  version: 1;
  layers: Partial<Record<LayerId, boolean>>;
  projectionMode: ProjectionMode;
  isLiveUpdates: boolean;
  refreshRate: RefreshRatePreset;
  leftPanelOpen: boolean;
  layerDensity: number;
  camera?: CameraState;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Safely parses persisted user preferences from localStorage.
 * Returns null if missing, corrupted JSON, or mismatched schema version.
 */
export function loadUserPrefs(storage: StorageLike | null = getDefaultStorage()): PersistedUserPrefs | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUserPrefs>;
    if (!parsed || parsed.version !== 1 || typeof parsed.layers !== 'object' || parsed.layers === null) {
      return null;
    }

    const projectionMode: ProjectionMode = parsed.projectionMode === '2d' ? '2d' : '3d';
    const isLiveUpdates = typeof parsed.isLiveUpdates === 'boolean' ? parsed.isLiveUpdates : true;
    const refreshRate: RefreshRatePreset =
      parsed.refreshRate === 'fast' || parsed.refreshRate === 'eco'
        ? parsed.refreshRate
        : 'normal';
    const leftPanelOpen = typeof parsed.leftPanelOpen === 'boolean' ? parsed.leftPanelOpen : false;
    const layerDensity =
      typeof parsed.layerDensity === 'number' && Number.isFinite(parsed.layerDensity)
        ? Math.max(0.3, Math.min(1, parsed.layerDensity))
        : 0.8;

    let camera: CameraState | undefined;
    if (
      parsed.camera &&
      typeof parsed.camera.lat === 'number' &&
      typeof parsed.camera.lng === 'number' &&
      typeof parsed.camera.altitude === 'number' &&
      Number.isFinite(parsed.camera.lat) &&
      Number.isFinite(parsed.camera.lng) &&
      Number.isFinite(parsed.camera.altitude)
    ) {
      camera = {
        lat: Math.max(-85, Math.min(85, parsed.camera.lat)),
        lng: Math.max(-180, Math.min(180, parsed.camera.lng)),
        altitude: Math.max(0.25, Math.min(4.5, parsed.camera.altitude)),
      };
    }

    return {
      version: 1,
      layers: parsed.layers,
      projectionMode,
      isLiveUpdates,
      refreshRate,
      leftPanelOpen,
      layerDensity,
      camera,
    };
  } catch {
    return null;
  }
}

export function saveUserPrefs(
  prefs: Omit<PersistedUserPrefs, 'version'>,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const payload: PersistedUserPrefs = { version: 1, ...prefs };
    storage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function clearUserPrefs(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(USER_PREFS_STORAGE_KEY);
    // Also clear legacy projection preference key so reset is complete
    storage.removeItem('hersey:projectionMode:v1');
  } catch {
    // ignore
  }
}
