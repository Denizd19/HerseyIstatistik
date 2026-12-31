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
