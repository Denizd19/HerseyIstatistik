import * as THREE from 'three';
import { latLngToUnitCoords } from '@/lib/geoMath';
import type { GlobeLightingMode } from '@/services/types';

// Supports optional high-res 4096x2048 local textures (day.jpg, night.jpg in sRGB; specularClouds.jpg in linear)
const DAY_TEX_URL =
  process.env.NEXT_PUBLIC_EARTH_DAY_TEX ||
  'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg';
const NIGHT_TEX_URL =
  process.env.NEXT_PUBLIC_EARTH_NIGHT_TEX ||
  'https://unpkg.com/three-globe/example/img/earth-night.jpg';
const SPEC_TEX_URL =
  process.env.NEXT_PUBLIC_EARTH_SPEC_CLOUDS_TEX ||
  'https://unpkg.com/three-globe/example/img/earth-water.png';

/**
 * Computes approximate UTC subsolar coordinates (lat, lng) in degrees.
 */
export function getSubsolarCoords(now = new Date()): { lat: number; lng: number } {
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
  const dayOfYear = (now.getTime() - startOfYear.getTime()) / 86_400_000;
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const utcHours =
    now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const lng = (12 - utcHours) * 15;
  return { lat: declination, lng };
}

function latLngToUnitVector(lat: number, lng: number): THREE.Vector3 {
  // three-globe polar2Cartesian eksen düzeni: lng=0 -> +Z, lng=90 -> +X
  const { x, y, z } = latLngToUnitCoords(lat, lng);
  return new THREE.Vector3(x, y, z).normalize();
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uWaterMap;
  uniform vec3 uSunDir;
  uniform float uMode; // 0 = solar, 1 = day, 2 = night

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDir);

    vec3 dayColor = texture2D(uDayMap, vUv).rgb;
    vec3 nightColor = texture2D(uNightMap, vUv).rgb;
    float waterMask = texture2D(uWaterMap, vUv).r;

    float ndl = dot(N, L);
    float dayFactor = smoothstep(-0.18, 0.22, ndl);

    if (uMode > 0.5 && uMode < 1.5) {
      dayFactor = 1.0;
    } else if (uMode >= 1.5) {
      dayFactor = 0.08;
    }

    // Twilight crimson/amber band along solar terminator
    float twilight = exp(-pow(ndl * 5.2, 2.0)) * (uMode < 0.5 ? 1.0 : 0.0);
    vec3 twilightColor = vec3(0.95, 0.36, 0.14) * twilight * 0.48;

    // Self-illuminated city lights on the dark side
    vec3 nightLit = nightColor * 1.35 + vec3(0.015, 0.025, 0.05);

    // Ocean-only specular sun reflection
    vec3 H = normalize(L + V);
    float specAngle = max(dot(N, H), 0.0);
    float specular = pow(specAngle, 42.0) * waterMask * smoothstep(0.0, 0.35, ndl) * 0.52;
    if (uMode >= 1.5) specular *= 0.1;

    vec3 surface = mix(nightLit, dayColor * (0.35 + 0.85 * max(ndl, uMode > 0.5 ? 0.72 : 0.0)), dayFactor);
    surface += twilightColor;
    surface += vec3(0.85, 0.94, 1.0) * specular;

    // Subtle volumetric Fresnel cyan rim glow
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    surface += vec3(0.08, 0.65, 0.88) * fresnel * 0.46;

    gl_FragColor = vec4(surface, 1.0);
  }
`;

export function createCinematicEarthMaterial(): THREE.ShaderMaterial {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const dayMap = loader.load(DAY_TEX_URL);
  const nightMap = loader.load(NIGHT_TEX_URL);
  const waterMap = loader.load(SPEC_TEX_URL);

  dayMap.colorSpace = THREE.SRGBColorSpace;
  nightMap.colorSpace = THREE.SRGBColorSpace;
  // specularClouds.jpg (4096x2048) MUST stay linear (NoColorSpace) for accurate specular/cloud masks
  waterMap.colorSpace = THREE.NoColorSpace;

  const sub = getSubsolarCoords();

  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uWaterMap: { value: waterMap },
      uSunDir: { value: latLngToUnitVector(sub.lat, sub.lng) },
      uMode: { value: 0.0 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });
}

export function updateEarthSunUniforms(
  material: THREE.ShaderMaterial | null,
  lightingMode: GlobeLightingMode,
  now = new Date()
): void {
  if (!material?.uniforms) return;
  const sub = getSubsolarCoords(now);
  material.uniforms.uSunDir.value = latLngToUnitVector(sub.lat, sub.lng);
  material.uniforms.uMode.value =
    lightingMode === 'solar' ? 0.0 : lightingMode === 'day' ? 1.0 : 2.0;
}
