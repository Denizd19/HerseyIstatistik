export interface ClusterableMarker {
  id: string;
  lat: number;
  lng: number;
  altitude: number;
  color: string;
  label: string;
  kind: string;
}

export interface ClusteredEntry<T extends ClusterableMarker> {
  isCluster: boolean;
  id: string;
  lat: number;
  lng: number;
  altitude: number;
  color: string;
  label: string;
  members: T[];
}

/**
 * Proximity Combining: merges nearby markers into a single badge when zoomed out
 * (altitude >= 1.25) and automatically separates them as the user zooms closer.
 */
export function clusterHtmlMarkers<T extends ClusterableMarker>(
  markers: T[],
  altitude: number
): ClusteredEntry<T>[] {
  if (altitude < 1.25 || markers.length <= 1) {
    return markers.map((m) => ({
      isCluster: false,
      id: m.id,
      lat: m.lat,
      lng: m.lng,
      altitude: m.altitude,
      color: m.color,
      label: m.label,
      members: [m],
    }));
  }

  const thresholdDeg = altitude > 2.2 ? 14 : 8.5;
  const clusters: ClusteredEntry<T>[] = [];

  for (const m of markers) {
    // Keep ISS and heading-rotated aircraft icons unclustered for immediate clarity
    if (m.kind === 'iss' || m.kind === 'flight') {
      clusters.push({
        isCluster: false,
        id: m.id,
        lat: m.lat,
        lng: m.lng,
        altitude: m.altitude,
        color: m.color,
        label: m.label,
        members: [m],
      });
      continue;
    }

    const existing = clusters.find(
      (c) =>
        c.members[0]?.kind !== 'iss' &&
        c.members[0]?.kind !== 'flight' &&
        Math.hypot(c.lat - m.lat, c.lng - m.lng) <= thresholdDeg
    );

    if (existing) {
      const n = existing.members.length;
      existing.lat = (existing.lat * n + m.lat) / (n + 1);
      existing.lng = (existing.lng * n + m.lng) / (n + 1);
      existing.members.push(m);
      existing.isCluster = true;
      existing.label = `${existing.members.length} yakın olay`;
    } else {
      clusters.push({
        isCluster: false,
        id: m.id,
        lat: m.lat,
        lng: m.lng,
        altitude: m.altitude,
        color: m.color,
        label: m.label,
        members: [m],
      });
    }
  }

  return clusters;
}
