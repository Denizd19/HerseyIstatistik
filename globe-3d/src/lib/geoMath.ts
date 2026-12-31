const DEG2RAD = Math.PI / 180;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * three-globe polar2Cartesian ile birebir aynı birim vektör:
 * Başlangıç meridyeni (lng=0) +Z ekseninde, 90°D (lng=90) +X eksenindedir.
 */
export function latLngToUnitCoords(lat: number, lng: number): Vec3Like {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (90 - lng) * DEG2RAD;
  return {
    x: Math.sin(phi) * Math.cos(theta),
    y: Math.cos(phi),
    z: Math.sin(phi) * Math.sin(theta),
  };
}

/**
 * Küre üstünde (veya hemen üzerinde) bir noktanın verilen kamera konumundan
 * ufkun arkasında kalmadan görülebilir olup olmadığını döndürür.
 */
export function isPointVisibleFromCamera(
  lat: number,
  lng: number,
  radiusScale: number,
  cameraPos: Vec3Like
): boolean {
  const u = latLngToUnitCoords(lat, lng);
  const px = u.x * radiusScale;
  const py = u.y * radiusScale;
  const pz = u.z * radiusScale;
  return u.x * (cameraPos.x - px) + u.y * (cameraPos.y - py) + u.z * (cameraPos.z - pz) > 0;
}

/**
 * [lat, lng] dizisini ±180° antimeridyen geçişlerinde parçalara ayırır.
 * Böylece 2D SVG haritasında Pasifik boyunca düz çizgi çekilmez.
 */
export function splitCoordinatesAtAntimeridian(
  coordinates: ReadonlyArray<readonly [number, number]>,
  maxJumpDeg = 180
): Array<Array<[number, number]>> {
  if (coordinates.length === 0) return [];
  const segments: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [
    [coordinates[0]![0], coordinates[0]![1]],
  ];

  for (let i = 1; i < coordinates.length; i++) {
    const prev = coordinates[i - 1]!;
    const curr = coordinates[i]!;
    if (Math.abs(curr[1] - prev[1]) > maxJumpDeg) {
      if (current.length >= 2) segments.push(current);
      current = [[curr[0], curr[1]]];
    } else {
      current.push([curr[0], curr[1]]);
    }
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}

/**
 * İki boylam arasındaki en kısa farkı [-180, 180] aralığında hesaplar.
 */
export function shortestLngDelta(fromLng: number, toLng: number): number {
  let diff = (toLng - fromLng) % 360;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
}
