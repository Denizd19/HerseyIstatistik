import './alias-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

import { readFiniteNumberParam } from '../src/lib/urlParams.ts';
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
