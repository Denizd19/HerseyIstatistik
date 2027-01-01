import * as THREE from 'three';
import type { GlobalWeatherGridPayload } from '@/app/api/weather/grid/route';
import { sampleGridField } from '@/services/weather/windGridService';
import type { TemperatureMetricMode } from '@/store/useWeatherStore';

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Stitches Web Mercator (EPSG:3857) XYZ tiles into a seamless Equirectangular
 * (EPSG:4326) THREE.CanvasTexture so it aligns accurately on a Three.js SphereGeometry.
 */
export async function buildMercatorTilesToEquirectTexture(
  getTileUrl: (z: number, x: number, y: number) => string,
  zoom = 2,
  outWidth = 1024,
  outHeight = 512
): Promise<{ texture: THREE.CanvasTexture; loadedCount: number } | null> {
  const n = 1 << zoom;
  const tileSize = 256;
  const mercSize = n * tileSize;

  const tilePromises: Array<Promise<{ x: number; y: number; img: HTMLImageElement | null }>> = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      tilePromises.push(
        loadImage(getTileUrl(zoom, x, y)).then((img) => ({ x, y, img }))
      );
    }
  }

  const results = await Promise.all(tilePromises);
  let loadedCount = 0;

  const mercCanvas = document.createElement('canvas');
  mercCanvas.width = mercSize;
  mercCanvas.height = mercSize;
  const mCtx = mercCanvas.getContext('2d');
  if (!mCtx) return null;

  for (const r of results) {
    if (r.img) {
      mCtx.drawImage(r.img, r.x * tileSize, r.y * tileSize, tileSize, tileSize);
      loadedCount++;
    }
  }

  if (loadedCount === 0) return null;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outWidth;
  outCanvas.height = outHeight;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return null;
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';

  // Remap each equirectangular latitude row to its exact Web Mercator y coordinate
  // (EPSG:3857 -> EPSG:4326) so rain bands align seamlessly without polar drift.
  const maxMercLat = 85.05112878;
  for (let row = 0; row < outHeight; row++) {
    const lat = 90 - ((row + 0.5) / outHeight) * 180;
    if (Math.abs(lat) > maxMercLat) continue;
    const latRad = (lat * Math.PI) / 180;
    const mercYNorm = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2;
    const srcY = Math.max(0, Math.min(mercSize - 1, mercYNorm * (mercSize - 1)));
    oCtx.drawImage(mercCanvas, 0, srcY, mercSize, 1, 0, row, outWidth, 1);
  }

  const texture = new THREE.CanvasTexture(outCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, loadedCount };
}

/**
 * Loads an already-equirectangular PNG (e.g. NASA GIBS / NOAA nowCOAST WMS) as a Three.js Texture.
 */
export async function loadEquirectImageTexture(
  url: string
): Promise<THREE.Texture | null> {
  const img = await loadImage(url);
  if (!img || img.naturalWidth < 16) return null;
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function lerpColor(
  stops: Array<{ t: number; rgb: [number, number, number] }>,
  t: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!;
    const b = stops[i]!;
    if (clamped <= b.t) {
      const f = (clamped - a.t) / Math.max(1e-6, b.t - a.t);
      return [
        Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * f),
        Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * f),
        Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * f),
      ];
    }
  }
  return stops[stops.length - 1]!.rgb;
}

const TEMP_STOPS: Array<{ t: number; rgb: [number, number, number] }> = [
  { t: 0.0, rgb: [79, 70, 229] },   // -30°C
  { t: 0.25, rgb: [6, 182, 212] },  // -10°C
  { t: 0.48, rgb: [16, 185, 129] }, // +8°C
  { t: 0.72, rgb: [245, 158, 11] }, // +26°C
  { t: 1.0, rgb: [239, 68, 68] },   // +44°C
];

const PRESSURE_STOPS: Array<{ t: number; rgb: [number, number, number] }> = [
  { t: 0.0, rgb: [147, 51, 234] },  // 975 hPa
  { t: 0.3, rgb: [59, 130, 246] },  // 995 hPa
  { t: 0.55, rgb: [20, 184, 166] }, // 1012 hPa
  { t: 0.78, rgb: [245, 158, 11] }, // 1026 hPa
  { t: 1.0, rgb: [239, 68, 68] },   // 1040 hPa
];

/**
 * Generates an equirectangular CanvasTexture from the global Temperature (°C)
 * or Surface Pressure (hPa) grid for zero-key global visualization.
 */
export function buildGridScalarTexture(
  grid: GlobalWeatherGridPayload,
  mode: TemperatureMetricMode,
  width = 360,
  height = 180
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  const values = mode === 'temp' ? grid.tempC : grid.pressureHpa;
  const stops = mode === 'temp' ? TEMP_STOPS : PRESSURE_STOPS;

  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) / height) * 180;
    for (let x = 0; x < width; x++) {
      const lng = -180 + ((x + 0.5) / width) * 360;
      const val = sampleGridField(grid, values, lat, lng);
      const norm =
        mode === 'temp'
          ? (val + 30) / 74
          : (val - 975) / 65;

      const [r, g, b] = lerpColor(stops, norm);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 215;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle synthetic infrared cloud cover texture as an emergency fallback
 * when both NASA GIBS and NOAA nowCOAST are unreachable.
 */
export function buildFallbackCloudsTexture(
  width = 512,
  height = 256
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) / height) * 180;
    const latRad = (lat * Math.PI) / 180;
    const itcz = Math.exp(-Math.pow(lat / 14, 2)) * 0.55;
    const stormBelt = Math.exp(-Math.pow((Math.abs(lat) - 52) / 16, 2)) * 0.6;

    for (let x = 0; x < width; x++) {
      const lngRad = (-180 + ((x + 0.5) / width) * 360) * (Math.PI / 180);
      const wave =
        0.5 +
        0.28 * Math.sin(lngRad * 3 + latRad * 4) +
        0.22 * Math.cos(lngRad * 7 - latRad * 5);
      const density = Math.max(0, Math.min(1, (itcz + stormBelt + 0.15) * wave));
      const alpha = density > 0.32 ? Math.round(((density - 0.32) / 0.68) * 210) : 0;

      const idx = (y * width + x) * 4;
      data[idx] = 226;
      data[idx + 1] = 238;
      data[idx + 2] = 250;
      data[idx + 3] = alpha;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a transparent Three.js sphere mesh aligned with three-globe's prime meridian (-PI/2).
 */
export function createWeatherOverlaySphere(
  globeRadius: number,
  radiusScale: number,
  opacity: number
): THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> {
  const geo = new THREE.SphereGeometry(globeRadius * radiusScale, 72, 54);
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.y = -Math.PI / 2;
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}
