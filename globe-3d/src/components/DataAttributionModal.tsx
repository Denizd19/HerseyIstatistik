'use client';

import React from 'react';
import { BookOpen, ExternalLink, X } from 'lucide-react';

interface DataAttributionModalProps {
  open: boolean;
  onClose: () => void;
}

interface SourceRow {
  category: string;
  provider: string;
  license: string;
  url: string;
}

const ATTRIBUTIONS: SourceRow[] = [
  { category: 'Şehir Kataloğu', provider: 'GeoNames', license: 'CC BY 4.0', url: 'https://www.geonames.org/' },
  { category: 'Ekonomi & Demografi', provider: 'World Bank Open Data (WDI)', license: 'CC BY 4.0', url: 'https://data.worldbank.org/' },
  { category: 'Sağlık & Salgınlar', provider: 'WHO GHO OData & WHO Disease Outbreak News (DON)', license: 'WHO Open Data', url: 'https://www.who.int/data/gho' },
  { category: 'Canlı Depremler', provider: 'USGS Earthquake Hazards Program', license: 'Kamu Malı (US Gov)', url: 'https://earthquake.usgs.gov/' },
  { category: 'Doğal Afetler & Yangınlar', provider: 'NASA EONET v3 & NASA FIRMS VIIRS (NOAA-20)', license: 'NASA Açık Veri', url: 'https://firms.modaps.eosdis.nasa.gov/' },
  { category: 'Hava Durumu & Hava Kalitesi', provider: 'Open-Meteo & Copernicus CAMS', license: 'CC BY 4.0', url: 'https://open-meteo.com/' },
  { category: 'Yağış Radarı', provider: 'RainViewer Public Weather Maps (Son 2s Gözlem)', license: 'RainViewer Public API', url: 'https://www.rainviewer.com/' },
  { category: 'Uydu Bulutları', provider: 'NASA GIBS (Aqua/VIIRS) & NOAA nowCOAST', license: 'Kamu Malı', url: 'https://earthdata.nasa.gov/eosdis/science-system-description/eosdis-components/gibs' },
  { category: 'Canlı Uçuş Radarı', provider: 'OpenSky Network & adsb.lol / adsb.fi', license: 'ODbL 1.0 / OpenSky', url: 'https://www.adsb.lol/' },
  { category: 'Deniz Trafiği (AIS)', provider: 'Fintraffic Digitraffic Marine AIS', license: 'CC 4.0', url: 'https://www.digitraffic.fi/en/marine-traffic/' },
  { category: 'Yörünge & ISS', provider: 'CelesTrak GP & WhereTheISS', license: 'Açık Veri', url: 'https://celestrak.org/' },
  { category: 'Uzay Havası / Aurora', provider: 'NOAA Space Weather Prediction Center (SWPC)', license: 'Kamu Malı', url: 'https://www.swpc.noaa.gov/' },
  { category: 'Denizaltı Fiber Kablolar', provider: 'TeleGeography Submarine Cable Map', license: 'CC BY-NC-SA 3.0', url: 'https://www.submarinecablemap.com/' },
  { category: 'Siber Tehdit & Ağ Kesintileri', provider: 'abuse.ch Feodo Tracker & Georgia Tech IODA', license: 'CC0 / Açık Akademik', url: 'https://feodotracker.abuse.ch/' },
  { category: 'Döviz Kurları', provider: 'Frankfurter (Avrupa Merkez Bankası / ECB)', license: 'MIT / ECB Açık Veri', url: 'https://www.frankfurter.app/' },
  { category: 'Küresel Haberler', provider: 'GDELT Project Doc API v2', license: 'Açık Veri', url: 'https://www.gdeltproject.org/' },
  { category: 'Kamu Şehir Kameraları', provider: 'Statens vegvesen (NO), DelDOT & Caltrans (US)', license: 'NLOD / Kamu HLS', url: 'https://www.vegvesen.no/' },
];

export default function DataAttributionModal({ open, onClose }: DataAttributionModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Veri Kaynakları ve Lisanslar"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/80 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-hud flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-cyan-400/35 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Veri Kaynakları &amp; Lisans Atıfları</h2>
              <p className="text-[10px] text-slate-400">
                HerŞeyİstatistik tüm canlı katmanlarda doğrulanmış açık veri API&apos;lerini kullanır.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <div className="divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-white/[0.02]">
            {ATTRIBUTIONS.map((row) => (
              <div
                key={row.category}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100">{row.category}</div>
                  <div className="text-[11px] text-slate-400">{row.provider}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-cyan-400/25 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                    {row.license}
                  </span>
                  <a
                    href={row.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400/40 hover:text-white"
                  >
                    Kaynak <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
