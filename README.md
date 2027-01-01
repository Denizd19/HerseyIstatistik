# HerŞeyİstatistik

**HerŞeyİstatistik**, Cyber-Noir + Glassmorphism estetiğine sahip, Türkçe arayüzlü, yüksek kontrastlı ve 60 FPS akıcılık hedefiyle geliştirilmiş küresel canlı veri, telemetri ve istatistik platformudur.

Depoda iki uygulama bulunur:
1. **`globe-3d/` (Ana Platform — Next.js 15 App Router, React 19, TypeScript, Three.js / Globe.GL, D3-geo):** Etkileşimli **3D Dünya Küresi** ve **2D Mercator Harita** üzerinde canlı uçuş radarı, deniz trafiği, depremler, aktif yangınlar, yağış radarı, uydular, salgınlar, siber tehditler, kamu şehir kameraları ve AI durum brifingi.
2. **Kök Vite Uygulaması (`src/` — React, Recharts, D3-geo):** Çevrimdışı/anlık görüntü destekli 2D World Bank WDI (217 ülke, 2010–2025, 10 gösterge) istatistik panosu.

---

## Canlı Veri Kaynakları ve Lisanslar (`globe-3d`)

Tüm ana katmanlar API anahtarı olmadan gerçek açık veri kaynaklarına bağlanır; anahtar gerektiren opsiyonel kaynaklar tanımlı değilse sahte veri üretmeden `UNAVAILABLE` durumunu gösterir.

| Katman / Uç Nokta | Birincil Gerçek Kaynak | Lisans / Not |
| --- | --- | --- |
| `/api/earthquakes` | USGS Earthquake Hazards GeoJSON | Kamu Malı (US Gov) |
| `/api/flights` & `/api/flights/stream` | OpenSky Network OAuth2 + `adsb.lol` / `adsb.fi` | OpenSky / ODbL 1.0 |
| `/api/maritime` | Fintraffic Digitraffic Marine AIS (`/locations`, `/vessels`) | CC 4.0 (Anahtarsız) |
| `/api/satellites` & `/api/iss` | CelesTrak GP + WhereTheISS (`25544`) | Açık Veri |
| `/api/forest-watch` | NASA FIRMS VIIRS (NOAA-20 24s) + NASA EONET v3 | NASA Açık Veri |
| `/api/eonet` | NASA EONET v3 Açık Doğal Olaylar | NASA Açık Veri |
| `/api/epidemics` | WHO GHO OData + WHO Disease Outbreak News (DON) | WHO Open Data |
| `/api/cyber` | abuse.ch Feodo Tracker + Georgia Tech IODA | CC0 / Açık Akademik |
| `/api/radar/meta` & `/api/radar/tile` | RainViewer Public Weather Maps (Son 2s, maks. `z=7` overzoom) | RainViewer Public API |
| `/api/weather/grid` & `/api/weather/point` | Open-Meteo + Copernicus CAMS | CC BY 4.0 |
| `/api/air-quality` | Open-Meteo Air Quality (CAMS) | CC BY 4.0 |
| `/api/aurora` | NOAA SWPC Planetary K-Index | Kamu Malı |
| `/api/cables` | TeleGeography Submarine Cable Map | CC BY-NC-SA 3.0 |
| `/api/cameras` & `/api/cameras/frame` | Statens vegvesen (NO), DelDOT & Caltrans (US) HLS | NLOD / Kamu HLS |
| `/api/population` | World Bank WDI + WHO GHO | CC BY 4.0 |
| `/api/fx` | Frankfurter (Avrupa Merkez Bankası / ECB) | MIT / ECB Açık Veri |
| `/api/news` | GDELT Project Doc API v2 | Açık Veri |
| `/api/cities/detail` | GeoNames + Open-Meteo + Wikipedia | CC BY 4.0 |
| `/api/ai/analyze` | Gemini / OpenAI (opsiyonel) veya Kural Tabanlı Yerel Özet (`LOCAL`) | Sunucu Tarafı |

---

## Kurulum ve Yerel Çalıştırma

### 1. Ana Platform (`globe-3d` — Next.js 15)

```bash
cd globe-3d
cp .env.example .env.local   # İsteğe bağlı anahtarlar için
npm install
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

### 2. Kök 2D İstatistik Panosu (Vite)

```bash
npm install
npm run dev
```

Tarayıcıda `http://localhost:5173` adresini açın. World Bank anlık görüntüsünü yenilemek için: `npm run data:fetch`.

---

## Test ve Üretim Derlemesi

```bash
# Kök uygulama
npm run typecheck
npm test
npm run build

# globe-3d (Next.js 15)
cd globe-3d
npm run typecheck
npm test
npm run build
npm run start
```

---

## Yayına Alma (Deployment)

### Vercel (Önerilen — `globe-3d`)
1. Repoyu Vercel'e bağlayın ve **Root Directory** olarak `globe-3d` seçin.
2. **Framework Preset:** Next.js (`npm run build`).
3. `globe-3d/.env.example` içindeki isteğe bağlı ortam değişkenlerini (`NEXT_PUBLIC_SITE_URL`, `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET`, `GEMINI_API_KEY`, `CLOUDFLARE_RADAR_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) ekleyin.
4. Deploy edin — güvenlik başlıkları (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`), `robots.txt` ve `sitemap.xml` otomatik olarak servis edilir.

### Docker (Node 22 Alpine)
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY globe-3d/package*.json ./
RUN npm ci
COPY globe-3d/ .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app ./
EXPOSE 3000
CMD ["npm", "run", "start"]
```

```bash
docker build -t herseyistatistik-globe3d .
docker run -p 3000:3000 --env-file globe-3d/.env.local herseyistatistik-globe3d
```

> `standalone/` klasörü yalnızca ilk tek-dosyalık HTML prototip arşivi olarak tutulmaktadır ve üretim derlemesine dahil değildir.
