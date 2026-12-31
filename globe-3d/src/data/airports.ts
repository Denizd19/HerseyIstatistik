import { haversineDistanceNm } from '@/lib/flightProximity';
import type { FlightTrack } from '@/services/types';

export interface MajorAirport {
  iata: string;
  icao: string;
  name: string;
  city: string;
  countryIso2: string;
  lat: number;
  lng: number;
}

export const MAJOR_AIRPORTS: MajorAirport[] = [
  { iata: 'IST', icao: 'LTFM', name: 'İstanbul Havalimanı', city: 'İstanbul', countryIso2: 'TR', lat: 41.2753, lng: 28.7519 },
  { iata: 'SAW', icao: 'LTFJ', name: 'Sabiha Gökçen', city: 'İstanbul', countryIso2: 'TR', lat: 40.8986, lng: 29.3092 },
  { iata: 'ESB', icao: 'LTAC', name: 'Ankara Esenboğa', city: 'Ankara', countryIso2: 'TR', lat: 40.1281, lng: 32.9951 },
  { iata: 'AYT', icao: 'LTAI', name: 'Antalya Havalimanı', city: 'Antalya', countryIso2: 'TR', lat: 36.8987, lng: 30.8005 },
  { iata: 'LHR', icao: 'EGLL', name: 'London Heathrow', city: 'Londra', countryIso2: 'GB', lat: 51.47, lng: -0.4543 },
  { iata: 'FRA', icao: 'EDDF', name: 'Frankfurt Airport', city: 'Frankfurt', countryIso2: 'DE', lat: 50.0379, lng: 8.5622 },
  { iata: 'CDG', icao: 'LFPG', name: 'Paris Charles de Gaulle', city: 'Paris', countryIso2: 'FR', lat: 49.0097, lng: 2.5479 },
  { iata: 'AMS', icao: 'EHAM', name: 'Amsterdam Schiphol', city: 'Amsterdam', countryIso2: 'NL', lat: 52.3105, lng: 4.7683 },
  { iata: 'DXB', icao: 'OMDB', name: 'Dubai International', city: 'Dubai', countryIso2: 'AE', lat: 25.2532, lng: 55.3657 },
  { iata: 'DOH', icao: 'OTHH', name: 'Hamad International', city: 'Doha', countryIso2: 'QA', lat: 25.2731, lng: 51.6081 },
  { iata: 'JFK', icao: 'KJFK', name: 'John F. Kennedy Intl', city: 'New York', countryIso2: 'US', lat: 40.6413, lng: -73.7781 },
  { iata: 'LAX', icao: 'KLAX', name: 'Los Angeles Intl', city: 'Los Angeles', countryIso2: 'US', lat: 33.9416, lng: -118.4085 },
  { iata: 'ORD', icao: 'KORD', name: "Chicago O'Hare", city: 'Chicago', countryIso2: 'US', lat: 41.9742, lng: -87.9073 },
  { iata: 'HND', icao: 'RJTT', name: 'Tokyo Haneda', city: 'Tokyo', countryIso2: 'JP', lat: 35.5494, lng: 139.7798 },
  { iata: 'ICN', icao: 'RKSI', name: 'Incheon International', city: 'Seul', countryIso2: 'KR', lat: 37.4602, lng: 126.4407 },
  { iata: 'SIN', icao: 'WSSS', name: 'Singapore Changi', city: 'Singapur', countryIso2: 'SG', lat: 1.3644, lng: 103.9915 },
  { iata: 'SYD', icao: 'YSSY', name: 'Sydney Kingsford Smith', city: 'Sidney', countryIso2: 'AU', lat: -33.9399, lng: 151.1753 },
  { iata: 'GRU', icao: 'SBGR', name: 'São Paulo Guarulhos', city: 'São Paulo', countryIso2: 'BR', lat: -23.4356, lng: -46.4731 },
];

export interface AirportDepartureItem {
  flight: FlightTrack;
  distanceNm: number;
  statusTr: 'Tırmanışta' | 'Seyirde' | 'Yakın Çıkış';
}

/**
 * Computes live departures/nearby outbound traffic for a clicked airport
 * from the active telemetry set (matching origin IATA or within radiusNm).
 */
export function getAirportLiveDepartures(
  airport: MajorAirport,
  flights: FlightTrack[],
  radiusNm = 120,
  limit = 16
): AirportDepartureItem[] {
  const out: AirportDepartureItem[] = [];
  for (const f of flights) {
    const dist = haversineDistanceNm(airport.lat, airport.lng, f.lat, f.lng);
    const originMatch =
      f.origin.toUpperCase() === airport.iata || f.origin.toUpperCase() === airport.icao;
    if (!originMatch && dist > radiusNm) continue;
    const statusTr: AirportDepartureItem['statusTr'] =
      f.altitudeM < 4500 ? 'Tırmanışta' : dist <= 45 ? 'Yakın Çıkış' : 'Seyirde';
    out.push({
      flight: f,
      distanceNm: Number(dist.toFixed(1)),
      statusTr,
    });
  }
  out.sort((a, b) => a.distanceNm - b.distanceNm);
  return out.slice(0, limit);
}
