# HerŞeyİstatistik

**HerŞeyİstatistik**, koyu Cyber-Noir + Glassmorphism estetiğine sahip, Türkçe arayüzlü, yüksek kontrastlı ve 60–120 FPS akıcılık hedefiyle geliştirilmiş etkileşimli küresel ve Türkiye odaklı istatistik platformudur.

Tüm değerler **World Bank World Development Indicators (WDI)** açık veri API'sinden gelir: **217 ülke/ekonomi**, **2010–2025** yılları ve **10 gösterge**. Uygulama içinde sabit/dekoratif sayı yoktur; veri bulunmayan ülke-yıl hücreleri `null` kalır ve arayüzde "Veri yok" olarak gösterilir.

## Veri Kaynağı

| Gösterge | World Bank WDI kodu | Birim |
| --- | --- | --- |
| Nüfus | `SP.POP.TOTL` | Milyon kişi |
| Kentleşme oranı | `SP.URB.TOTL.IN.ZS` | % |
| GSYİH | `NY.GDP.MKTP.CD` | Milyar $ |
| Kişi başı GSYİH | `NY.GDP.PCAP.CD` | $ |
| Birincil enerji tüketimi | `EG.USE.PCAP.KG.OE` × nüfus × 11,63 kWh | TWh |
| Yenilenebilir enerji payı | `EG.FEC.RNEW.ZS` | % |
| İnternet erişim oranı | `IT.NET.USER.ZS` | % |
| Ar-Ge harcaması / GSYİH | `GB.XPD.RSDV.GD.ZS` | % |
| CO₂ emisyonu (LULUCF hariç) | `EN.GHG.CO2.MT.CE.AR5` | Mt CO₂e |
| Orman alanı oranı | `AG.LND.FRST.ZS` | % |

- **Kaynak:** World Bank, World Development Indicators — <https://data.worldbank.org> (lisans: CC BY 4.0).
- **Anlık görüntü:** `src/data/worldbank-snapshot.json` (üretim tarihi ve WDI son güncelleme tarihi dosya içindeki `meta` alanındadır).
- **Enerji tüketimi** WDI'da kişi başı kg petrol eşdeğeri olarak yayınlanır; uygulama bunu `kg × nüfus × 11,63 kWh / 1e9` ile TWh'ye çevirir.
- **Canlı sayaçlar** gerçek yıllık serilerden türetilmiş tahminlerdir: örn. dünya nüfusu son yılın nüfusu + son yıllık net artışın saniyeye bölümü; CO₂/enerji akışı son yılın yıllık toplamının saniyeye bölümü. Kartlarda dayandığı veri yılı (`WB 2025`, `TR 2025`) ve "tahmin" ibaresi gösterilir.

### Veri Yenileme

```bash
npm run data:fetch
```

`scripts/fetch-worldbank-data.mjs` Dünya Bankası API'sinden güncel serileri çeker ve `src/data/worldbank-snapshot.json` dosyasını yeniden yazar. İnternet bağlantısı gerekir; betik 4 denemeye kadar yeniden dener.

- Tercih edilen yıl, her gösterge için "en güncel ve kapsamı yeterli" yıl olarak otomatik seçilir (en yüksek kapsamın en az %70'i). Bu yüzden farklı göstergeler farklı yıllara odaklanabilir (ör. nüfus 2025, enerji 2024, yenilenebilir pay 2021, Ar-Ge 2023).
- Gösterge değiştirildiğinde seçili yıl o gösterge için çok az veri içeriyorsa uygulama tercih edilen yıla otomatik geçer.
- Yıllar arasında veri boşlukları vardır; sıralamalarda yalnızca o yıl verisi bulunan ülkeler yer alır, eksik değerler 0 sayılmaz.

## Özellikler

- **Cyber-Noir + Glassmorphism Tasarım:** Derin `#090d16` arka plan, yarı saydam `#111827/80` cam paneller (`backdrop-blur`), `1px` keskin kenarlıklar, cyan / emerald / amber vurgular ve tüm sayaçlarda `tabular-nums` tipografi.
- **Üst Kontrol Çubuğu (`TopBar`):**
  - **HerŞeyİstatistik** marka logosu ve canlı veri durumu göstergesi.
  - Gerçek World Bank serilerinden türetilen küresel telemetri şeridi (Dünya Nüfusu, İnternet Kullanıcısı, CO₂).
  - Anlık ülke / bölge / gösterge arama çubuğu (`/` kısayolu ile hızlı odaklanma, `Enter` ile eşleşen ülkenin detayını açma).
  - Harita üstünde 5 öne çıkan gösterge için hızlı seçim pilleri ve 10 göstergenin tamamı için "Gösterge seçimi" açılır listesi.
- **Etkileşimli 2B Dünya Haritası (`WorldMapStage`):**
  - `d3-geo` (`geoNaturalEarth1`) + `topojson-client` + yerel `world-atlas/countries-110m.json` ile tamamen çevrimdışı çalışan vektör choropleth harita.
  - Harita üstünden tek tıkla 10 farklı göstergeyi değiştirerek tüm dünya haritasını ve grafikleri anlık yeniden renklendirme.
  - `2010–2025` yılları arasında gezinme; veri bulunan ülke sayısı harita açıklamasında gösterilir.
  - Yakınlaştırma / uzaklaştırma (`+`, `-`, sürükle-kaydır, sıfırla) kontrolleri ve imleci takip eden cam tooltip.
  - **Türkiye Odaklı Görünüm:** Haritayı yumuşak geçişle Türkiye'ye odaklar, nabız atan konum işaretçisini ve Türkiye karşılaştırma HUD bandını aktif eder.
  - Herhangi bir ülkeye tıklandığında sağdan açılan **Ülke Detay Çekmecesi (`CountryDetailDrawer`)** — 10 göstergenin tamamı ve çok yıllı eğilim grafiği.
- **Yüksek Performanslı Canlı Sayaçlar (`LiveCounterGrid`):**
  - `src/hooks/useLiveCounter.ts` hook'u React `setState` çağırmadan doğrudan `requestAnimationFrame` üzerinden DOM `textContent` günceller (saniyede 0 sanal DOM yeniden çizimi).
  - Kartlar gerçek World Bank değerlerine ve yıllık değişim hızına dayanır; kaynak yılı ve "tahmin" etiketi gösterilir.
- **Çok Grafikli Bento Paneli (`BentoChartsSection` — Recharts):**
  - Ülke sıralama ve kıyaslama yatay çubuk grafiği (`BarChart`, Türkiye sarı vurgu ile).
  - `2010–2025` çok yıllı alan eğilim grafiği (`AreaChart`, seçili ülke; eksik yıllar boşluk olarak çizilir).
  - Tek tıkla geçişli **Donut** (World Bank gelir gruplarına göre nüfus dağılımı — gerçek nüfus verisinden hesaplanır) ve **Treemap** (seçili göstergeye göre ülke ağırlıkları) panelleri.
  - Özet tablo: seçili yılda ilk 8 ülke + Türkiye; veri yoksa "—".

## Proje Yapısı

```text
src/
├── components/
│   ├── dashboard/
│   │   ├── BentoChartsSection.tsx   # Bar, Area, Donut/Treemap Recharts bento panelleri
│   │   └── LiveCounterGrid.tsx      # World Bank serilerinden canlı tahmin kartları
│   ├── drawer/
│   │   └── CountryDetailDrawer.tsx  # Sağdan açılan ülke detay ve kıyaslama paneli
│   ├── layout/
│   │   └── TopBar.tsx               # Marka, canlı ticker şeridi, arama ve kategori pilleri
│   └── map/
│       └── WorldMapStage.tsx        # Etkileşimli 2B choropleth dünya haritası + sıralama
├── data/
│   ├── metricsCatalog.ts            # Gösterge tanımları ve kategoriler (WDI kodlarıyla)
│   ├── worldBankData.ts             # Snapshot → CountryRecord + canlı sayaç türetimi
│   ├── worldbank-snapshot.json      # Üretilmiş World Bank WDI anlık görüntüsü (otomatik)
│   └── countryNamesTr.json          # Harita için ISO sayısal kod → Türkçe ülke adı
├── hooks/
│   └── useLiveCounter.ts            # Sıfır re-render requestAnimationFrame sayaç hook'u
├── services/
│   └── statsApi.ts                  # Sıralama/karşılaştırma + REST değiştirilebilir veri servisi
├── types/
│   └── statistics.ts                # TypeScript arayüzleri (eksik veri: null)
├── utils/
│   └── formatters.ts                # tr-TR biçimlendirme ve choropleth renk enterpolasyonu
├── App.tsx
├── index.css
├── main.tsx
└── vite-env.d.ts

scripts/
├── fetch-worldbank-data.mjs         # World Bank API → snapshot veri hattı
└── iso3166.json                     # ISO 3166 alpha-3 → sayısal kod / alpha-2 eşlemesi

standalone/                          # Eski tek dosyalık prototip (build'e dahil değil)
```

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev
```

Tarayıcınızda `http://localhost:5173` adresini açın.

Tip kontrolü ve üretim derlemesi için:

```bash
npm run typecheck
npm run build
npm run preview
```

## Gerçek Backend / REST API Bağlantısı

Uygulama varsayılan olarak paketlenmiş World Bank snapshot'ını (`WorldBankSnapshotApiClient`) kullanır. Kendi backend API'nizi bağlamak için proje kökünde `.env` dosyası oluşturup şu değişkeni tanımlamanız yeterlidir:

```env
VITE_STATS_API_URL=https://api.ornek-sunucu.com/v1
```

`src/services/statsApi.ts` içindeki `RestStatsApiClient` otomatik olarak devreye girer ve UI bileşenlerinde hiçbir değişiklik gerekmez. REST yanıtları `StatsDatasetSnapshot` şemasını (2010–2025 `years`, `preferredYearByMetric`, `coverageByMetric`, `source` ve `null` kabul eden `yearlyData` dahil) izlemelidir.
