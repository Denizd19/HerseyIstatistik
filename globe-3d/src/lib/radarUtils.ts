export const RAINVIEWER_MAX_ZOOM = 7;

export type RadarMetaStatus = 'LIVE' | 'CACHED' | 'UNAVAILABLE';

/**
 * Valid 1x1 transparent PNG (68 bytes) returned when an upstream radar tile
 * has no precipitation (204/404) or times out, preventing broken image icons.
 */
export const TRANSPARENT_1X1_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

/**
 * Strict SSRF allowlist for RainViewer radar frame paths.
 * Accepts both legacy numeric paths (`/v2/radar/1700000000`) and current
 * 2026+ hex-hash paths (`/v2/radar/da0cb1485100`), rejecting slashes, dots, or URLs.
 */
const RAINVIEWER_PATH_RE = /^\/v2\/radar\/[a-zA-Z0-9_-]{6,64}$/;

export function isValidRainViewerPath(path: string): boolean {
  return typeof path === 'string' && RAINVIEWER_PATH_RE.test(path);
}

/**
 * Clamps slippy tile coordinates to RainViewer's free-tier maxNativeZoom (z <= 7).
 * If a caller requests z > 7, maps (x, y) to the exact parent tile at z = 7
 * so overzoom never produces 404/out-of-bounds coordinates.
 */
export function clampRadarTileCoords(
  rawZ: number,
  rawX: number,
  rawY: number,
  maxZoom = RAINVIEWER_MAX_ZOOM
): { z: number; x: number; y: number; overzoomFactor: number } | null {
  if (!Number.isFinite(rawZ) || !Number.isFinite(rawX) || !Number.isFinite(rawY)) {
    return null;
  }
  const intZ = Math.floor(rawZ);
  let intX = Math.floor(rawX);
  let intY = Math.floor(rawY);
  if (intZ < 0 || intZ > 22) return null;

  let z = intZ;
  let overzoomFactor = 1;
  if (intZ > maxZoom) {
    const shift = intZ - maxZoom;
    z = maxZoom;
    intX = Math.floor(intX / 2 ** shift);
    intY = Math.floor(intY / 2 ** shift);
    overzoomFactor = 2 ** shift;
  }

  const maxIdx = 2 ** z;
  // Wrap X horizontally across antimeridian; reject out-of-range Y
  const wrappedX = ((intX % maxIdx) + maxIdx) % maxIdx;
  if (intY < 0 || intY >= maxIdx) return null;

  return { z, x: wrappedX, y: intY, overzoomFactor };
}

export function tileToLng(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180;
}

export function tileToLat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export function lngToTileX(lng: number, z: number): number {
  return Math.floor(((lng + 180) / 360) * 2 ** z);
}

export function latToTileY(lat: number, z: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z
  );
}

export interface ProjectedRadarTile {
  key: string;
  z: number;
  x: number;
  y: number;
  svgX: number;
  svgY: number;
  svgW: number;
  svgH: number;
}

/**
 * Computes visible Web Mercator slippy tiles for a D3 geoMercator SVG viewport.
 * Enforces `maxNativeZoom = 7` so zooming past z=7 (up to z=10+) smoothly
 * overzooms the native z=7 radar tiles without ever disappearing.
 */
export function computeVisibleRadarTiles(
  view: { k: number; x: number; y: number },
  svgWidth: number,
  svgHeight: number,
  project: (lngLat: [number, number]) => [number, number] | null,
  invert: (xy: [number, number]) => [number, number] | null,
  maxNativeZoom = RAINVIEWER_MAX_ZOOM
): { tileZ: number; tiles: ProjectedRadarTile[] } {
  // Base zoom at k=1 (~1200px world) is z=2; each doubling of k adds +1 zoom, capped at 7
  const desiredZ = Math.round(Math.log2(Math.max(1, view.k))) + 2;
  const tileZ = Math.max(1, Math.min(maxNativeZoom, desiredZ));
  const n = 2 ** tileZ;

  // Clamp viewport corners to the projected world span [-180..+180] so
  // geoMercator.invert() never wraps around at k=1 where SVG margins extend past ±180°.
  const worldLeft = project([-179.999, 0])?.[0] ?? 0;
  const worldRight = project([179.999, 0])?.[0] ?? svgWidth;
  const leftSvg = Math.max(worldLeft, (0 - view.x) / view.k);
  const rightSvg = Math.min(worldRight, (svgWidth - view.x) / view.k);
  const topSvg = (0 - view.y) / view.k;
  const bottomSvg = (svgHeight - view.y) / view.k;

  const nw = invert([leftSvg, topSvg]);
  const se = invert([rightSvg, bottomSvg]);

  const rawMinLng = nw && Number.isFinite(nw[0]) ? nw[0] - 5 : -180;
  const rawMaxLng = se && Number.isFinite(se[0]) ? se[0] + 5 : 180;
  const spansWorld = view.k <= 1.25 || rawMinLng >= rawMaxLng;
  const minLng = spansWorld ? -180 : Math.max(-180, rawMinLng);
  const maxLng = spansWorld ? 180 : Math.min(180, rawMaxLng);
  const maxLat = nw && Number.isFinite(nw[1]) ? Math.min(85, nw[1] + 5) : 85;
  const minLat = se && Number.isFinite(se[1]) ? Math.max(-85, se[1] - 5) : -85;

  const x0 = spansWorld ? 0 : Math.max(0, Math.min(n - 1, lngToTileX(minLng, tileZ)));
  const x1 = spansWorld ? n - 1 : Math.max(0, Math.min(n - 1, lngToTileX(maxLng, tileZ)));
  const y0 = Math.max(0, Math.min(n - 1, latToTileY(maxLat, tileZ)));
  const y1 = Math.max(0, Math.min(n - 1, latToTileY(minLat, tileZ)));

  const tiles: ProjectedRadarTile[] = [];
  // Guard against extreme tile counts if viewport is malformed
  const maxTiles = 64;
  for (let ty = y0; ty <= y1; ty++) {
    const north = tileToLat(ty, tileZ);
    const south = tileToLat(ty + 1, tileZ);
    for (let tx = x0; tx <= x1; tx++) {
      if (tiles.length >= maxTiles) break;
      const west = tileToLng(tx, tileZ);
      const east = tileToLng(tx + 1, tileZ);
      const pNW = project([west, north]);
      const pSE = project([east, south]);
      if (!pNW || !pSE) continue;
      const svgW = pSE[0] - pNW[0];
      const svgH = pSE[1] - pNW[1];
      if (svgW <= 0 || svgH <= 0) continue;
      tiles.push({
        key: `${tileZ}/${tx}/${ty}`,
        z: tileZ,
        x: tx,
        y: ty,
        svgX: pNW[0],
        svgY: pNW[1],
        svgW,
        svgH,
      });
    }
  }

  return { tileZ, tiles };
}
