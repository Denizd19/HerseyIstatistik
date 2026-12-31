import { MAJOR_AIRPORTS, type MajorAirport } from '@/data/airports';
import { searchCities } from '@/lib/cityCatalog';
import { ISO3_TO_ISO2 } from '@/lib/newsDedupe';
import { ELECTIONS_2027 } from '@/services/electionsService';
import type {
  CityInfo,
  CountryMacroStat,
  EarthquakeEvent,
  EonetEvent,
  FlightTrack,
  LiveWebcamItem,
  SubmarineCable,
} from '@/services/types';

export type OmniResultKind =
  | 'country'
  | 'city'
  | 'flight'
  | 'airport'
  | 'camera'
  | 'earthquake'
  | 'eonet'
  | 'cable'
  | 'election';

export interface OmniSearchHit {
  id: string;
  kind: OmniResultKind;
  title: string;
  subtitle: string;
  badge: string;
  lat: number;
  lng: number;
  payload:
    | { kind: 'country'; data: CountryMacroStat }
    | { kind: 'city'; data: CityInfo }
    | { kind: 'flight'; data: FlightTrack }
    | { kind: 'airport'; data: MajorAirport }
    | { kind: 'camera'; data: LiveWebcamItem }
    | { kind: 'earthquake'; data: EarthquakeEvent }
    | { kind: 'eonet'; data: EonetEvent }
    | { kind: 'cable'; data: SubmarineCable }
    | { kind: 'election'; country: CountryMacroStat };
}

export interface OmniSearchSources {
  countries: CountryMacroStat[];
  cities?: CityInfo[];
  flights: FlightTrack[];
  cameras: LiveWebcamItem[];
  earthquakes: EarthquakeEvent[];
  eonetEvents: EonetEvent[];
  cables: SubmarineCable[];
}

/**
 * Pure client-side Omni-Search across 6+ live telemetry categories with zero extra API calls.
 */
export function searchOmniIndex(
  query: string,
  sources: OmniSearchSources,
  limit = 16
): OmniSearchHit[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  const out: OmniSearchHit[] = [];

  // 1) Countries (TR name, ISO3, ISO2)
  let countryCount = 0;
  for (const c of sources.countries) {
    const iso2 = ISO3_TO_ISO2[c.iso3.toUpperCase()] ?? '';
    if (
      !q ||
      c.nameTr.toLocaleLowerCase('tr-TR').includes(q) ||
      c.iso3.toLowerCase().includes(q) ||
      (iso2 && iso2.toLowerCase() === q)
    ) {
      out.push({
        id: `country-${c.iso3}`,
        kind: 'country',
        title: c.nameTr,
        subtitle: `${c.region} • Nüfus: ${(c.population / 1e6).toFixed(1)}M`,
        badge: c.iso3,
        lat: c.lat,
        lng: c.lng,
        payload: { kind: 'country', data: c },
      });
      countryCount += 1;
      if (countryCount >= (q ? 5 : 3)) break;
    }
  }

  // 1b) Cities (accent-tolerant name / asciiName / admin1 / country match)
  if (q && sources.cities && sources.cities.length > 0) {
    for (const c of searchCities(query, sources.cities, 6)) {
      out.push({
        id: `city-${c.id}`,
        kind: 'city',
        title: `${c.name}, ${c.countryName}`,
        subtitle: `${c.admin1 ? `${c.admin1} • ` : ''}Nüfus: ${c.population.toLocaleString('tr-TR')}${c.isCapital ? ' • Başkent' : ''}`,
        badge: 'ŞEHİR',
        lat: c.lat,
        lng: c.lng,
        payload: { kind: 'city', data: c },
      });
    }
  }

  // 2) Live Cameras (city, country, title, provider)
  let camCount = 0;
  for (const cam of sources.cameras) {
    if (
      !q ||
      cam.city.toLocaleLowerCase('tr-TR').includes(q) ||
      cam.countryName.toLocaleLowerCase('tr-TR').includes(q) ||
      cam.title.toLocaleLowerCase('tr-TR').includes(q) ||
      cam.provider.toLocaleLowerCase('tr-TR').includes(q)
    ) {
      out.push({
        id: `cam-${cam.id}`,
        kind: 'camera',
        title: cam.title,
        subtitle: `${cam.city}, ${cam.countryName} • ${cam.provider}`,
        badge: cam.streamType.toUpperCase(),
        lat: cam.lat,
        lng: cam.lng,
        payload: { kind: 'camera', data: cam },
      });
      camCount += 1;
      if (camCount >= (q ? 4 : 2)) break;
    }
  }

  // 3) Live Flights (callsign, icao24, origin/destination)
  if (q.length >= 2) {
    let fCount = 0;
    for (const f of sources.flights) {
      if (
        f.callsign.toLowerCase().includes(q) ||
        (f.icao24 ?? f.id).toLowerCase().includes(q) ||
        f.origin.toLowerCase().includes(q) ||
        f.destination.toLowerCase().includes(q)
      ) {
        out.push({
          id: `flt-${f.id}`,
          kind: 'flight',
          title: `${f.callsign} (${f.origin} → ${f.destination})`,
          subtitle: `${Math.round(f.altitudeM * 3.28084).toLocaleString('tr-TR')} ft • ${Math.round(f.velocityMs * 1.94384)} kt`,
          badge: 'UÇUŞ',
          lat: f.lat,
          lng: f.lng,
          payload: { kind: 'flight', data: f },
        });
        fCount += 1;
        if (fCount >= 4) break;
      }
    }
  }

  // 4) Major Airports
  let apCount = 0;
  for (const ap of MAJOR_AIRPORTS) {
    if (
      !q ||
      ap.iata.toLowerCase().includes(q) ||
      ap.icao.toLowerCase().includes(q) ||
      ap.city.toLocaleLowerCase('tr-TR').includes(q) ||
      ap.name.toLocaleLowerCase('tr-TR').includes(q)
    ) {
      out.push({
        id: `ap-${ap.iata}`,
        kind: 'airport',
        title: `${ap.iata} — ${ap.name}`,
        subtitle: `${ap.city} (${ap.countryIso2}) • ICAO: ${ap.icao}`,
        badge: 'HAVALİMANI',
        lat: ap.lat,
        lng: ap.lng,
        payload: { kind: 'airport', data: ap },
      });
      apCount += 1;
      if (apCount >= (q ? 3 : 2)) break;
    }
  }

  // 5) Earthquakes & EONET Disasters
  if (q.length >= 2) {
    let eqCount = 0;
    for (const eq of sources.earthquakes) {
      if (eq.place.toLocaleLowerCase('tr-TR').includes(q) || q.includes('deprem')) {
        out.push({
          id: `eq-${eq.id}`,
          kind: 'earthquake',
          title: `M ${eq.mag.toFixed(1)} — ${eq.place}`,
          subtitle: `Derinlik: ${eq.depthKm.toFixed(1)} km`,
          badge: 'DEPREM',
          lat: eq.lat,
          lng: eq.lng,
          payload: { kind: 'earthquake', data: eq },
        });
        eqCount += 1;
        if (eqCount >= 3) break;
      }
    }

    let eoCount = 0;
    for (const ev of sources.eonetEvents) {
      if (
        ev.title.toLocaleLowerCase('tr-TR').includes(q) ||
        ev.categoryLabelTr.toLocaleLowerCase('tr-TR').includes(q) ||
        q.includes('afet') ||
        q.includes('yangın') ||
        q.includes('yangin')
      ) {
        out.push({
          id: `eo-${ev.id}`,
          kind: 'eonet',
          title: ev.title,
          subtitle: `${ev.categoryLabelTr} • NASA EONET`,
          badge: 'AFET',
          lat: ev.lat,
          lng: ev.lng,
          payload: { kind: 'eonet', data: ev },
        });
        eoCount += 1;
        if (eoCount >= 3) break;
      }
    }
  }

  // 6) Submarine Cables
  if (q.length >= 2) {
    let cabCount = 0;
    for (const c of sources.cables) {
      if (
        c.name.toLocaleLowerCase('tr-TR').includes(q) ||
        c.countries.some((cn) => cn.toLocaleLowerCase('tr-TR').includes(q)) ||
        q.includes('kablo')
      ) {
        const mid = c.coordinates[Math.floor(c.coordinates.length / 2)] ?? [20, 0];
        out.push({
          id: `cab-${c.id}`,
          kind: 'cable',
          title: c.name,
          subtitle: `${c.lengthKm.toLocaleString('tr-TR')} km • ${c.capacityTbps} Tbps`,
          badge: 'KABLO',
          lat: mid[0],
          lng: mid[1],
          payload: { kind: 'cable', data: c },
        });
        cabCount += 1;
        if (cabCount >= 3) break;
      }
    }
  }

  // 7) 2027 Elections
  if (q.length >= 2) {
    let elCount = 0;
    for (const el of ELECTIONS_2027) {
      if (
        el.hasElectionIn2027 &&
        (el.countryNameTr.toLocaleLowerCase('tr-TR').includes(q) ||
          el.electionType.toLocaleLowerCase('tr-TR').includes(q) ||
          q.includes('seçim') ||
          q.includes('secim') ||
          q.includes('2027'))
      ) {
        const countryObj = sources.countries.find((c) => c.iso3 === el.countryIso3);
        if (countryObj) {
          out.push({
            id: `el-${el.countryIso3}`,
            kind: 'election',
            title: `2027 Seçimi: ${el.countryNameTr}`,
            subtitle: `${el.dateOrWindow} • ${el.status}`,
            badge: '2027',
            lat: countryObj.lat,
            lng: countryObj.lng,
            payload: { kind: 'election', country: countryObj },
          });
          elCount += 1;
          if (elCount >= 3) break;
        }
      }
    }
  }

  return out.slice(0, limit);
}
