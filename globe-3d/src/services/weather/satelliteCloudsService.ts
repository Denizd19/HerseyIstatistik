import type { CloudSatelliteSource } from '@/store/useWeatherStore';

/**
 * Returns the backend-proxied equirectangular PNG URL for NASA GIBS or NOAA nowCOAST.
 * Proxied through `/api/weather/tiles` to avoid browser CORS blocks on WebGL textures.
 */
export function getSatelliteCloudImageUrl(source: CloudSatelliteSource): string {
  if (source === 'noaa') {
    return '/api/weather/tiles?provider=noaa&layer=global_longwave_imagery_mosaic';
  }
  return '/api/weather/tiles?provider=gibs';
}

export function getNoaaConusRadarImageUrl(): string {
  return '/api/weather/tiles?provider=noaa&layer=conus_base_reflectivity_mosaic';
}
