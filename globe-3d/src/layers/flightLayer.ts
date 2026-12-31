import type { FlightArc, FlightTrack } from '@/services/types';

export function buildFlightArcs(
  flights: FlightTrack[],
  enabled: boolean,
  selectedFlightId: string | null
): FlightArc[] {
  if (!enabled) return [];

  const withRoutes = flights.filter(
    (f) => f.originLat !== f.destLat || f.originLng !== f.destLng
  );

  // Show highlighted selected route + top 14 featured intercontinental arcs for 60 FPS clarity
  const featured = withRoutes
    .filter((f, idx) => f.id === selectedFlightId || idx < 14)
    .slice(0, 16);

  return featured.map((f) => ({
    id: f.id,
    callsign: f.callsign,
    startLat: f.originLat,
    startLng: f.originLng,
    endLat: f.destLat,
    endLng: f.destLng,
    origin: f.origin,
    destination: f.destination,
    color:
      f.id === selectedFlightId
        ? ['#fbbf24', '#f43f5e']
        : ['rgba(6, 182, 212, 0.25)', 'rgba(56, 189, 248, 0.85)'],
  }));
}
