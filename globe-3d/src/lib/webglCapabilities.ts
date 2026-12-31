import type { FlightCategory } from '@/services/types';

export interface WebGLCapabilityReport {
  webgl2: boolean;
  webgl1: boolean;
  instancing: boolean;
  maxTextureSize: number;
  rendererLabel: string;
  recommendedMode: 'webgl2' | 'webgl1' | 'canvas2d';
}

export interface SpriteIconEntry {
  x: number;
  y: number;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  mask: boolean;
}

export type FlightIconMapping = Record<FlightCategory, SpriteIconEntry>;

/**
 * deck.gl IconLayer-compatible sprite atlas mapping (5 categories x 64px = 320x64 atlas).
 */
export const FLIGHT_ICON_MAPPING: FlightIconMapping = {
  commercial: { x: 0, y: 0, width: 64, height: 64, anchorX: 32, anchorY: 32, mask: true },
  cargo: { x: 64, y: 0, width: 64, height: 64, anchorX: 32, anchorY: 32, mask: true },
  private: { x: 128, y: 0, width: 64, height: 64, anchorX: 32, anchorY: 32, mask: true },
  military: { x: 192, y: 0, width: 64, height: 64, anchorX: 32, anchorY: 32, mask: true },
  helicopter: { x: 256, y: 0, width: 64, height: 64, anchorX: 32, anchorY: 32, mask: true },
};

/**
 * Performs real runtime WebGL2 / WebGL1 feature detection via canvas context probing
 * (never relies on navigator.userAgent heuristics).
 */
export function detectWebGLCapabilities(): WebGLCapabilityReport {
  if (typeof document === 'undefined') {
    return {
      webgl2: false,
      webgl1: false,
      instancing: false,
      maxTextureSize: 0,
      rendererLabel: 'SSR',
      recommendedMode: 'canvas2d',
    };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (gl2) {
      const maxTex = Number(gl2.getParameter(gl2.MAX_TEXTURE_SIZE) ?? 0);
      const dbg = gl2.getExtension('WEBGL_debug_renderer_info');
      const rendererLabel = dbg
        ? String(gl2.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? 'WebGL2 GPU')
        : 'WebGL2 GPU';
      return {
        webgl2: true,
        webgl1: true,
        instancing: true,
        maxTextureSize: maxTex,
        rendererLabel,
        recommendedMode: 'webgl2',
      };
    }

    const gl1 =
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (gl1) {
      const maxTex = Number(gl1.getParameter(gl1.MAX_TEXTURE_SIZE) ?? 0);
      const instancing = Boolean(gl1.getExtension('ANGLE_instanced_arrays'));
      return {
        webgl2: false,
        webgl1: true,
        instancing,
        maxTextureSize: maxTex,
        rendererLabel: 'WebGL1 GPU',
        recommendedMode: 'webgl1',
      };
    }
  } catch {
    // Fall through to canvas2d
  }

  return {
    webgl2: false,
    webgl1: false,
    instancing: false,
    maxTextureSize: 0,
    rendererLabel: 'Canvas2D Fallback',
    recommendedMode: 'canvas2d',
  };
}

/**
 * Generates an offscreen 320x64 sprite atlas canvas matching FLIGHT_ICON_MAPPING
 * so both deck.gl IconLayer and high-FPS Canvas2D/WebGL2 renderers can blit crisp rotated jets.
 */
export function buildFlightIconAtlasCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const drawJet = (cx: number, cy: number, color: string, wingSpan: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(4, -10);
    ctx.lineTo(wingSpan, 3);
    ctx.lineTo(wingSpan - 1, 7);
    ctx.lineTo(4, 3);
    ctx.lineTo(3, 15);
    ctx.lineTo(10, 21);
    ctx.lineTo(9, 24);
    ctx.lineTo(0, 20);
    ctx.lineTo(-9, 24);
    ctx.lineTo(-10, 21);
    ctx.lineTo(-3, 15);
    ctx.lineTo(-4, 3);
    ctx.lineTo(-(wingSpan - 1), 7);
    ctx.lineTo(-wingSpan, 3);
    ctx.lineTo(-4, -10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawJet(32, 32, '#38bdf8', 22);   // commercial
  drawJet(96, 32, '#f59e0b', 24);   // cargo
  drawJet(160, 32, '#34d399', 18);  // private
  drawJet(224, 32, '#f43f5e', 20);  // military

  // helicopter rotor silhouette at x=288
  ctx.save();
  ctx.translate(288, 32);
  ctx.fillStyle = '#c084fc';
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -2, 6, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-20, -2);
  ctx.lineTo(20, -2);
  ctx.moveTo(0, -22);
  ctx.lineTo(0, 20);
  ctx.moveTo(-6, 19);
  ctx.lineTo(6, 19);
  ctx.stroke();
  ctx.restore();

  return canvas;
}

/**
 * Returns an altitude-coded hex color (low -> emerald, mid -> cyan, high -> indigo/violet).
 */
export function getAltitudeColor(altitudeM: number): string {
  if (altitudeM < 2500) return '#34d399';
  if (altitudeM < 6000) return '#22d3ee';
  if (altitudeM < 9500) return '#38bdf8';
  if (altitudeM < 11500) return '#818cf8';
  return '#f472b6';
}
