import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'silent',
});

test.after(async () => {
  await server.close();
});

const { computeRankings, computeGlobalComparison } = await server.ssrLoadModule(
  '/src/services/statsApi.ts'
);

function makeCountry(iso3, yearlyData) {
  return {
    iso3,
    isoNumeric: iso3 === 'TUR' ? '792' : '840',
    nameTr: iso3,
    nameEn: iso3,
    capitalTr: 'Başkent',
    regionTr: 'Test',
    incomeGroupTr: 'Test',
    lat: 0,
    lng: 0,
    yearlyData,
  };
}

test('Yıllık değişim (yoyDeltaPct) ara yıl boşluğunu yıllık değişim gibi göstermez', () => {
  const countries = [
    makeCountry('TUR', {
      2023: { population: 50 },
      2024: { population: 100 },
      2025: { population: 110 },
    }),
    makeCountry('USA', {
      // 2024 verisi boş, 2023 -> 2025 artışı Yanlış YoY olmamalı
      2023: { population: 100 },
      2025: { population: 120 },
    }),
  ];

  const ranked = computeRankings(countries, 'population', 2025);
  const usa = ranked.find((r) => r.country.iso3 === 'USA');
  assert.ok(usa);
  assert.equal(usa.yoyDeltaPct, null);
  // Çok yıllı büyüme ise ilk dolu yıldan (2023: 100 -> 120) %20 olarak kalır
  assert.equal(Math.round(usa.multiYearGrowthPct * 100) / 100, 20);

  const tur = ranked.find((r) => r.country.iso3 === 'TUR');
  assert.equal(tur.yoyDeltaPct, 10);
});

test('Sıralama eksik (null) verileri 0 olarak listeye almaz ve global karşılaştırma tutarlıdır', () => {
  const countries = [
    makeCountry('TUR', { 2025: { population: 85 } }),
    makeCountry('USA', { 2025: { population: 340 } }),
    makeCountry('CHN', { 2025: {} }),
  ];
  const ranked = computeRankings(countries, 'population', 2025);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].country.iso3, 'USA');

  const cmp = computeGlobalComparison(countries, 'USA', 2025);
  assert.ok(cmp);
  assert.equal(cmp.metricsComparison.length, 1);
  assert.equal(cmp.metricsComparison[0].rank, 1);
});
