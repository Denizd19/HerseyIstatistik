import * as THREE from 'three';
import { classifyFlightCallsign, FLIGHT_CATEGORY_META } from '@/lib/flightClassifier';
import type { FlightCategory, FlightTrack } from '@/services/types';

const MAX_INSTANCES = 10_500;
const DEG2RAD = Math.PI / 180;
const METERS_PER_DEG_LAT = 111_320;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

interface LiveFlightState {
  track: FlightTrack;
  category: FlightCategory;
  /** Currently rendered dead-reckoned coordinates */
  lat: number;
  lng: number;
  /** Smooth alignment target from latest server snapshot */
  targetLat: number;
  targetLng: number;
  headingDeg: number;
  velocityMs: number;
  altitudeM: number;
}

/**
 * Builds a crisp, low-poly commercial jet silhouette lying in the XY plane
 * with its nose pointing toward +Y and wings spanning ±X (~18 triangles).
 */
function createAirplaneGeometry(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 1.0);       // Nose tip
  s.lineTo(0.16, 0.55);   // Right forward fuselage
  s.lineTo(0.18, 0.18);   // Right wing root front
  s.lineTo(0.98, -0.22);  // Right wingtip
  s.lineTo(0.95, -0.36);  // Right wingtip trailing
  s.lineTo(0.17, -0.18);  // Right wing root rear
  s.lineTo(0.13, -0.64);  // Right tail root
  s.lineTo(0.44, -0.88);  // Right stabilizer
  s.lineTo(0.42, -0.98);  // Right stabilizer trailing
  s.lineTo(0.08, -0.86);  // Tail center right
  s.lineTo(0, -0.96);     // Tail tip
  s.lineTo(-0.08, -0.86); // Tail center left
  s.lineTo(-0.42, -0.98); // Left stabilizer trailing
  s.lineTo(-0.44, -0.88); // Left stabilizer
  s.lineTo(-0.13, -0.64); // Left tail root
  s.lineTo(-0.17, -0.18); // Left wing root rear
  s.lineTo(-0.95, -0.36); // Left wingtip trailing
  s.lineTo(-0.98, -0.22); // Left wingtip
  s.lineTo(-0.18, 0.18);  // Left wing root front
  s.lineTo(-0.16, 0.55);  // Left forward fuselage
  s.closePath();

  return new THREE.ShapeGeometry(s);
}

/**
 * Single-draw-call GPU InstancedMesh flight layer capable of rendering 10,000+ live aircraft
 * at 60-120 FPS with spherical heading orientation, callsign category colors,
 * smooth dead reckoning interpolation, and Raycaster click picking.
 */
export class FlightsInstancedLayer {
  public readonly mesh: THREE.InstancedMesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
  private readonly globeRadius: number;
  private states: LiveFlightState[] = [];
  private stateById = new Map<string, LiveFlightState>();
  private selectedId: string | null = null;
  private visibleCount = 0;

  // Reusable scratch objects (zero GC pressure inside requestAnimationFrame)
  private readonly _pos = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _east = new THREE.Vector3();
  private readonly _north = new THREE.Vector3();
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _mat = new THREE.Matrix4();
  private readonly _scale = new THREE.Vector3();
  private readonly _color = new THREE.Color();

  constructor(globeRadius: number) {
    this.globeRadius = globeRadius;
    const geometry = createAirplaneGeometry();
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_INSTANCES);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.visible = true;
  }

  public setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  public setSelectedFlightId(id: string | null): void {
    if (this.selectedId === id) return;
    this.selectedId = id;
    this.updateColors();
  }

  /**
   * Ingests a fresh server telemetry batch. Existing aircraft smoothly align from
   * their dead-reckoned coordinates toward the new snapshot instead of snapping.
   */
  public setFlights(flights: FlightTrack[], density = 1.0): void {
    const cap = Math.min(
      MAX_INSTANCES,
      Math.max(100, Math.round(flights.length * Math.max(0.25, Math.min(1, density))))
    );
    const slice = flights.slice(0, cap);

    const nextStates: LiveFlightState[] = new Array(slice.length);
    const nextMap = new Map<string, LiveFlightState>();

    for (let i = 0; i < slice.length; i++) {
      const f = slice[i]!;
      const prev = this.stateById.get(f.id);
      const category = f.category ?? classifyFlightCallsign(f.callsign);

      // If previous dead-reckoned position is close (< 4°), keep it and smoothly align
      const canBlend =
        prev &&
        Math.abs(prev.lat - f.lat) < 4 &&
        Math.abs(prev.lng - f.lng) < 4;

      const entry: LiveFlightState = {
        track: { ...f, category },
        category,
        lat: canBlend ? prev.lat : f.lat,
        lng: canBlend ? prev.lng : f.lng,
        targetLat: f.lat,
        targetLng: f.lng,
        headingDeg: f.headingDeg,
        velocityMs: f.velocityMs,
        altitudeM: f.altitudeM,
      };
      nextStates[i] = entry;
      nextMap.set(f.id, entry);
    }

    this.states = nextStates;
    this.stateById = nextMap;
    this.visibleCount = nextStates.length;
    this.mesh.count = this.visibleCount;

    this.updateColors();
    this.writeInstanceMatrices();
  }

  private updateColors(): void {
    for (let i = 0; i < this.visibleCount; i++) {
      const st = this.states[i]!;
      if (st.track.id === this.selectedId) {
        this._color.set('#fde047');
      } else {
        this._color.set(FLIGHT_CATEGORY_META[st.category].colorHex);
      }
      this.mesh.setColorAt(i, this._color);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  /**
   * Advances every aircraft along its velocity & heading (Dead Reckoning) and
   * smoothly blends any drift toward the latest server snapshot.
   */
  public step(dtSec: number, cameraAltitude = 2.0): void {
    if (!this.mesh.visible || this.visibleCount === 0) return;
    const dt = Math.min(0.08, Math.max(0.004, dtSec));
    const blend = Math.min(1, dt * 1.4);

    // Subtle visual scaling with zoom level so planes stay crisp both zoomed out & zoomed in
    const zoomScale = Math.max(0.32, Math.min(1.15, cameraAltitude * 0.44));

    for (let i = 0; i < this.visibleCount; i++) {
      const st = this.states[i]!;
      const hdgRad = st.headingDeg * DEG2RAD;
      const distMeters = st.velocityMs * dt;
      const dLat = (distMeters * Math.cos(hdgRad)) / METERS_PER_DEG_LAT;
      const cosLat = Math.max(0.18, Math.cos(st.lat * DEG2RAD));
      const dLng = (distMeters * Math.sin(hdgRad)) / (METERS_PER_DEG_LAT * cosLat);

      // Advance both target and rendered position by dead reckoning
      st.targetLat = Math.max(-85, Math.min(85, st.targetLat + dLat));
      st.targetLng = ((((st.targetLng + dLng + 180) % 360) + 360) % 360) - 180;

      st.lat += (st.targetLat - st.lat) * blend;
      let lngDiff = st.targetLng - st.lng;
      if (lngDiff > 180) lngDiff -= 360;
      if (lngDiff < -180) lngDiff += 360;
      st.lng = ((((st.lng + lngDiff * blend + 180) % 360) + 360) % 360) - 180;

      // Sync latest coordinates on track object for accurate drawer readout
      st.track.lat = st.lat;
      st.track.lng = st.lng;

      this.writeSingleMatrix(i, st, zoomScale);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private writeInstanceMatrices(zoomScale = 0.85): void {
    for (let i = 0; i < this.visibleCount; i++) {
      this.writeSingleMatrix(i, this.states[i]!, zoomScale);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private writeSingleMatrix(index: number, st: LiveFlightState, zoomScale: number): void {
    const phi = (90 - st.lat) * DEG2RAD;
    const theta = (90 - st.lng) * DEG2RAD;
    const altFrac = 0.016 + Math.min(0.036, (st.altitudeM / 15_000) * 0.032);
    const r = this.globeRadius * (1 + altFrac);

    const sinPhi = Math.sin(phi);
    this._pos.set(
      r * sinPhi * Math.cos(theta),
      r * Math.cos(phi),
      r * sinPhi * Math.sin(theta)
    );

    this._up.copy(this._pos).normalize();
    this._east.crossVectors(Y_AXIS, this._up);
    if (this._east.lengthSq() < 1e-6) {
      this._east.set(1, 0, 0);
    } else {
      this._east.normalize();
    }
    this._north.crossVectors(this._up, this._east).normalize();

    const hdgRad = st.headingDeg * DEG2RAD;
    this._fwd
      .copy(this._north)
      .multiplyScalar(Math.cos(hdgRad))
      .addScaledVector(this._east, Math.sin(hdgRad))
      .normalize();

    this._right.crossVectors(this._fwd, this._up).normalize();

    const isSelected = st.track.id === this.selectedId;
    const catScale = FLIGHT_CATEGORY_META[st.category].scale;
    const planeSize = this.globeRadius * 0.0115 * zoomScale * catScale * (isSelected ? 1.7 : 1.0);

    this._mat.makeBasis(this._right, this._fwd, this._up);
    this._scale.set(planeSize, planeSize, planeSize);
    this._mat.scale(this._scale);
    this._mat.setPosition(this._pos);

    this.mesh.setMatrixAt(index, this._mat);
  }

  /**
   * Raycasts against all 10,000+ instanced aircraft in a single Three.js call.
   */
  public pickFlight(raycaster: THREE.Raycaster): FlightTrack | null {
    if (!this.mesh.visible || this.visibleCount === 0) return null;
    const hits = raycaster.intersectObject(this.mesh, false);
    const first = hits[0];
    if (first && typeof first.instanceId === 'number') {
      return this.states[first.instanceId]?.track ?? null;
    }
    return null;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
