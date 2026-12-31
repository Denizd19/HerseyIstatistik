/**
 * HerŞeyİstatistik — World Bank (WDI) veri hattı
 *
 * Dünya Bankası açık API'sinden (https://api.worldbank.org/v2) güncel WDI
 * göstergelerini çeker, uygulamanın kullandığı birime dönüştürür ve
 * src/data/worldbank-snapshot.json dosyasını üretir.
 *
 * Kullanım:
 *   npm run data:fetch
 *
 * Kaynak: World Bank, World Development Indicators (CC BY 4.0)
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'worldbank-snapshot.json');
const ISO_FILE = path.join(ROOT, 'scripts', 'iso3166.json');
const TR_NAMES_FILE = path.join(ROOT, 'src', 'data', 'countryNamesTr.json');

const API = 'https://api.worldbank.org/v2';
const FIRST_YEAR = 2010;
const LAST_YEAR = 2025;
const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

/** Uygulama göstergesi -> World Bank WDI kodu */
const METRIC_SOURCE = {
  population: 'SP.POP.TOTL',
  urbanizationRate: 'SP.URB.TOTL.IN.ZS',
  gdp: 'NY.GDP.MKTP.CD',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  energyConsumption: 'EG.USE.PCAP.KG.OE',
  renewableShare: 'EG.FEC.RNEW.ZS',
  internetPenetration: 'IT.NET.USER.ZS',
  rdShareGdp: 'GB.XPD.RSDV.GD.ZS',
  co2Emissions: 'EN.GHG.CO2.MT.CE.AR5',
  forestShare: 'AG.LND.FRST.ZS',
};

const METRIC_IDS = Object.keys(METRIC_SOURCE);

/**
 * World Bank'tan çekilen kaynak seriler.
 * energyUsePerCapita, enerji tüketimi göstergesinin ham girdisidir
 * (Enerji TWh = kişi başı kg petrol eşdeğeri × nüfus × 11,63 kWh / 1e9).
 */
const SOURCE_INDICATORS = {
  population: 'SP.POP.TOTL',
  urbanizationRate: 'SP.URB.TOTL.IN.ZS',
  gdp: 'NY.GDP.MKTP.CD',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  energyUsePerCapita: 'EG.USE.PCAP.KG.OE',
  renewableShare: 'EG.FEC.RNEW.ZS',
  internetPenetration: 'IT.NET.USER.ZS',
  rdShareGdp: 'GB.XPD.RSDV.GD.ZS',
  co2Emissions: 'EN.GHG.CO2.MT.CE.AR5',
  forestShare: 'AG.LND.FRST.ZS',
};

/** 1 kg petrol eşdeğeri = 11,63 kWh (IEA/World Bank dönüşüm katsayısı). */
const KWH_PER_KG_OIL_EQUIVALENT = 11.63;

const REGION_TR = {
  NAC: 'Kuzey Amerika',
  LCN: 'Latin Amerika & Karayipler',
  ECS: 'Avrupa & Orta Asya',
  MNA: 'Orta Doğu & Kuzey Afrika',
  SAS: 'Güney Asya',
  EAP: 'Doğu Asya & Pasifik',
  SSA: 'Sahra Altı Afrika',
};

const INCOME_TR = {
  HIC: 'Yüksek gelir',
  UMC: 'Üst orta gelir',
  LMC: 'Alt orta gelir',
  LIC: 'Düşük gelir',
};

/** World Bank ülke adı olan ama eski harita sözlüğünde (numerik kodla) olmayan ülkeler. */
const TR_NAMES_EXTRA = {
  ABW: 'Aruba',
  AND: 'Andorra',
  ASM: 'Amerikan Samoası',
  ATG: 'Antigua ve Barbuda',
  BHR: 'Bahreyn',
  BMU: 'Bermuda',
  BRB: 'Barbados',
  COM: 'Komorlar',
  CPV: 'Yeşil Burun Adaları',
  CUW: 'Curaçao',
  CYM: 'Cayman Adaları',
  DMA: 'Dominika',
  FRO: 'Faroe Adaları',
  FSM: 'Mikronezya Federal Devletleri',
  GIB: 'Cebelitarık',
  GRD: 'Grenada',
  GUM: 'Guam',
  HKG: 'Hong Kong',
  IMN: 'Man Adası',
  KIR: 'Kiribati',
  KNA: 'Saint Kitts ve Nevis',
  LCA: 'Saint Lucia',
  LIE: 'Lihtenştayn',
  MAC: 'Makao',
  MAF: 'Saint Martin (Fransız kısmı)',
  MCO: 'Monako',
  MDV: 'Maldivler',
  MHL: 'Marshall Adaları',
  MLT: 'Malta',
  MNP: 'Kuzey Mariana Adaları',
  MUS: 'Mauritius',
  NRU: 'Nauru',
  PLW: 'Palau',
  PYF: 'Fransız Polinezyası',
  SGP: 'Singapur',
  SMR: 'San Marino',
  STP: 'Sao Tome ve Principe',
  SXM: 'Sint Maarten (Hollanda kısmı)',
  SYC: 'Seyşeller',
  TCA: 'Turks ve Caicos Adaları',
  TON: 'Tonga',
  TUV: 'Tuvalu',
  VCT: 'Saint Vincent ve Grenadinler',
  VGB: 'Britanya Virjin Adaları',
  VIR: 'ABD Virjin Adaları',
  WSM: 'Samoa',
  CHI: 'Kanal Adaları',
  XKX: 'Kosova',
};

/** Dünya Bankası'nın kullanmadığı ISO sayısal kodlar için istisnalar. */
const NUMERIC_OVERRIDES = {
  XKX: '383', // Kosova için yaygın kullanılan sayısal kod
  CHI: '', // Kanal Adaları'nın ISO 3166 sayısal kodu yok — haritada eşleşmez
};

const round = (value, digits) => {
  if (value == null || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function flagEmoji(iso2) {
  if (!iso2 || iso2.length !== 2) return '🏳️';
  return [...iso2.toUpperCase()]
    .map((ch) => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65))
    .join('');
}

async function fetchJson(url, attempt = 1) {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'herseysstatistik/1.0 (data pipeline)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json)) throw new Error('Beklenmeyen API yanıtı');
    return json;
  } catch (err) {
    if (attempt >= 4) throw err;
    const waitMs = 1000 * 2 ** (attempt - 1);
    console.warn(`  ! ${url} — ${err.message}; ${waitMs} ms sonra yeniden denenecek (${attempt}/3)`);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return fetchJson(url, attempt + 1);
  }
}

async function fetchIndicator(code) {
  const url = `${API}/country/all/indicator/${code}?format=json&per_page=20000&date=${FIRST_YEAR}:${LAST_YEAR}`;
  const json = await fetchJson(url);
  const meta = json[0];
  const rows = json[1];
  if (!Array.isArray(rows)) throw new Error(`${code} için veri satırı bulunamadı`);
  return { meta, rows };
}

function main() {
  return (async () => {
    console.log('World Bank WDI verileri çekiliyor…');

    // 1) Ülke / ekonomi meta verisi
    const countryJson = await fetchJson(`${API}/country?format=json&per_page=400`);
    const countryMeta = countryJson[1];
    const economies = countryMeta.filter(
      (c) => c.region && c.region.id !== 'NA' && c.region.id !== ''
    );
    const economyByIso3 = new Map(economies.map((c) => [c.id, c]));
    console.log(`  ${economies.length} ekonomi (agregatlar hariç)`);

    const iso = JSON.parse(await readFile(ISO_FILE, 'utf8'));
    const trNames = JSON.parse(await readFile(TR_NAMES_FILE, 'utf8'));

    // 2) Göstergeler
    const sourceSeries = new Map(); // code -> Map<iso3, Map<year, number>>
    const aggregateSeries = {}; // sourceKey -> { year: value|null }
    let lastUpdated = '';

    for (const [sourceKey, code] of Object.entries(SOURCE_INDICATORS)) {
      const { meta, rows } = await fetchIndicator(code);
      lastUpdated = meta.lastupdated || lastUpdated;

      const byIso = new Map();
      const agg = {};

      for (const row of rows) {
        if (row.value == null) continue;
        const iso3 = row.countryiso3code;
        const year = Number(row.date);
        if (iso3 === 'WLD') agg[year] = row.value;
        if (!economyByIso3.has(iso3)) continue;
        let series = byIso.get(iso3);
        if (!series) {
          series = new Map();
          byIso.set(iso3, series);
        }
        series.set(year, row.value);
      }

      sourceSeries.set(sourceKey, byIso);
      aggregateSeries[sourceKey] = Object.fromEntries(YEARS.map((y) => [y, agg[y] ?? null]));
      console.log(`  ✓ ${sourceKey.padEnd(20)} ${code}`);
    }

    const getSource = (sourceKey, iso3, year) => sourceSeries.get(sourceKey)?.get(iso3)?.get(year) ?? null;

    // 3) Ülke kayıtları
    const countries = [];

    for (const c of economies) {
      const iso3 = c.id;
      const isoInfo = iso[iso3];
      const numeric = NUMERIC_OVERRIDES[iso3] ?? isoInfo?.numeric ?? '';
      const iso2 = isoInfo?.alpha2 ?? '';
      const nameEn = c.name.trim();
      const nameTr = (numeric && trNames[numeric]) || TR_NAMES_EXTRA[iso3] || nameEn;
      const regionTr = REGION_TR[c.region.id] ?? c.region.value.trim();
      const incomeLevelTr = INCOME_TR[c.incomeLevel?.id] ?? 'Sınıflandırılmamış';
      const longitude = Number(c.longitude);
      const latitude = Number(c.latitude);

      const values = {};
      for (const metricId of METRIC_IDS) {
        values[metricId] = [];
      }

      for (const year of YEARS) {
        const population = getSource('population', iso3, year);

        values.population.push(round(population == null ? null : population / 1e6, 6)); // milyon kişi
        values.urbanizationRate.push(round(getSource('urbanizationRate', iso3, year), 2)); // %
        values.gdp.push(
          round(
            (() => {
              const v = getSource('gdp', iso3, year);
              return v == null ? null : v / 1e9; // milyar $
            })(),
            6
          )
        );
        values.gdpPerCapita.push(round(getSource('gdpPerCapita', iso3, year), 1)); // $

        // Enerji: kişi başı kg petrol eşdeğeri × nüfus × 11,63 kWh/kg → TWh
        const pcap = getSource('energyUsePerCapita', iso3, year);
        const energyTwh =
          pcap != null && population != null
            ? (pcap * population * KWH_PER_KG_OIL_EQUIVALENT) / 1e9
            : null;
        values.energyConsumption.push(round(energyTwh, 2)); // TWh

        values.renewableShare.push(round(getSource('renewableShare', iso3, year), 1)); // %
        values.internetPenetration.push(round(getSource('internetPenetration', iso3, year), 1)); // %
        values.rdShareGdp.push(round(getSource('rdShareGdp', iso3, year), 2)); // %
        values.co2Emissions.push(round(getSource('co2Emissions', iso3, year), 2)); // Mt CO2e
        values.forestShare.push(round(getSource('forestShare', iso3, year), 1)); // %
      }

      countries.push({
        iso3,
        isoNumeric: numeric,
        iso2,
        nameTr,
        nameEn,
        regionTr,
        capitalTr: c.capitalCity || '',
        flagEmoji: flagEmoji(iso2),
        coordinates: [
          Number.isFinite(longitude) ? longitude : 0,
          Number.isFinite(latitude) ? latitude : 0,
        ],
        incomeLevelTr,
        values,
      });
    }

    countries.sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr'));

    // 4) Kapsam ve tercih edilen yıl (bir gösterge için en güncel, yeterli kapsamlı yıl)
    const coverageByMetric = {};
    const preferredYearByMetric = {};

    for (const metricId of METRIC_IDS) {
      const byYear = {};
      for (let i = 0; i < YEARS.length; i += 1) {
        byYear[YEARS[i]] = countries.reduce(
          (count, c) => count + (c.values[metricId][i] != null ? 1 : 0),
          0
        );
      }
      coverageByMetric[metricId] = byYear;

      const maxCoverage = Math.max(...Object.values(byYear));
      let preferred = YEARS[0];
      for (let i = YEARS.length - 1; i >= 0; i -= 1) {
        const year = YEARS[i];
        if (byYear[year] >= maxCoverage * 0.7) {
          preferred = year;
          break;
        }
      }
      preferredYearByMetric[metricId] = preferred;
    }

    // 5) Dünya toplamları (WLD) — canlı sayaçlar için
    const aggregates = {};
    for (const sourceKey of Object.keys(SOURCE_INDICATORS)) {
      aggregates[sourceKey] = aggregateSeries[sourceKey];
    }

    const indicatorInfo = {};
    for (const metricId of METRIC_IDS) {
      const code = METRIC_SOURCE[metricId];
      indicatorInfo[metricId] = { code, url: `https://data.worldbank.org/indicator/${code}` };
    }

    const snapshot = {
      meta: {
        provider: 'World Bank',
        dataset: 'World Development Indicators (WDI)',
        apiUrl: API,
        webUrl: 'https://data.worldbank.org',
        license: 'CC BY 4.0',
        licenseUrl: 'https://datacatalog.worldbank.org/public-licenses#cc-by',
        retrievedAtIso: new Date().toISOString(),
        lastUpdated,
        indicatorByMetric: indicatorInfo,
        coverageByMetric,
        preferredYearByMetric,
      },
      years: YEARS,
      countries,
      aggregates,
    };

    await writeFile(OUT_FILE, JSON.stringify(snapshot), 'utf8');

    const sizeMb = (Buffer.byteLength(JSON.stringify(snapshot)) / 1024 / 1024).toFixed(2);
    console.log('\nÖzet:');
    console.log(`  Ülke: ${countries.length} • Yıllar: ${FIRST_YEAR}–${LAST_YEAR} • Boyut: ${sizeMb} MB`);
    console.log(`  WDI son güncelleme: ${lastUpdated}`);
    for (const metricId of METRIC_IDS) {
      const y = preferredYearByMetric[metricId];
      console.log(`  ${metricId.padEnd(20)} tercih edilen yıl ${y} — ${coverageByMetric[metricId][y]} ülke`);
    }
    console.log(`\nYazıldı: ${path.relative(ROOT, OUT_FILE)}`);
  })();
}

main().catch((err) => {
  console.error('Veri hattı başarısız:', err);
  process.exitCode = 1;
});
