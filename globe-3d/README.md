# HerŞeyİstatistik 3D — Küresel Canlı Veri ve Etkileşimli 3D Dünya Küresi Platformu

Next.js 15 (App Router, React 19), TypeScript, Tailwind CSS, Zustand, `react-globe.gl` (Three.js), `d3-scale` / `d3-interpolate` ve `topojson-client` ile geliştirilmiş 60 FPS etkileşimli 3D Dünya Küresi platformu.

## Katmanlar (`src/layers/`)
1. **Canlı Depremler (`earthquakeLayer.ts`)** — USGS GeoJSON (`all_day` / `significant_month`) 60 saniyelik polling, büyüklüğe göre ölçeklenen titreşimli halkalar.
2. **Ülke Bazlı Nüfus & Makro (`populationLayer.ts`)** — World Bank API v2 verisiyle yükseltilmiş poligonlar (`Elevated Polygons`) ve isteğe bağlı **Isı Haritası (`Heatmap`)**.
3. **Canlı Doğum / Ölüm Sayaçları (`demographyCounterService.ts`)** — `requestAnimationFrame` + `tabular-nums` ile sıfır React re-render canlı dünya & ülke sayaçları.
4. **Canlı Uçak Haritası (`flightLayer.ts`)** — WebSocket / SSE (`/api/stream`) + OpenSky REST proxy adaptörü ve otomatik simüle edilmiş rota yedeği.
5. **Jeopolitik Haberler (`newsLayer.ts`)** — Küre arkaya döndüğünde otomatik gizlenen HTML rozet katmanı ve kaynak bağlantılı sağ detay çekmecesi.
6. **Yakınlaştırmaya Bağlı Canlı Kameralar (`webcamLayer.ts`)** — LOD (`altitude < 0.80`) eşiğinde otomatik görünen kameralar, yüksek çözünürlüklü küre dokusu geçişi ve sürüklenebilir canlı video önizleme penceresi.

## Kurulum ve Çalıştırma

```bash
cd globe-3d
npm install
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

İsteğe bağlı canlı WebSocket uçuş akışı için `.env.local`:
```env
NEXT_PUBLIC_FLIGHT_WS_URL=wss://ornek-ucus-akisi.com/ws
```

Üretim derlemesi:
```bash
npm run typecheck
npm run build
npm run start
```
