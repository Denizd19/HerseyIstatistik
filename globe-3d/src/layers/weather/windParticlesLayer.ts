import * as THREE from 'three';
import type { GlobalWeatherGridPayload } from '@/app/api/weather/grid/route';
import { sampleFallbackWind, sampleGridField } from '@/services/weather/windGridService';

interface WindParticle {
  lat: number;
  lng: number;
  prevLat: number;
  prevLng: number;
  age: number;
  maxAge: number;
}

const DEFAULT_PARTICLE_COUNT = 2200;

function polarToCartesian(
  lat: number,
  lng: number,
  radius: number,
  out: Float32Array,
  offset: number
): void {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((90 - lng) * Math.PI) / 180;
  const sinPhi = Math.sin(phi);
  out[offset] = radius * sinPhi * Math.cos(theta);
  out[offset + 1] = radius * Math.cos(phi);
  out[offset + 2] = radius * sinPhi * Math.sin(theta);
}

function writeSpeedColor(
  speedMs: number,
  headOut: Float32Array,
  tailOffset: number,
  headOffset: number
): void {
  // 0..24 m/s (~0..86 km/h): cyan -> emerald -> amber -> rose
  const t = Math.max(0, Math.min(1, speedMs / 24));
  let r = 0.22;
  let g = 0.74;
  let b = 0.97;
  if (t < 0.35) {
    const f = t / 0.35;
    r = 0.22 + (0.2 - 0.22) * f;
    g = 0.74 + (0.83 - 0.74) * f;
    b = 0.97 + (0.6 - 0.97) * f;
  } else if (t < 0.7) {
    const f = (t - 0.35) / 0.35;
    r = 0.2 + (0.98 - 0.2) * f;
    g = 0.83 + (0.75 - 0.83) * f;
    b = 0.6 + (0.14 - 0.6) * f;
  } else {
    const f = (t - 0.7) / 0.3;
    r = 0.98 + (0.96 - 0.98) * f;
    g = 0.75 + (0.25 - 0.75) * f;
    b = 0.14 + (0.37 - 0.14) * f;
  }

  // Tail is dimmer to create an earth.nullschool.net flowing streak
  headOut[tailOffset] = r * 0.22;
  headOut[tailOffset + 1] = g * 0.22;
  headOut[tailOffset + 2] = b * 0.28;

  headOut[headOffset] = r;
  headOut[headOffset + 1] = g;
  headOut[headOffset + 2] = b;
}

/**
 * GPU-friendly Three.js wind streak particle layer hovering at `globeRadius * 1.02`.
 * Updates head/tail positions along the U/V wind vector field with AdditiveBlending.
 */
export class WindParticlesLayer {
  public readonly object: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly count: number;
  private readonly radius: number;
  private readonly particles: WindParticle[];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private grid: GlobalWeatherGridPayload | null = null;

  constructor(globeRadius: number, opacity = 0.7, count = DEFAULT_PARTICLE_COUNT) {
    this.count = count;
    this.radius = globeRadius * 1.02;
    this.particles = new Array<WindParticle>(count);
    this.positions = new Float32Array(count * 2 * 3);
    this.colors = new Float32Array(count * 2 * 3);

    for (let i = 0; i < count; i++) {
      this.particles[i] = this.spawnParticle(true);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.object = new THREE.LineSegments(geometry, material);
    this.object.visible = false;
    this.object.frustumCulled = false;

    this.step(0.016);
  }

  private spawnParticle(randomAge = false): WindParticle {
    // Cosine-weighted latitude distribution avoids overcrowding at the poles
    const u = Math.random() * 2 - 1;
    const lat = (Math.asin(u * 0.96) * 180) / Math.PI;
    const lng = Math.random() * 360 - 180;
    const maxAge = 2.4 + Math.random() * 3.6;
    return {
      lat,
      lng,
      prevLat: lat,
      prevLng: lng,
      age: randomAge ? Math.random() * maxAge : 0,
      maxAge,
    };
  }

  private sampleWind(lat: number, lng: number): { u: number; v: number } {
    if (this.grid) {
      return {
        u: sampleGridField(this.grid, this.grid.u, lat, lng),
        v: sampleGridField(this.grid, this.grid.v, lat, lng),
      };
    }
    return sampleFallbackWind(lat, lng);
  }

  public setGrid(grid: GlobalWeatherGridPayload | null): void {
    this.grid = grid;
  }

  public setOpacity(opacity: number): void {
    this.object.material.opacity = Math.max(0.2, Math.min(0.95, opacity));
  }

  public setVisible(visible: boolean): void {
    this.object.visible = visible;
  }

  public step(dtSec: number): void {
    if (!this.object.visible) return;
    const dt = Math.min(0.05, Math.max(0.004, dtSec));
    const speedScale = 0.42; // visual degrees per (m/s * sec)

    for (let i = 0; i < this.count; i++) {
      let p = this.particles[i]!;
      p.age += dt;
      if (p.age > p.maxAge || Math.abs(p.lat) > 83) {
        p = this.spawnParticle(false);
        this.particles[i] = p;
      }

      const { u, v } = this.sampleWind(p.lat, p.lng);
      const speed = Math.hypot(u, v);
      const cosLat = Math.max(0.22, Math.cos((p.lat * Math.PI) / 180));

      const dLng = (u * speedScale * dt) / cosLat;
      const dLat = v * speedScale * dt;

      // Keep a visible trailing streak proportional to wind speed
      p.prevLat = p.lat - dLat * 2.6;
      p.prevLng = p.lng - dLng * 2.6;
      p.lat = Math.max(-84, Math.min(84, p.lat + dLat));
      p.lng = ((((p.lng + dLng + 180) % 360) + 360) % 360) - 180;

      const base = i * 6;
      polarToCartesian(p.prevLat, p.prevLng, this.radius, this.positions, base);
      polarToCartesian(p.lat, p.lng, this.radius, this.positions, base + 3);
      writeSpeedColor(speed, this.colors, base, base + 3);
    }

    const posAttr = this.object.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.object.geometry.getAttribute('color') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
