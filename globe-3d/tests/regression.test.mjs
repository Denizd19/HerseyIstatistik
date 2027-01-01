import './alias-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

import { readFiniteNumberParam } from '../src/lib/urlParams.ts';
import { ADSB_PROVIDER_SPECS } from '../src/lib/adsbProviders.ts';
import { cacheGet, cacheSet, publishChannel, subscribeChannel } from '../src/lib/redisPubSub.ts';
import { getAirportLiveDepartures, MAJOR_AIRPORTS } from '../src/data/airports.ts';
import { FLIGHT_ICON_MAPPING, getAltitudeColor } from '../src/lib/webglCapabilities.ts';
import { getCountryMinimumWage } from '../src/services/minimumWageService.ts';
import { CURATED_CITY_CAMERAS, getServerCameraById } from '../src/lib/cameraCatalog.ts';
import { checkAiRateLimit, validateAiInput } from '../src/lib/aiRateLimit.ts';
import { getOrFetchCached } from '../src/lib/serverCache.ts';
import { ISO3_TO_ISO2 } from '../src/lib/newsDedupe.ts';
import { searchOmniIndex } from '../src/lib/omniSearch.ts';
import { computeCountryComparisonRows } from '../src/lib/countryCompare.ts';
import { parseSceneDeepLink, serializeSceneDeepLink } from '../src/lib/deepLink.ts';
import { buildDeterministicLocalAnalysis } from '../src/lib/aiBriefing.ts';
import { DEFAULT_LAYERS } from '../src/store/useGlobeStore.ts';
import {
  clearUserPrefs,
  loadUserPrefs,
  saveUserPrefs,
  USER_PREFS_STORAGE_KEY,
} from '../src/lib/userPrefs.ts';
import {
  latLngToUnitCoords,
  isPointVisibleFromCamera,
  splitCoordinatesAtAntimeridian,
} from '../src/lib/geoMath.ts';
import { escapeHtml } from '../src/lib/html.ts';
import {
  parseGdeltDate,
  classifyNewsCategory,
  classifyNewsTone,
} from '../src/lib/newsUtils.ts';
import { deterministicDemographyEngine } from '../src/services/demographyCounterService.ts';
import { useGlobeStore } from '../src/store/useGlobeStore.ts';
import {
  getCountryMetricPoint,
  getCountryMetricValue,
  getCountryMetricLabel,
} from '../src/layers/populationLayer.ts';
import {
  canonicalizeNewsUrl,
  deduplicateCountryNews,
} from '../src/lib/newsDedupe.ts';
import {
  ELECTIONS_2027,
  getActive2027Elections,
  getElection2027ForCountry,
} from '../src/services/electionsService.ts';
import connectivityRef from '../src/data/connectivity-4g-5g.json';
import sources2026 from '../src/data/sources-2026.json';
import { getConnectivityLabel } from '../src/layers/connectivityLayer.ts';
import { findNearbyFlights, haversineDistanceNm } from '../src/lib/flightProximity.ts';
import {
  advanceGreatCircle,
  clampExtrapolationDt,
  extrapolateFlightTrack,
  extrapolateSatellite,
  extrapolateVessel,
  MAX_GROUND_EXTRAPOLATION_SEC,
  MAX_SATELLITE_EXTRAPOLATION_SEC,
} from '../src/lib/deadReckoning.ts';
import {
  formatSyncAge,
  isLiveUpdateAllowed,
  nextReconnectDelayMs,
} from '../src/lib/liveRefresh.ts';

test('URL sayısal parametreleri: eksik/boş parametre 0 olmaz, 0 değeri korunur', () => {
  assert.equal(readFiniteNumberParam(new URLSearchParams('mode=2d'), 'lat'), null);
  assert.equal(readFiniteNumberParam(new URLSearchParams('lat='), 'lat'), null);
  assert.equal(readFiniteNumberParam(new URLSearchParams('lat=abc'), 'lat'), null);
  assert.equal(readFiniteNumberParam(new URLSearchParams('lat=0'), 'lat'), 0);
});

test('URL hydrate: yalnızca mode parametresi geldiğinde kamera (0,0,0.25) konumuna atlamaz', () => {
  const initialCam = { lat: 36, lng: 32, altitude: 2.15 };
  useGlobeStore.setState({ camera: { ...initialCam }, flyTarget: null, selectedYear: 2026 });

  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('mode=2d&year=2000'));
  const st = useGlobeStore.getState();
  assert.equal(st.projectionMode, '2d');
  assert.equal(st.selectedYear, 2000);
  assert.deepEqual(st.camera, initialCam);

  // Kısmi kamera parametresi de diğer eksenleri sıfırlamamalı
  useGlobeStore.setState({ camera: { ...initialCam }, flyTarget: null });
  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('lat=41&lng=29'));
  assert.deepEqual(useGlobeStore.getState().camera, { lat: 41, lng: 29, altitude: 2.15 });
  assert.deepEqual(useGlobeStore.getState().flyTarget, { lat: 41, lng: 29, altitude: 2.15 });
});

test('Güneş terminatörü vektörü three-globe meridyen ekseniyle (+Z) hizalıdır', () => {
  const pm = latLngToUnitCoords(0, 0);
  assert.ok(Math.abs(pm.x) < 1e-9 && Math.abs(pm.y) < 1e-9 && Math.abs(pm.z - 1) < 1e-9);

  const east90 = latLngToUnitCoords(0, 90);
  assert.ok(Math.abs(east90.x - 1) < 1e-9 && Math.abs(east90.z) < 1e-9);

  const north = latLngToUnitCoords(90, 0);
  assert.ok(Math.abs(north.y - 1) < 1e-9);
});

test('Küre ufkunun arkasındaki nokta kameradan görülemez', () => {
  const camAtZ = { x: 0, y: 0, z: 3 };
  assert.equal(isPointVisibleFromCamera(0, 0, 1.03, camAtZ), true);
  assert.equal(isPointVisibleFromCamera(0, 180, 1.03, camAtZ), false);
});

test('Denizaltı kablo koordinatları antimeridyende bölünür', () => {
  const segments = splitCoordinatesAtAntimeridian([
    [10, 170],
    [11, 179],
    [12, -178],
    [13, -165],
  ]);
  assert.equal(segments.length, 2);
  assert.deepEqual(segments[0], [[10, 170], [11, 179]]);
  assert.deepEqual(segments[1], [[12, -178], [13, -165]]);

  assert.deepEqual(splitCoordinatesAtAntimeridian([[10, 20], [11, 25]]), [[[10, 20], [11, 25]]]);
});

test('escapeHtml dış API metinlerindeki HTML etiketlerini etkisizleştirir', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
});

test('GDELT tarihi ve anahtar sözcük sınıflandırması gerçek alanlardan türetilir', () => {
  assert.equal(parseGdeltDate('20261227T143000Z'), '2026-12-27T14:30:00.000Z');
  assert.equal(classifyNewsCategory('Oil pipeline energy summit'), 'enerji');
  assert.equal(classifyNewsCategory('Military ceasefire and defense talks'), 'guvenlik');
  assert.equal(classifyNewsTone('Ceasefire agreement reached'), 'pozitif');
  assert.equal(classifyNewsTone('Missile attack escalates conflict'), 'gerilim');
});

test('İnternet kullanıcısı sayacı ülke nüfus referans yılına bağlı sıçramaz', () => {
  const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
  const a = deterministicDemographyEngine.computeSnapshot(
    { population: 1e9, popYear: 2024, birthRate: 15, deathRate: 8 },
    nowMs
  );
  const b = deterministicDemographyEngine.computeSnapshot(
    { population: 1e9, popYear: 2025, birthRate: 15, deathRate: 8 },
    nowMs
  );
  assert.equal(a.internetUsersNow, b.internetUsersNow);
});

test('Tarihsel metrikler sahte çarpan yerine gerçek yıllık seriyi ve doğru veri yılını döndürür', () => {
  const country = {
    iso3: 'TST',
    isoNumeric: '999',
    nameTr: 'Test',
    region: 'Test',
    population: 2_000_000,
    popYear: 2024,
    birthRate: 10,
    deathRate: 8,
    lifeExp: 70,
    whoLifeExp: null,
    gdpUsd: 50e9,
    inflationPct: 5,
    carbonIntensity: 100,
    renewablePct: 40,
    lat: 10,
    lng: 20,
    yearly: [
      { year: 1990, population: 1_000_000, gdpUsd: 10e9 },
      { year: 2024, population: 2_000_000 },
    ],
  };

  assert.deepEqual(getCountryMetricPoint(country, 'population', 1990), { value: 1_000_000, year: 1990 });
  const latestFor2026 = getCountryMetricPoint(country, 'population', 2026);
  assert.deepEqual(latestFor2026, { value: 2_000_000, year: 2024 });
  assert.equal(getCountryMetricLabel(country, 'population', 2026), 'Nüfus (2024): 2.0 Milyon');

  // 1990 için enflasyon verisi yok -> null (0 değil)
  assert.equal(getCountryMetricValue(country, 'inflation', 1990), null);
});

test('Ülke haberleri URL kanonikleştirme ve countryIso2+URL bazlı tekilleştirme yapar', () => {
  assert.equal(
    canonicalizeNewsUrl('https://www.example.com/news/123/?utm_source=x&fbclid=y'),
    'example.com/news/123'
  );
  const sample = [
    {
      id: '1',
      title: 'Ankara Enerji Zirvesi Başladı',
      summary: 'Özet',
      source: 'example.com',
      url: 'https://www.example.com/news/123?utm_source=rss',
      region: 'Avrupa',
      countryName: 'Türkiye',
      countryIso2: 'TR',
      lat: 39.9,
      lng: 32.8,
      publishedAt: '2026-12-30T10:00:00.000Z',
      category: 'enerji',
      tone: 'notr',
    },
    {
      id: '2',
      title: 'Ankara Enerji Zirvesi Başladı (Kopya)',
      summary: 'Özet',
      source: 'example.com',
      url: 'https://example.com/news/123/',
      region: 'Avrupa',
      countryName: 'Türkiye',
      countryIso2: 'TR',
      lat: 39.9,
      lng: 32.8,
      publishedAt: '2026-12-30T10:05:00.000Z',
      category: 'enerji',
      tone: 'notr',
    },
  ];
  const deduped = deduplicateCountryNews(sample, 'TR');
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].canonicalId, 'example.com/news/123');
});

test('2027 seçim takvimi zorunlu alanları içerir ve ülke ISO kodlarıyla eşleşir', () => {
  assert.ok(ELECTIONS_2027.length >= 20);
  assert.ok(getActive2027Elections().length >= 10);
  const fr = getElection2027ForCountry('FRA');
  assert.ok(fr);
  assert.equal(fr.countryIso2, 'FR');
  assert.equal(fr.hasElectionIn2027, true);
  assert.ok(fr.sourceNote.length > 10);
  const tr = getElection2027ForCountry('TUR');
  assert.ok(tr);
  assert.equal(tr.hasElectionIn2027, false);
});

test('4.5G/5G bağlantı referans veri seti şeması ve eksik ülke etiketi doğrudur', () => {
  assert.ok(Array.isArray(connectivityRef) && connectivityRef.length >= 20);
  const tr = connectivityRef.find((c) => c.iso3 === 'TUR');
  assert.ok(tr);
  assert.ok(tr.downloadMbps > 0 && tr.latencyMs > 0);
  assert.match(getConnectivityLabel(undefined), /veri.*yok/i);
});

test('Yakındaki uçaklar Haversine mesafesi (nm) ve yarıçap filtresini doğru hesaplar', () => {
  const istToAnk = haversineDistanceNm(41.01, 28.97, 39.93, 32.86);
  assert.ok(istToAnk > 170 && istToAnk < 210);
  const sampleFlights = [
    { id: 'a', callsign: 'THY101', origin: 'IST', destination: 'ESB', originLat: 41, originLng: 29, destLat: 40, destLng: 33, lat: 41.05, lng: 29.0, altitudeM: 9000, velocityMs: 240, headingDeg: 90, country: 'TR', simulated: false },
    { id: 'b', callsign: 'FDX50', origin: 'FRA', destination: 'MEM', originLat: 50, originLng: 8, destLat: 35, destLng: -90, lat: 50.0, lng: 8.5, altitudeM: 11000, velocityMs: 250, headingDeg: 270, country: 'DE', simulated: false },
  ];
  const near = findNearbyFlights(sampleFlights, 41.01, 28.97, 50, 'all');
  assert.equal(near.length, 1);
  assert.equal(near[0].flight.callsign, 'THY101');
});

test('2026 kaynak kataloğu NASA Terra bitiş uyarısını ve EIA revizyon notunu içerir', () => {
  const gibs = sources2026.find((s) => s.id === 'nasa-gibs');
  assert.ok(gibs && gibs.warning && /1 Aralık 2026/i.test(gibs.warning));
  const eia = sources2026.find((s) => s.id === 'eia-reserves');
  assert.ok(eia && /Temmuz 2026/i.test(eia.revisionDate));
});

test('ADS-B sağlayıcı matrisi 6 sağlayıcıyı (AvioADSB, adsb.lol, adsb.fi, airplanes.live, OpenSky, ADS-B Exchange) içerir', () => {
  const ids = ADSB_PROVIDER_SPECS.map((p) => p.id);
  for (const required of ['opensky', 'adsb_lol', 'adsb_fi', 'airplanes_live', 'avio_adsb', 'adsbx']) {
    assert.ok(ids.includes(required), `Eksik ADS-B sağlayıcı: ${required}`);
  }
});

test('Redis/in-memory cache ve pub/sub kanalı telemetri yayını yapar', async () => {
  await cacheSet('test:radar:key', { ok: true }, 5000);
  const hit = await cacheGet('test:radar:key');
  assert.ok(hit && hit.data.ok === true);

  let received = null;
  const unsub = subscribeChannel('test:radar:ch', (msg) => {
    received = msg;
  });
  publishChannel('test:radar:ch', { count: 42 });
  unsub();
  assert.deepEqual(received, { count: 42 });
});

test('Havalimanı canlı kalkış eşleştirme ve sprite atlas / irtifa renkleri çalışır', () => {
  const ist = MAJOR_AIRPORTS.find((a) => a.iata === 'IST');
  assert.ok(ist);
  const deps = getAirportLiveDepartures(
    ist,
    [
      {
        id: 'f1',
        icao24: '4b1801',
        callsign: 'THY1',
        origin: 'IST',
        destination: 'JFK',
        originLat: ist.lat,
        originLng: ist.lng,
        destLat: 40.64,
        destLng: -73.78,
        lat: ist.lat + 0.08,
        lng: ist.lng + 0.05,
        altitudeM: 3200,
        velocityMs: 180,
        headingDeg: 310,
        country: 'Türkiye',
        simulated: false,
      },
    ],
    120
  );
  assert.equal(deps.length, 1);
  assert.equal(deps[0].statusTr, 'Tırmanışta');
  assert.equal(FLIGHT_ICON_MAPPING.commercial.width, 64);
  assert.notEqual(getAltitudeColor(1500), getAltitudeColor(12000));
});

test('Faz 1: 2027 Fransa & İspanya seçim tarihleri ve asgari ücret UNAVAILABLE kuralları doğrudur', () => {
  const fr = getElection2027ForCountry('FRA');
  assert.ok(fr);
  assert.equal(fr.status, 'Kesinleşti');
  assert.match(fr.dateOrWindow, /11 Nisan 2027/);
  assert.match(fr.dateOrWindow, /25 Nisan 2027/);

  const es = getElection2027ForCountry('ESP');
  assert.ok(es);
  assert.equal(es.status, 'Kesinleşti');
  assert.match(es.dateOrWindow, /23 Mayıs 2027/);
  assert.match(es.sourceNote, /29 Kasım 2026/);

  const trWage = getCountryMinimumWage('TUR');
  assert.ok(trWage && trWage.currency === 'TRY' && trWage.monthlyAmount > 0);
  const itWage = getCountryMinimumWage('ITA');
  assert.ok(itWage && itWage.status === 'UNAVAILABLE' && itWage.monthlyAmount === null);
  assert.equal(getCountryMinimumWage('ZZZ'), null);
});

test('Canlı kamera kataloğu TV yayını içermez, standart ülke/şehir şemasına ve proxy kaydına uyar', () => {
  assert.ok(CURATED_CITY_CAMERAS.length >= 12);
  for (const c of CURATED_CITY_CAMERAS) {
    assert.ok(c.id && c.countryCode && c.countryName && c.city && c.provider && c.attribution);
    assert.ok(['hls', 'still', 'embed'].includes(c.streamType));
    assert.doesNotMatch(c.streamUrl, /trt\.com\.tr|france24|dwamdstream|nhkwlive|NASA-NTV/i);
    assert.ok(getServerCameraById(c.id), `Kamera proxy kaydı eksik: ${c.id}`);
  }
  assert.equal(getServerCameraById('non-existent-camera-id'), null);
});

test('AI Analizci girdi doğrulama ve IP bazlı rate limit çalışır', () => {
  assert.equal(validateAiInput('').ok, false);
  assert.equal(validateAiInput('kısa').ok, false);
  assert.equal(validateAiInput('a'.repeat(6001)).ok, false);
  assert.equal(validateAiInput('Türkiye 2026 enflasyon ve enerji verileri').ok, true);

  const key = 'test-ip-rate-limit';
  const now = Date.now();
  assert.equal(checkAiRateLimit(key, 2, 60_000, now).allowed, true);
  assert.equal(checkAiRateLimit(key, 2, 60_000, now + 100).allowed, true);
  const blocked = checkAiRateLimit(key, 2, 60_000, now + 200);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
});

test('getOrFetchCached eşzamanlı soğuk önbellek isteklerini tek upstream çağrısında birleştirir (singleflight)', async () => {
  let calls = 0;
  const key = `test:singleflight:${Date.now()}`;
  const fetcher = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 25));
    return { value: 42 };
  };

  const [a, b] = await Promise.all([
    getOrFetchCached(key, 5000, fetcher),
    getOrFetchCached(key, 5000, fetcher),
  ]);
  assert.equal(calls, 1);
  assert.equal(a.data.value, 42);
  assert.equal(b.data.value, 42);

  const c = await getOrFetchCached(key, 5000, fetcher);
  assert.equal(calls, 1);
  assert.equal(c.fromCache, true);
});

test('ISO3_TO_ISO2 kamera otomatik filtrelemesi için ana ülkeleri doğru eşler', () => {
  assert.equal(ISO3_TO_ISO2.TUR, 'TR');
  assert.equal(ISO3_TO_ISO2.NOR, 'NO');
  assert.equal(ISO3_TO_ISO2.GBR, 'GB');
  assert.equal(ISO3_TO_ISO2.JPN, 'JP');
});

test('Deep-Link v2: URL tab parametresi geçerli drawer sekmesini yükler, geçersizi reddeder', () => {
  useGlobeStore.getState().setActiveDrawerTab('overview');
  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('tab=elections-news'));
  assert.equal(useGlobeStore.getState().activeDrawerTab, 'elections-news');

  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('tab=invalid-tab'));
  assert.equal(useGlobeStore.getState().activeDrawerTab, 'elections-news');
});

test('P2-1: Omni-Search ülke, uçuş, kamera, deprem, EONET, kablo ve 2027 seçimlerini arar', () => {
  const sources = {
    countries: [
      { iso3: 'TUR', isoNumeric: '792', nameTr: 'Türkiye', region: 'Avrupa', population: 85_000_000, popYear: 2025, birthRate: 12, deathRate: 6, lifeExp: 78, whoLifeExp: 78, gdpUsd: 1.3e12, inflationPct: 35, carbonIntensity: 360, renewablePct: 45, lat: 39, lng: 35 },
      { iso3: 'FRA', isoNumeric: '250', nameTr: 'Fransa', region: 'Avrupa', population: 68_000_000, popYear: 2025, birthRate: 10, deathRate: 9, lifeExp: 83, whoLifeExp: 83, gdpUsd: 3.1e12, inflationPct: 2.1, carbonIntensity: 56, renewablePct: 26, lat: 46, lng: 2 },
    ],
    flights: [
      { id: 'f1', icao24: '4b1801', callsign: 'THY1923', origin: 'IST', destination: 'LHR', originLat: 41, originLng: 28, destLat: 51, destLng: 0, lat: 45, lng: 15, altitudeM: 10500, velocityMs: 245, headingDeg: 300, country: 'Türkiye', simulated: false },
    ],
    cameras: CURATED_CITY_CAMERAS,
    earthquakes: [
      { id: 'eq1', title: 'M 5.4 Ege', place: 'Ege Denizi', mag: 5.4, depthKm: 12, lat: 38.5, lng: 26.5, time: Date.now(), url: 'https://earthquake.usgs.gov' },
    ],
    eonetEvents: [
      { id: 'eo1', title: 'Akdeniz Orman Yangını', category: 'wildfires', categoryLabelTr: 'Orman Yangını', lat: 36.8, lng: 30.7, date: '2026-12-30', sourceUrl: 'https://eonet.gsfc.nasa.gov' },
    ],
    cables: [
      { id: 'c1', name: 'SEA-ME-WE 6', lengthKm: 19200, capacityTbps: 126, rfsYear: 2025, owners: 'Konsorsiyum', countries: ['Türkiye', 'Mısır'], color: '#38bdf8', coordinates: [[36, 30], [31, 32]], landingPoints: [] },
    ],
  };

  assert.ok(searchOmniIndex('THY1923', sources).some((h) => h.kind === 'flight'));
  assert.ok(searchOmniIndex('Tokyo', sources).some((h) => h.kind === 'camera'));
  assert.ok(searchOmniIndex('Ege', sources).some((h) => h.kind === 'earthquake'));
  assert.ok(searchOmniIndex('Yangın', sources).some((h) => h.kind === 'eonet'));
  assert.ok(searchOmniIndex('SEA-ME-WE', sources).some((h) => h.kind === 'cable'));
  assert.ok(searchOmniIndex('Fransa', sources).some((h) => h.kind === 'election'));
});

test('P2-2: Compare Mode eksik verileri UNAVAILABLE olarak işaretler ve delta % hesaplar', () => {
  const tr = { iso3: 'TUR', isoNumeric: '792', nameTr: 'Türkiye', region: 'Avrupa', population: 85_000_000, popYear: 2025, birthRate: 12, deathRate: 6, lifeExp: 78, whoLifeExp: 78, gdpUsd: 1.2e12, inflationPct: null, carbonIntensity: 360, renewablePct: 45, lat: 39, lng: 35 };
  const it = { iso3: 'ITA', isoNumeric: '380', nameTr: 'İtalya', region: 'Avrupa', population: 59_000_000, popYear: 2025, birthRate: 7, deathRate: 11, lifeExp: 83, whoLifeExp: 83, gdpUsd: 2.4e12, inflationPct: 2.0, carbonIntensity: null, renewablePct: 41, lat: 42, lng: 12 };

  const rows = computeCountryComparisonRows(tr, it, null, null, { TRY: 35, EUR: 0.92 });
  const gdpRow = rows.find((r) => r.key === 'gdp');
  assert.equal(gdpRow?.deltaPct, -50);
  const infRow = rows.find((r) => r.key === 'inflation');
  assert.equal(infRow?.aText, 'UNAVAILABLE');
  assert.equal(infRow?.deltaPct, null);
  const wageRow = rows.find((r) => r.key === 'minWage');
  assert.equal(wageRow?.bText, 'UNAVAILABLE');
  assert.match(wageRow?.aText ?? '', /\$/);
});

test('P2-3: Anomali brifingi kural tabanlı fallback boş kalmadan özet üretir', () => {
  const out = buildDeterministicLocalAnalysis(
    'Anlık Küresel Durum Özeti:\n- Son 24 saatte 120 deprem (2 adet M5+).\n- NASA EONET: 14 aktif olay.',
    'AI zaman aşımı testi'
  );
  assert.match(out, /Tek Cümlelik Özet/);
  assert.match(out, /120 deprem/);
  assert.match(out, /AI zaman aşımı testi/);
});

test('P2-4: Deep-Link v2 URL serialize/parse round-trip country, compare, tab ve cam alanlarını korur', () => {
  const params = serializeSceneDeepLink({
    mode: '2d',
    year: 2025,
    camera: { lat: 39.9, lng: 32.85, altitude: 1.25 },
    layers: { ...useGlobeStore.getState().layers, flights: true, webcams: true },
    countryIso3: 'TUR',
    compareIso3: 'DEU',
    tab: 'elections-news',
    camId: 'jp-tyo-shibuya',
  });
  const parsed = parseSceneDeepLink(params);
  assert.equal(parsed.mode, '2d');
  assert.equal(parsed.year, 2025);
  assert.equal(parsed.countryIso3, 'TUR');
  assert.equal(parsed.compareIso3, 'DEU');
  assert.equal(parsed.tab, 'elections-news');
  assert.equal(parsed.camId, 'jp-tyo-shibuya');
  assert.equal(parsed.hasAnySceneParam, true);
});

test('P2-5: Compare speed satırı eşit downloadMbps değerlerinde doğru qualityScore gösterir', () => {
  const tr = { iso3: 'TUR', isoNumeric: '792', nameTr: 'Türkiye', region: 'Avrupa', population: 85_000_000, popYear: 2025, birthRate: 12, deathRate: 6, lifeExp: 78, whoLifeExp: 78, gdpUsd: 1.2e12, inflationPct: 35, carbonIntensity: 360, renewablePct: 45, lat: 39, lng: 35 };
  const kr = { iso3: 'KOR', isoNumeric: '410', nameTr: 'Güney Kore', region: 'Asya', population: 52_000_000, popYear: 2025, birthRate: 5, deathRate: 11, lifeExp: 84, whoLifeExp: 84, gdpUsd: 1.8e12, inflationPct: 2.5, carbonIntensity: 400, renewablePct: 12, lat: 36, lng: 128 };
  const connTr = { iso2: 'TR', iso3: 'TUR', countryNameTr: 'Türkiye', downloadMbps: 56.4, uploadMbps: 18.2, latencyMs: 31, jitterMs: 8.4, coverage5gPct: 14, qualityScore: 64, updatedAt: '', sourceName: '', source: 'fallback' };
  const connKr = { iso2: 'KR', iso3: 'KOR', countryNameTr: 'Güney Kore', downloadMbps: 56.4, uploadMbps: 44.8, latencyMs: 16, jitterMs: 3.1, coverage5gPct: 94, qualityScore: 96, updatedAt: '', sourceName: '', source: 'fallback' };

  const rows = computeCountryComparisonRows(tr, kr, connTr, connKr, null);
  const speedRow = rows.find((r) => r.key === 'speed');
  assert.match(speedRow?.aText ?? '', /\(64\)/);
  assert.match(speedRow?.bText ?? '', /\(96\)/);
});

test('P2-6: Omni-Search sorgulu havalimanı eşleşmelerini 3 ile sınırlar', () => {
  const sources = {
    countries: [],
    flights: [],
    cameras: [],
    earthquakes: [],
    eonetEvents: [],
    cables: [],
  };
  const hits = searchOmniIndex('a', sources, 16);
  const airportHits = hits.filter((h) => h.kind === 'airport');
  assert.equal(airportHits.length, 3);
});

test('P2-7: hydrateFromUrlParams compare parametresini normalize eder ve yoksa temizler', () => {
  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('compare=deu'));
  assert.equal(useGlobeStore.getState().compareCountryIso3, 'DEU');

  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('compare=toolong'));
  assert.equal(useGlobeStore.getState().compareCountryIso3, null);

  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('compare=fra&mode=3d'));
  assert.equal(useGlobeStore.getState().compareCountryIso3, 'FRA');

  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('mode=3d'));
  assert.equal(useGlobeStore.getState().compareCountryIso3, null);
});

test('P2-8: AI analyze AUTH_ERROR fallback üretmez, upstream 5xx kural tabanlı fallback üretir', async () => {
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  const { POST } = await import('../src/app/api/ai/analyze/route.ts');
  const originalFetch = globalThis.fetch;
  const post = () =>
    POST(
      new Request('http://localhost/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Bu yeterince uzun bir test metnidir.', allowFallback: true }),
      })
    );
  try {
    globalThis.fetch = async () => new Response('unauthorized', { status: 401 });
    const authRes = await post();
    assert.equal(authRes.status, 502);
    const authJson = await authRes.json();
    assert.ok(authJson.error);
    assert.equal(authJson.mode, undefined);

    globalThis.fetch = async () => new Response('upstream error', { status: 500 });
    const fbRes = await post();
    assert.equal(fbRes.status, 200);
    const fbJson = await fbRes.json();
    assert.equal(fbJson.mode, 'MOCK_LOCAL');
    assert.match(fbJson.result, /Tek Cümlelik Özet/);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

test('P3-1: closeWebcam aktif kamerayı ve webcam entity seçimini birlikte temizler', () => {
  const cam = CURATED_CITY_CAMERAS[0];
  useGlobeStore.getState().openWebcam(cam);
  assert.equal(useGlobeStore.getState().activeWebcam?.id, cam.id);
  assert.equal(useGlobeStore.getState().selectedEntity?.type, 'webcam');

  useGlobeStore.getState().closeWebcam();
  assert.equal(useGlobeStore.getState().activeWebcam, null);
  assert.equal(useGlobeStore.getState().selectedEntity, null);
});

test('P3-2: closeWebcam webcam dışı seçili entityyi korur', () => {
  const country = { iso3: 'TUR', isoNumeric: '792', nameTr: 'Türkiye', region: 'Avrupa', population: 85_000_000, popYear: 2025, birthRate: 12, deathRate: 6, lifeExp: 78, whoLifeExp: 78, gdpUsd: 1.3e12, inflationPct: 35, carbonIntensity: 360, renewablePct: 45, lat: 39, lng: 35 };
  const cam = CURATED_CITY_CAMERAS[0];
  useGlobeStore.getState().openWebcam(cam);
  useGlobeStore.getState().selectEntity({ type: 'country', data: country });
  useGlobeStore.getState().closeWebcam();
  assert.equal(useGlobeStore.getState().activeWebcam, null);
  assert.equal(useGlobeStore.getState().selectedEntity?.type, 'country');
});

test('P3-3: closeEntityPanel entity ve compare durumunu temizler, URL sync temiz parametre üretir', () => {
  const country = { iso3: 'TUR', isoNumeric: '792', nameTr: 'Türkiye', region: 'Avrupa', population: 85_000_000, popYear: 2025, birthRate: 12, deathRate: 6, lifeExp: 78, whoLifeExp: 78, gdpUsd: 1.3e12, inflationPct: 35, carbonIntensity: 360, renewablePct: 45, lat: 39, lng: 35 };
  const cam = CURATED_CITY_CAMERAS[0];
  const st = useGlobeStore.getState();
  st.selectEntity({ type: 'country', data: country });
  st.setCompareCountryIso3('DEU');
  st.openWebcam(cam);
  st.selectEntity({ type: 'country', data: country });

  const before = serializeSceneDeepLink({
    mode: '3d',
    year: 2026,
    camera: useGlobeStore.getState().camera,
    layers: useGlobeStore.getState().layers,
    countryIso3: 'TUR',
    compareIso3: 'DEU',
    tab: 'overview',
    camId: cam.id,
  });
  assert.equal(before.get('country'), 'TUR');
  assert.equal(before.get('compare'), 'DEU');
  assert.equal(before.get('cam'), cam.id);

  useGlobeStore.getState().closeEntityPanel();
  useGlobeStore.getState().closeWebcam();

  const s = useGlobeStore.getState();
  assert.equal(s.selectedEntity, null);
  assert.equal(s.compareCountryIso3, null);
  assert.equal(s.activeWebcam, null);

  const after = serializeSceneDeepLink({
    mode: '3d',
    year: 2026,
    camera: s.camera,
    layers: s.layers,
    countryIso3: s.selectedEntity?.type === 'country' ? s.selectedEntity.data.iso3 : null,
    compareIso3: s.compareCountryIso3,
    tab: s.activeDrawerTab,
    camId: s.activeWebcam?.id ?? null,
  });
  assert.equal(after.get('country'), null);
  assert.equal(after.get('compare'), null);
  assert.equal(after.get('tab'), null);
  assert.equal(after.get('cam'), null);

  const reparsed = parseSceneDeepLink(after);
  assert.equal(reparsed.countryIso3, undefined);
  assert.equal(reparsed.compareIso3, undefined);
  assert.equal(reparsed.camId, undefined);
});

test('P4-1 dead-reckoning: great-circle north/east advance and degenerate inputs', () => {
  const north = advanceGreatCircle(0, 0, 0, 100, 100);
  // ~10 km north at 100 m/s for 100 s ≈ 0.0899° latitude, longitude unchanged
  assert.ok(Math.abs(north.lat - 0.08993) < 0.001, `lat=${north.lat}`);
  assert.ok(Math.abs(north.lng) < 1e-6, `lng=${north.lng}`);

  const east = advanceGreatCircle(0, 0, 90, 100, 100);
  assert.ok(Math.abs(east.lat) < 1e-6, `lat=${east.lat}`);
  assert.ok(Math.abs(east.lng - 0.08993) < 0.001, `lng=${east.lng}`);

  const same = advanceGreatCircle(10, 20, 45, 250, 0);
  assert.deepEqual(same, { lat: 10, lng: 20 });
  const noSpeed = advanceGreatCircle(10, 20, 45, 0, 60);
  assert.deepEqual(noSpeed, { lat: 10, lng: 20 });
});

test('P4-2 dead-reckoning: flight extrapolation clamps to 30s and preserves identity', () => {
  const flight = {
    id: 'f1',
    callsign: 'THY123',
    lat: 40, lng: 30,
    velocityMs: 250,
    headingDeg: 90,
    origin: 'IST', destination: 'DXB',
    originLat: 0, originLng: 0, destLat: 0, destLng: 0,
    altitudeM: 10000, country: 'TR', simulated: false,
  };
  const d30 = extrapolateFlightTrack(flight, 30);
  const d999 = extrapolateFlightTrack(flight, 999);
  // Both clamp to MAX_GROUND_EXTRAPOLATION_SEC → identical position
  assert.equal(d30.lat, d999.lat);
  assert.equal(d30.lng, d999.lng);
  assert.ok(d30.lng > 30, `expected eastward advance, got lng=${d30.lng}`);

  const stationary = { ...flight, velocityMs: 0 };
  assert.equal(extrapolateFlightTrack(stationary, 20), stationary);
  assert.equal(clampExtrapolationDt(-5, 30), 0);
  assert.equal(clampExtrapolationDt(999, MAX_GROUND_EXTRAPOLATION_SEC), MAX_GROUND_EXTRAPOLATION_SEC);
});

test('P4-3 dead-reckoning: vessel knots→m/s conversion moves along heading', () => {
  const vessel = {
    id: 'v1', name: 'MV Test', vesselType: 'Konteyner',
    lat: 0, lng: 0, headingDeg: 90, speedKnots: 10,
    originPort: 'A', destPort: 'B', flag: 'TR',
  };
  const moved = extrapolateVessel(vessel, 30);
  assert.ok(moved.lng > 0.0005 && moved.lng < 0.01, `lng=${moved.lng}`);
  assert.ok(Math.abs(moved.lat) < 1e-6);
  assert.equal(extrapolateVessel(vessel, 0), vessel);
});

test('P4-4 dead-reckoning: satellite follows orbitPath with 95s steps from index 24', () => {
  const orbitPath = Array.from({ length: 45 }, (_, i) => ({
    lat: 10 + i * 0.5,
    lng: 20 + i * 2,
    alt: 0.1,
  }));
  // index 24 → lat 22, lng 68 (the "now" anchor)
  const sat = {
    id: 's1', noradId: 1, name: 'T', category: 'ISS',
    lat: 22, lng: 68, altitudeKm: 400, velocityKmh: 27000,
    swathKm: 100, orbitPath, color: '#fff',
  };
  const oneStep = extrapolateSatellite(sat, 95);
  assert.ok(Math.abs(oneStep.lat - orbitPath[25].lat) < 1e-9);
  assert.ok(Math.abs(oneStep.lng - orbitPath[25].lng) < 1e-9);

  const halfStep = extrapolateSatellite(sat, 47.5);
  assert.ok(Math.abs(halfStep.lat - (orbitPath[24].lat + orbitPath[25].lat) / 2) < 1e-9);

  // dt is capped at MAX_SATELLITE_EXTRAPOLATION_SEC (360s) → index 24 + 360/95
  const capped = extrapolateSatellite(sat, MAX_SATELLITE_EXTRAPOLATION_SEC);
  const beyond = extrapolateSatellite(sat, MAX_SATELLITE_EXTRAPOLATION_SEC * 10);
  assert.equal(capped.lat, beyond.lat);
  assert.equal(capped.lng, beyond.lng);
  // idx = 27.789 → interpolated between orbitPath[27] and [28]
  const idx = 24 + MAX_SATELLITE_EXTRAPOLATION_SEC / 95;
  const i0 = Math.floor(idx);
  const t = idx - i0;
  const expLat = orbitPath[i0].lat + (orbitPath[i0 + 1].lat - orbitPath[i0].lat) * t;
  assert.ok(Math.abs(capped.lat - expLat) < 1e-9, `lat=${capped.lat} exp=${expLat}`);
  assert.equal(extrapolateSatellite(sat, 0), sat);
});

test('P4-5 live-refresh gate: visibility + pause matrix', () => {
  assert.equal(isLiveUpdateAllowed(false, false), true);
  assert.equal(isLiveUpdateAllowed(true, false), false);
  assert.equal(isLiveUpdateAllowed(false, true), false);
  assert.equal(isLiveUpdateAllowed(true, true), false);
});

test('P4-6 SSE backoff: exponential, capped, safe on invalid attempts', () => {
  assert.equal(nextReconnectDelayMs(1), 2000);
  assert.equal(nextReconnectDelayMs(2), 4000);
  assert.equal(nextReconnectDelayMs(3), 8000);
  assert.equal(nextReconnectDelayMs(4), 16000);
  assert.equal(nextReconnectDelayMs(5), 30000);
  assert.equal(nextReconnectDelayMs(6), 30000);
  assert.equal(nextReconnectDelayMs(0), 2000);
  assert.equal(nextReconnectDelayMs(-3), 2000);
  assert.equal(nextReconnectDelayMs(1, 500, 5000), 1000);
  assert.equal(nextReconnectDelayMs(10, 500, 5000), 5000);
});

test('P4-7 sync age label formatting', () => {
  assert.equal(formatSyncAge(5), '5 sn önce');
  assert.equal(formatSyncAge(59), '59 sn önce');
  assert.equal(formatSyncAge(90), '1 dk önce');
  assert.equal(formatSyncAge(7200), '2 sa önce');
  assert.equal(formatSyncAge(-1), '—');
  assert.equal(formatSyncAge(NaN), '—');
});

// ---------- P5: City LOD layer + detail API ----------
import {
  cityLodTierForAltitude,
  cityLodTierForZoom,
  selectCitiesForLod,
  selectCitiesInBounds,
  searchCities,
} from '../src/lib/cityCatalog.ts';
import { GET as cityDetailGET } from '../src/app/api/cities/detail/route.ts';

const mkCity = (over) => ({
  id: 'c1',
  name: 'Testville',
  asciiName: 'Testville',
  countryIso2: 'TR',
  countryIso3: 'TUR',
  countryName: 'Turkey',
  admin1: null,
  lat: 0,
  lng: 0,
  population: 1000,
  timezone: 'UTC',
  isCapital: false,
  rank: 5,
  ...over,
});

test('P5-1 city LOD thresholds (3D altitude + 2D zoom)', () => {
  assert.equal(cityLodTierForAltitude(2.0), 'far');
  assert.equal(cityLodTierForAltitude(1.1), 'far');
  assert.equal(cityLodTierForAltitude(1.09), 'mid');
  assert.equal(cityLodTierForAltitude(0.9), 'mid');
  assert.equal(cityLodTierForAltitude(0.45), 'mid');
  assert.equal(cityLodTierForAltitude(0.44), 'near');
  assert.equal(cityLodTierForAltitude(0.1), 'near');
  assert.equal(cityLodTierForZoom(3.0), 'far');
  assert.equal(cityLodTierForZoom(4.5), 'mid');
  assert.equal(cityLodTierForZoom(6.5), 'near');
  assert.equal(cityLodTierForZoom(10), 'near');
});

test('P5-2 selectCitiesForLod: far=capitals/megacities, mid/near=viewport+rank', () => {
  const capital = mkCity({ id: 'cap', name: 'Ankara', isCapital: true, lat: 40, lng: 33, population: 5e6 });
  const mega = mkCity({ id: 'mega', name: 'Istanbul', lat: 41, lng: 29, population: 15e6, rank: 1 });
  const smallFar = mkCity({ id: 'sf', name: 'Smallville', lat: -30, lng: -60, population: 50e3, rank: 500 });
  const inView = mkCity({ id: 'iv', name: 'Nearburg', lat: 2, lng: 1, population: 200e3, rank: 20 });
  const lowRank = mkCity({ id: 'lr', name: 'Lowrank', lat: 2, lng: 1, population: 10e3, rank: 60 });
  const all = [capital, mega, smallFar, inView, lowRank];
  const view = { lat: 0, lng: 0, radiusDeg: 15 };

  const far = selectCitiesForLod(all, 'far', view);
  assert.ok(far.some((c) => c.id === 'cap'));
  assert.ok(far.some((c) => c.id === 'mega'));
  assert.ok(!far.some((c) => c.id === 'sf'), 'far tier must ignore viewport');

  const mid = selectCitiesForLod(all, 'mid', view);
  assert.ok(mid.some((c) => c.id === 'iv'));
  assert.ok(!mid.some((c) => c.id === 'sf'), 'mid must filter by viewport');
  assert.ok(!mid.some((c) => c.id === 'lr'), 'mid must cap rank<=30');

  const near = selectCitiesForLod(all, 'near', view);
  assert.ok(near.some((c) => c.id === 'lr'), 'near keeps all viewport cities');
  assert.ok(!near.some((c) => c.id === 'sf'), 'near still viewport-limited');
});

test('P5-2b selectCitiesInBounds respects lat/lng bbox', () => {
  const inside = mkCity({ id: 'in', name: 'Inside', lat: 40, lng: 30 });
  const outside = mkCity({ id: 'out', name: 'Outside', lat: 10, lng: 30 });
  const bounds = { minLat: 35, maxLat: 45, minLng: 25, maxLng: 35 };
  const near = selectCitiesInBounds([inside, outside], 'near', bounds);
  assert.deepEqual(near.map((c) => c.id), ['in']);
  const noBounds = selectCitiesInBounds([inside, outside], 'near', null);
  assert.equal(noBounds.length, 2);
});

test('P5-3 searchCities accent/case tolerant (istanbul, izmir, sao paulo)', () => {
  const istanbul = mkCity({
    id: '34', name: 'İstanbul', asciiName: 'Istanbul',
    countryName: 'Turkey', admin1: 'Istanbul', population: 15e6, rank: 1,
  });
  const izmir = mkCity({
    id: '35', name: 'İzmir', asciiName: 'Izmir',
    countryName: 'Turkey', admin1: 'İzmir Province', population: 4e6, rank: 3,
  });
  const saoPaulo = mkCity({
    id: '36', name: 'São Paulo', asciiName: 'Sao Paulo',
    countryName: 'Brazil', countryIso2: 'BR', countryIso3: 'BRA',
    population: 22e6, rank: 1,
  });
  const cities = [istanbul, izmir, saoPaulo];

  assert.equal(searchCities('istanbul', cities)[0]?.id, '34');
  assert.equal(searchCities('ISTANBUL', cities)[0]?.id, '34');
  assert.equal(searchCities('izmir', cities)[0]?.id, '35');
  assert.equal(searchCities('sao paulo', cities)[0]?.id, '36');
  assert.ok(searchCities('turkey', cities).length >= 2);
  assert.ok(searchCities('brazil', cities).length >= 1);
  assert.equal(searchCities('zzz-no-match', cities).length, 0);
});

test('P5-4 omni-search returns city hits with payload', () => {
  const istanbul = mkCity({
    id: '745044', name: 'Istanbul', asciiName: 'Istanbul',
    countryName: 'Turkey', admin1: 'Istanbul', population: 15e6, rank: 1,
  });
  const hits = searchOmniIndex('istanbul', {
    countries: [], cities: [istanbul], flights: [], cameras: [],
    earthquakes: [], eonetEvents: [], cables: [],
  });
  const cityHit = hits.find((h) => h.kind === 'city');
  assert.ok(cityHit, 'expected a city hit');
  assert.equal(cityHit.payload.kind, 'city');
  assert.equal(cityHit.payload.data.id, '745044');
});

test('P5-5 deep-link city param round-trip', () => {
  const layers = Object.fromEntries(
    ['countries', 'flights', 'earthquakes'].map((k) => [k, true])
  );
  const params = serializeSceneDeepLink({
    mode: '3d', year: 2026,
    camera: { lat: 41, lng: 29, altitude: 0.4 },
    layers,
    countryIso3: 'TUR', cityId: '745044',
    compareIso3: 'DEU', tab: 'news', camId: null,
  });
  assert.equal(params.get('city'), '745044');
  assert.equal(params.get('country'), null, 'country param removed when city set');
  assert.equal(params.get('compare'), null);
  assert.equal(params.get('tab'), null);

  const parsed = parseSceneDeepLink(params);
  assert.equal(parsed.cityId, '745044');
  assert.equal(parsed.hasAnySceneParam, true);

  // Clearing city restores normal country serialization
  const cleared = serializeSceneDeepLink({
    mode: '3d', year: 2026,
    camera: { lat: 39, lng: 35, altitude: 1.6 },
    layers,
    countryIso3: 'TUR', cityId: null,
    compareIso3: null, tab: null, camId: null,
  });
  assert.equal(cleared.get('city'), null);
  assert.equal(cleared.get('country'), 'TUR');
});

test('P5-6 /api/cities/detail: offline -> UNAVAILABLE fields, then cache hit', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('offline (test)');
  };
  try {
    const req = new Request('http://localhost/api/cities/detail?id=745044');
    const res1 = await cityDetailGET(req);
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.equal(body1.city.id, '745044');
    assert.equal(body1.weather, null, 'weather must be null (UNAVAILABLE), not fake');
    assert.equal(body1.elevationM, null);
    assert.equal(body1.nearby.flightCount, 0);
    assert.equal(body1.nearby.cameras.length, 0);
    assert.equal(body1.nearby.news.length, 0);
    assert.equal(body1.wikipedia, null);
    assert.equal(body1.source, 'fallback');

    const res2 = await cityDetailGET(new Request('http://localhost/api/cities/detail?id=745044'));
    const body2 = await res2.json();
    assert.equal(body2.source, 'cache', 'second call must be served from cache');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('P5-7 searchCities supports comma-separated "city, country" queries', () => {
  const izmir = mkCity({
    id: '35', name: 'İzmir', asciiName: 'Izmir',
    countryName: 'Turkey', admin1: 'İzmir Province', population: 4e6, rank: 3,
  });
  const saoPaulo = mkCity({
    id: '36', name: 'São Paulo', asciiName: 'Sao Paulo',
    countryName: 'Brazil', countryIso2: 'BR', countryIso3: 'BRA',
    population: 22e6, rank: 1,
  });
  const cities = [izmir, saoPaulo];

  assert.equal(searchCities('izmir, turkey', cities)[0]?.id, '35');
  assert.equal(searchCities('sao paulo, brazil', cities)[0]?.id, '36');
  assert.equal(searchCities(' , ', cities).length, 0);
});

test('P5-8 /api/cities/detail rejects malformed NaN lat/lng cleanly with 404', async () => {
  const res = await cityDetailGET(
    new Request('http://localhost/api/cities/detail?lat=notanumber&lng=xyz')
  );
  assert.equal(res.status, 404);
});

// ---------- P6: SWR cache ----------
import { swrFetch } from '../src/lib/serverCache.ts';

test('P6-1 swrFetch: fresh hit, stale serve + singleflight background refresh', async () => {
  let calls = 0;
  const key = `test:swr:${Date.now()}:${Math.random()}`;
  const fetcher = async () => {
    calls += 1;
    return { v: calls };
  };

  const r1 = await swrFetch(key, 30, fetcher);
  assert.equal(r1.fromCache, false);
  assert.equal(r1.data.v, 1);
  assert.equal(calls, 1);

  const r2 = await swrFetch(key, 30, fetcher);
  assert.equal(r2.fromCache, true);
  assert.equal(r2.stale, false);
  assert.equal(calls, 1, 'fresh hit must not refetch');

  await new Promise((r) => setTimeout(r, 45)); // let TTL expire

  const r3 = await swrFetch(key, 30, fetcher);
  assert.equal(r3.stale, true, 'expired entry served as stale');
  assert.equal(r3.data.v, 1, 'stale payload returned instantly');

  await new Promise((r) => setTimeout(r, 15)); // background refresh completes
  assert.equal(calls, 2, 'exactly one background refresh (singleflight)');

  const r4 = await swrFetch(key, 30, fetcher);
  assert.equal(r4.data.v, 2);
  assert.equal(r4.stale, false);
});

test('Sade ilk açılış: yalnızca çekirdek katman (population) açık, isteğe bağlı katmanlar kapalıdır', () => {
  assert.equal(DEFAULT_LAYERS.population, true);
  for (const offKey of ['flights', 'maritime', 'iss', 'submarineCables', 'webcams', 'earthquakes', 'eonet', 'cyberThreats', 'news']) {
    assert.equal(DEFAULT_LAYERS[offKey], false, `Beklenmeyen açık katman: ${offKey}`);
  }
});

test('Kullanıcı tercih hafızası (globe3d:prefs:v1): kaydet/yükle, bozuk JSON koruması, URL önceliği ve sıfırlama', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };

  mockStorage.setItem(USER_PREFS_STORAGE_KEY, '{broken-json');
  assert.equal(loadUserPrefs(mockStorage), null);

  saveUserPrefs(
    {
      layers: { ...DEFAULT_LAYERS, flights: true, earthquakes: true },
      projectionMode: '2d',
      isLiveUpdates: false,
      leftPanelOpen: true,
      layerDensity: 0.6,
      camera: { lat: 41, lng: 29, altitude: 1.4 },
    },
    mockStorage
  );
  const loaded = loadUserPrefs(mockStorage);
  assert.ok(loaded);
  assert.equal(loaded.projectionMode, '2d');
  assert.equal(loaded.layers.flights, true);
  assert.equal(loaded.layers.earthquakes, true);
  assert.equal(loaded.leftPanelOpen, true);

  useGlobeStore.getState().hydrateFromUserPrefs(loaded);
  assert.equal(useGlobeStore.getState().projectionMode, '2d');
  useGlobeStore.getState().hydrateFromUrlParams(new URLSearchParams('mode=3d&layers=webcams'));
  assert.equal(useGlobeStore.getState().projectionMode, '3d');
  assert.equal(useGlobeStore.getState().layers.webcams, true);
  assert.equal(useGlobeStore.getState().layers.flights, false);

  clearUserPrefs(mockStorage);
  assert.equal(loadUserPrefs(mockStorage), null);
});

// ---------- P7: Live Refresh Engine (tiered polling, diff helper, prefs persistence) ----------
import {
  getLayerPollingMs,
  computeEntityDiff,
  applyEntityDiff,
  nextPollingBackoffMs,
} from '../src/lib/liveRefresh.ts';

test('P7-1 getLayerPollingMs returns monotonic fast < normal < eco intervals per tier', () => {
  for (const tier of ['high', 'medium', 'low']) {
    const fast = getLayerPollingMs(tier, 'fast');
    const normal = getLayerPollingMs(tier, 'normal');
    const eco = getLayerPollingMs(tier, 'eco');
    assert.ok(fast > 0 && fast < normal && normal < eco, `Invalid progression for ${tier}`);
  }
  assert.ok(getLayerPollingMs('high', 'normal') < getLayerPollingMs('medium', 'normal'));
  assert.ok(getLayerPollingMs('medium', 'normal') < getLayerPollingMs('low', 'normal'));
  assert.equal(nextPollingBackoffMs(30_000, 0), 30_000);
  assert.equal(nextPollingBackoffMs(30_000, 1), 60_000);
  assert.equal(nextPollingBackoffMs(30_000, 2), 120_000);
  assert.equal(nextPollingBackoffMs(30_000, 10, 300_000), 300_000);
});

test('P7-2 computeEntityDiff + applyEntityDiff handles add, update, remove, and no-op', () => {
  const prev = [
    { id: 'a', v: 1 },
    { id: 'b', v: 2 },
  ];
  const next = [
    { id: 'a', v: 1 },
    { id: 'b', v: 20 },
    { id: 'c', v: 3 },
  ];
  const diff = computeEntityDiff(prev, next, (x) => String(x.v));
  assert.equal(diff.added.length, 1);
  assert.equal(diff.added[0].id, 'c');
  assert.equal(diff.updated.length, 1);
  assert.equal(diff.updated[0].id, 'b');
  assert.equal(diff.removedIds.length, 0);

  const applied = applyEntityDiff(prev, diff);
  assert.deepEqual(
    applied.map((x) => `${x.id}:${x.v}`).sort(),
    ['a:1', 'b:20', 'c:3']
  );

  const removalDiff = computeEntityDiff(applied, [{ id: 'c', v: 3 }], (x) => String(x.v));
  assert.deepEqual(removalDiff.removedIds.sort(), ['a', 'b']);
  const afterRemove = applyEntityDiff(applied, removalDiff);
  assert.deepEqual(afterRemove, [{ id: 'c', v: 3 }]);
});

test('P7-3 refreshRate + livePaused sync & persistence in globe3d:prefs:v1', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };

  saveUserPrefs(
    {
      layers: { ...DEFAULT_LAYERS, earthquakes: true },
      projectionMode: '3d',
      isLiveUpdates: false,
      refreshRate: 'fast',
      leftPanelOpen: false,
      layerDensity: 0.8,
      camera: { lat: 36, lng: 32, altitude: 2.15 },
    },
    mockStorage
  );
  const loaded = loadUserPrefs(mockStorage);
  assert.ok(loaded);
  assert.equal(loaded.refreshRate, 'fast');
  assert.equal(loaded.isLiveUpdates, false);

  const store = useGlobeStore.getState();
  store.hydrateFromUserPrefs(loaded);
  assert.equal(useGlobeStore.getState().refreshRate, 'fast');
  assert.equal(useGlobeStore.getState().livePaused, true);
  assert.equal(useGlobeStore.getState().isLiveUpdates, false);

  const beforeTick = useGlobeStore.getState().manualRefreshTick;
  useGlobeStore.getState().triggerManualRefresh();
  assert.equal(useGlobeStore.getState().manualRefreshTick, beforeTick + 1);

  useGlobeStore.getState().toggleLivePaused();
  assert.equal(useGlobeStore.getState().livePaused, false);
  assert.equal(useGlobeStore.getState().isLiveUpdates, true);
});

// ---------- P8: Rain Radar Proxy, SSRF Guard, Overzoom (z<=7), and 2D Tile Math ----------
import {
  clampRadarTileCoords,
  computeVisibleRadarTiles,
  isValidRainViewerPath,
  RAINVIEWER_MAX_ZOOM,
  TRANSPARENT_1X1_PNG_BYTES,
} from '../src/lib/radarUtils.ts';
import { GET as radarTileGET } from '../src/app/api/radar/tile/route.ts';
import { geoMercator } from 'd3-geo';

test('P8-1 isValidRainViewerPath enforces strict SSRF allowlist', () => {
  assert.equal(isValidRainViewerPath('/v2/radar/1700000000'), true);
  assert.equal(isValidRainViewerPath('/v2/radar/1767225600_0'), true);
  assert.equal(isValidRainViewerPath('/v2/radar/da0cb1485100'), true);
  assert.equal(isValidRainViewerPath('https://evil.example/v2/radar/1700000000'), false);
  assert.equal(isValidRainViewerPath('/v2/radar/1700000000/../../etc/passwd'), false);
  assert.equal(isValidRainViewerPath('/v2/satellite/1700000000'), false);
  assert.equal(isValidRainViewerPath(''), false);
});

test('P8-2 clampRadarTileCoords maps z>7 to exact z=7 parent tile for overzoom', () => {
  const z10 = clampRadarTileCoords(10, 600, 384);
  assert.ok(z10);
  assert.equal(z10.z, RAINVIEWER_MAX_ZOOM);
  assert.equal(z10.x, Math.floor(600 / 8));
  assert.equal(z10.y, Math.floor(384 / 8));
  assert.equal(z10.overzoomFactor, 8);

  // Antimeridian X wrap
  const wrapped = clampRadarTileCoords(2, -1, 1);
  assert.ok(wrapped);
  assert.equal(wrapped.x, 3);
  assert.equal(wrapped.y, 1);

  // Out-of-range Y or NaN rejected
  assert.equal(clampRadarTileCoords(2, 1, 99), null);
  assert.equal(clampRadarTileCoords(Number.NaN, 1, 1), null);
});

test('P8-3 computeVisibleRadarTiles keeps tiles visible from z=2 through z=10+ overzoom', () => {
  const proj = geoMercator().scale(178).translate([600, 620 / 1.62]);
  const lowZoom = computeVisibleRadarTiles(
    { k: 1, x: 0, y: 0 },
    1200,
    620,
    (ll) => proj(ll),
    (xy) => proj.invert(xy)
  );
  assert.equal(lowZoom.tileZ, 2);
  assert.ok(lowZoom.tiles.length > 0);

  // High zoom (k=12 -> beyond native z=7) must clamp tileZ to 7 and still return tiles
  const highZoom = computeVisibleRadarTiles(
    { k: 12, x: -6500, y: -2500 },
    1200,
    620,
    (ll) => proj(ll),
    (xy) => proj.invert(xy)
  );
  assert.ok(highZoom.tileZ <= RAINVIEWER_MAX_ZOOM);
  assert.ok(highZoom.tiles.length > 0, '2D radar tiles must remain visible at high zoom');
});

test('P8-4 /api/radar/tile blocks SSRF (400) and returns transparent 1x1 PNG on upstream failure', async () => {
  const badRes = await radarTileGET(
    new Request('http://localhost/api/radar/tile?path=https://evil.com/a&z=2&x=1&y=1')
  );
  assert.equal(badRes.status, 400);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 404 });
  try {
    const res = await radarTileGET(
      new Request('http://localhost/api/radar/tile?path=/v2/radar/1700000000&z=9&x=300&y=192')
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.equal(bytes.byteLength, TRANSPARENT_1X1_PNG_BYTES.byteLength);
  } finally {
    globalThis.fetch = origFetch;
  }
});
