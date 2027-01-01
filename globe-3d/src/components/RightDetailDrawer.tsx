'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarDays,
  CloudSun,
  ExternalLink,
  Flame,
  Layers,
  LayoutDashboard,
  Newspaper,
  Plane,
  Sparkles,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import AtmosphereTab from '@/components/drawer/AtmosphereTab';
import { CityDetailView, CountryCitiesCard } from '@/components/drawer/CityDetailView';
import CountryCompareCard from '@/components/drawer/CountryCompareCard';
import CountryMinimumWageCard from '@/components/drawer/CountryMinimumWageCard';
import CountryNewsTab from '@/components/drawer/CountryNewsTab';
import DisastersTab from '@/components/drawer/DisastersTab';
import Elections2027Tab from '@/components/drawer/Elections2027Tab';
import LayersCamerasTab from '@/components/drawer/LayersCamerasTab';
import RadarSummaryTab from '@/components/drawer/RadarSummaryTab';
import { SectionErrorBoundary } from '@/components/GlobeErrorBoundary';
import ProvenanceBadge, { mapSourceModeToProvenance } from '@/components/ProvenanceBadge';
import { DISEASE_VISUAL_META } from '@/layers/epidemicLayer';
import { classifyFlightCallsign, FLIGHT_CATEGORY_META } from '@/lib/flightClassifier';
import { ISO3_TO_ISO2 } from '@/lib/newsDedupe';
import { deterministicDemographyEngine } from '@/services/demographyCounterService';
import { fetchFlightEnrichment } from '@/services/flightService';
import { fetchPointWeather } from '@/services/weather/pointWeatherService';
import type {
  CityInfo,
  ConnectivityPayload,
  CountryMacroStat,
  EarthquakeEvent,
  EonetEvent,
  FlightEnrichmentData,
  FlightTrack,
  ForestHotspot,
  GeopoliticalNewsItem,
  LiveWebcamItem,
  MaritimeVessel,
  SatelliteOrbitItem,
  SelectedEntity,
} from '@/services/types';
import { useGlobeStore, type DrawerTabId } from '@/store/useGlobeStore';

const DRAWER_TABS: Array<{ id: DrawerTabId; label: string; icon: React.ElementType }> = [
  { id: 'overview', label: 'Genel', icon: LayoutDashboard },
  { id: 'atmosphere', label: 'Atmosfer', icon: CloudSun },
  { id: 'radar', label: 'Radar', icon: Plane },
  { id: 'disasters', label: 'Afetler', icon: Activity },
  { id: 'elections-news', label: '2027/Hbr', icon: CalendarDays },
  { id: 'layers', label: 'Katman', icon: Layers },
];

interface RightDetailDrawerProps {
  countries?: CountryMacroStat[];
  news: GeopoliticalNewsItem[];
  eonetEvents: EonetEvent[];
  forestHotspots: ForestHotspot[];
  earthquakes?: EarthquakeEvent[];
  earthquakeBbox?: number[] | null;
  flights?: FlightTrack[];
  vessels?: MaritimeVessel[];
  satellites?: SatelliteOrbitItem[];
  cities?: CityInfo[];
  cameras?: LiveWebcamItem[];
  connectivityData?: ConnectivityPayload | null;
  onOpenStandaloneRadar?: () => void;
}

const AIRCRAFT_PHOTOS = [
  'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Boeing_787_N1015B_ANA_Airlines_%2827611880663%29_%28cropped%29.jpg/640px-Boeing_787_N1015B_ANA_Airlines_%2827611880663%29_%28cropped%29.jpg',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Airbus_A350-941_F-WWCF_%2814492727494%29.jpg/640px-Airbus_A350-941_F-WWCF_%2814492727494%29.jpg',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Turkish_Airlines_Boeing_777-300ER_TC-JJO_at_Zurich_Airport.jpg/640px-Turkish_Airlines_Boeing_777-300ER_TC-JJO_at_Zurich_Airport.jpg',
];

function FlightEnrichedDetail({ flight }: { flight: FlightTrack }) {
  const [enrichment, setEnrichment] = useState<FlightEnrichmentData | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const category = flight.category ?? classifyFlightCallsign(flight.callsign);
  const catMeta = FLIGHT_CATEGORY_META[category];

  useEffect(() => {
    const ctrl = new AbortController();
    setEnrichment(null);
    setImgFailed(false);
    fetchFlightEnrichment(flight.icao24 ?? flight.id, flight.callsign, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted && res) setEnrichment(res);
      })
      .catch(() => {});
    return () => {
      ctrl.abort();
    };
  }, [flight.id, flight.icao24, flight.callsign]);

  const fallbackIdx =
    flight.callsign.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    AIRCRAFT_PHOTOS.length;
  const photoSrc = enrichment?.photoUrl ?? AIRCRAFT_PHOTOS[fallbackIdx]!;
  const routeOrigin = enrichment?.originIata ?? flight.origin;
  const routeDest = enrichment?.destIata ?? flight.destination;

  return (
    <div className="space-y-2 text-xs tabular-nums">
      <div className="relative h-32 w-full overflow-hidden rounded-xl border border-sky-500/30 bg-gradient-to-br from-slate-900 via-sky-950/60 to-slate-950">
        {!imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoSrc}
            alt={`${flight.callsign} uçak fotoğrafı`}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover opacity-90"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-sky-300/80">
            <Plane className="h-8 w-8" />
            <span className="font-mono text-[10px]">{flight.callsign}</span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#030712]/95 to-transparent px-2.5 py-1.5 text-[9px] font-mono text-sky-200">
          <span>ICAO24: {(flight.icao24 ?? flight.id).toUpperCase()}</span>
          {enrichment?.photographer && (
            <span className="truncate max-w-[140px] text-slate-300">
              © {enrichment.photographer}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-center">
        <div className="font-mono text-base font-bold text-white">
          {routeOrigin} → {routeDest}
        </div>
        <div className="mt-1 flex items-center justify-center gap-1.5 text-[10px]">
          <span
            className="rounded px-1.5 py-0.5 font-semibold text-[#030712]"
            style={{ backgroundColor: catMeta.colorHex }}
          >
            {catMeta.labelTr}
          </span>
          <span className="text-sky-300">
            {flight.simulated ? 'Simüle Koridor' : 'Canlı ADS-B'}
          </span>
        </div>
      </div>

      {enrichment?.aircraftType && (
        <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
          <span className="text-slate-400">Uçak Tipi</span>
          <span className="font-semibold text-white">
            {[enrichment.manufacturer, enrichment.aircraftType].filter(Boolean).join(' ')}
          </span>
        </div>
      )}
      {enrichment?.airline && (
        <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
          <span className="text-slate-400">Havayolu / Sahip</span>
          <span className="truncate max-w-[175px] font-medium text-cyan-200">
            {enrichment.airline}
          </span>
        </div>
      )}
      {enrichment?.registration && (
        <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
          <span className="text-slate-400">Tescil</span>
          <span className="font-mono text-white">{enrichment.registration}</span>
        </div>
      )}
      <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
        <span className="text-slate-400">İrtifa</span>
        <span className="font-mono text-white">
          {FMT.format(flight.altitudeM)} m ({FMT.format(flight.altitudeM * 3.281)} ft)
        </span>
      </div>
      <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
        <span className="text-slate-400">Hız</span>
        <span className="font-mono text-white">
          {FMT.format(flight.velocityMs * 3.6)} km/sa ({FMT.format(flight.velocityMs * 1.944)} kt)
        </span>
      </div>
      <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
        <span className="text-slate-400">Yön Açısı (Heading)</span>
        <span className="font-mono text-cyan-300">{Math.round(flight.headingDeg)}°</span>
      </div>
      <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
        <span className="text-slate-400">Köken</span>
        <span className="text-white">{flight.country}</span>
      </div>
      {enrichment?.photoLink && (
        <a
          href={enrichment.photoLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 py-2 font-semibold text-sky-200 hover:bg-sky-500/25"
        >
          <span>Planespotters.net&apos;te Gör</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );
}

const FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const FMT1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const FMT2 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

function InsightCard({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/[0.07] px-3 py-2 text-[11px] leading-snug text-cyan-100">
      <span className="mb-0.5 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-cyan-300">
        <Sparkles className="h-3 w-3" />
        Net Çıkarım
      </span>
      {text}
    </div>
  );
}

function MiniBarSparkline({
  values,
  color = '#22d3ee',
}: {
  values: number[];
  color?: string;
}) {
  const max = Math.max(...values, 1);
  return (
    <svg viewBox="0 0 120 28" className="h-7 w-full" aria-hidden="true">
      {values.map((v, i) => {
        const h = Math.max(3, (v / max) * 24);
        const w = 120 / values.length - 3;
        const x = i * (120 / values.length) + 1.5;
        return (
          <rect
            key={i}
            x={x}
            y={26 - h}
            width={Math.max(3, w)}
            height={h}
            rx={2}
            fill={color}
            fillOpacity={0.35 + (i / Math.max(1, values.length - 1)) * 0.65}
          />
        );
      })}
    </svg>
  );
}

function CountryLiveBox({ country }: { country: CountryMacroStat }) {
  const popRef = useRef<HTMLDivElement>(null);
  const bRef = useRef<HTMLDivElement>(null);
  const dRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const anchor = {
      population: country.population,
      popYear: country.popYear,
      birthRate: country.birthRate,
      deathRate: country.deathRate,
    };

    const tick = (ts: number) => {
      if (document.visibilityState !== 'hidden' && ts - last >= 120) {
        last = ts;
        const s = deterministicDemographyEngine.computeSnapshot(anchor);
        if (popRef.current) popRef.current.textContent = FMT.format(s.currentPopulation);
        if (bRef.current) bRef.current.textContent = `+${FMT.format(s.birthsToday)}`;
        if (dRef.current) dRef.current.textContent = `-${FMT.format(s.deathsToday)}`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [country]);

  return (
    <div className="space-y-2 tabular-nums">
      <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3">
        <div className="text-[10px] uppercase tracking-wider text-cyan-300">
          Anlık Nüfus Tahmini ({country.popYear} WB)
        </div>
        <div ref={popRef} className="mt-1 font-mono text-xl font-extrabold text-white" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
          <div className="text-[10px] text-slate-400">Bugün Doğan</div>
          <div ref={bRef} className="mt-0.5 font-mono text-sm font-bold text-emerald-400" />
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
          <div className="text-[10px] text-slate-400">Bugün Ölen</div>
          <div ref={dRef} className="mt-0.5 font-mono text-sm font-bold text-rose-400" />
        </div>
      </div>
    </div>
  );
}

function getEntityMeta(entity: SelectedEntity): { badge: string; title: string; insight: string } {
  switch (entity.type) {
    case 'country': {
      const net = entity.data.birthRate - entity.data.deathRate;
      const dir = net >= 0 ? 'doğal nüfus artışı' : 'doğal nüfus azalışı';
      return {
        badge: 'Ülke Karnesi (WB + WHO)',
        title: entity.data.nameTr,
        insight: `${entity.data.nameTr} yılda binde ${FMT1.format(Math.abs(net))} ${dir} eğiliminde; ortalama yaşam beklentisi ${FMT1.format(entity.data.whoLifeExp ?? entity.data.lifeExp)} yıl.`,
      };
    }
    case 'earthquake':
      return {
        badge: 'Canlı Deprem (USGS)',
        title: `M ${entity.data.mag.toFixed(1)} Deprem`,
        insight:
          entity.data.mag >= 5.5
            ? 'Yüksek büyüklükte sismik olay; bölgesel tsunami ve artçı aktivite takibi önerilir.'
            : entity.data.depthKm < 30
            ? 'Sığ odaklı deprem olduğundan yüzeye yakın bölgelerde daha belirgin hissedilebilir.'
            : 'Orta/derin odaklı sismik hareket; geniş alanda hafif sarsıntı üretebilir.',
      };
    case 'eonet':
      return {
        badge: `NASA EONET • ${entity.data.categoryLabelTr}`,
        title: entity.data.title,
        insight: `${entity.data.categoryLabelTr} kategorisindeki aktif doğa olayı uydu gözlemleriyle izleniyor.`,
      };
    case 'forest':
      return {
        badge: 'Orman İzleme (GFW)',
        title: entity.data.region,
        insight: `${entity.data.country} bölgesinde ${FMT.format(entity.data.lossHa)} hektar yıllık orman kaybı baskısı ve %${entity.data.fireConfidence} yangın güven skoru gözleniyor.`,
      };
    case 'airQuality':
      return {
        badge: 'Hava Kalitesi (Open-Meteo)',
        title: `${entity.data.city} (${entity.data.country})`,
        insight:
          entity.data.pm25 >= 35
            ? 'PM2.5 değeri yüksek; hassas gruplar için açık hava aktivitesinin sınırlandırılması önerilir.'
            : 'Partikül seviyesi görece kontrollü; anlık NO₂ ve ozon değerleri olağan aralıkta.',
      };
    case 'electricity':
      return {
        badge: 'Elektrik Şebekesi (Karbon)',
        title: entity.data.countryName,
        insight: `Şebeke elektriğinin %${entity.data.renewablePct} kısmı yenilenebilir kaynaklardan sağlanıyor (${entity.data.carbonIntensity} gCO₂/kWh).`,
      };
    case 'aurora':
      return {
        badge: 'NOAA SWPC • Uzay Havası',
        title: `Kp ${entity.data.kpIndex.toFixed(1)} — ${entity.data.stormLevelTr}`,
        insight: `Güneş rüzgarı ${FMT.format(entity.data.solarWindKms)} km/sn hızında; kutup ışıkları ${Math.round(entity.data.northOvalLat)}° enlemlerine kadar inebilir.`,
      };
    case 'city':
      return {
        badge: `Şehir • ${entity.data.countryName}`,
        title: `${entity.data.name}${entity.data.admin1 ? `, ${entity.data.admin1}` : ''}`,
        insight: `${entity.data.name}, ${entity.data.countryName} sınırları içindeki canlı şehir istihbarat paneli; nüfus, hava durumu, hava kalitesi ve yakın çevre akışları burada birleştiriliyor.`,
      };
    case 'flight':
      return {
        badge: 'Uçuş Takibi (ADS-B)',
        title: entity.data.callsign,
        insight: `${entity.data.origin}–${entity.data.destination} rotasında ${FMT.format(entity.data.altitudeM)} m irtifada seyrediyor.`,
      };
    case 'vessel':
      return {
        badge: `Denizcilik (AIS) • ${entity.data.vesselType}`,
        title: entity.data.name,
        insight: `${entity.data.originPort} limanından ${entity.data.destPort} limanına ${FMT1.format(entity.data.speedKnots)} knot hızla ilerliyor.`,
      };
    case 'port':
      return {
        badge: 'Küresel Liman',
        title: entity.data.name,
        insight: `Yıllık ${FMT1.format(entity.data.annualTeuM)} milyon TEU konteyner hacmiyle küresel tedarik zincirinin kritik düğümlerinden biri.`,
      };
    case 'iss':
      return {
        badge: 'ISS Telemetri',
        title: 'Uluslararası Uzay İstasyonu',
        insight: `Yörüngede ${FMT.format(entity.data.velocityKmh)} km/sa hızla ilerleyen istasyon günde yaklaşık 16 tur tamamlıyor.`,
      };
    case 'satellite':
      return {
        badge: `Uydu Takibi • ${entity.data.category}`,
        title: entity.data.name,
        insight: `${FMT.format(entity.data.altitudeKm)} km irtifada ve ${FMT.format(entity.data.swathKm)} km tarama genişliğinde yörünge görevi. ${entity.data.simulated ? 'Konum bilgisi basitleştirilmiş modelle hesaplanıyor (canlı TLE değil).' : 'Canlı konum verisi kullanılıyor.'}`,
      };
    case 'cable':
      return {
        badge: 'Denizaltı Fiber Altyapı',
        title: entity.data.name,
        insight: `${FMT.format(entity.data.lengthKm)} km uzunluğundaki hat, ${entity.data.countries.length} ülkeyi ${entity.data.capacityTbps} Tbps kapasiteyle bağlıyor.`,
      };
    case 'cyber':
      return {
        badge: `Siber Tehdit • ${entity.data.attackType}`,
        title: `${entity.data.sourceCountry} → ${entity.data.targetCountry}`,
        insight: `${entity.data.gbps} Gbps yoğunluğunda ${entity.data.attackType} anomalisi tespit edildi (şiddet: ${entity.data.severity.toUpperCase()}).`,
      };
    case 'news':
      if (entity.data.simulated) {
        return {
          badge: 'Örnek Haber Verisi (Canlı Değil)',
          title: entity.data.title,
          insight: 'Bu kayıt, canlı haber servisine ulaşılamadığında gösterilen temsili örnek veridir; gerçek bir haber makalesi veya kaynak raporu değildir.',
        };
      }
      return {
        badge: `Jeopolitik Haber • ${entity.data.tone.toUpperCase()}`,
        title: entity.data.title,
        insight: `${entity.data.countryName} (${entity.data.region}) kaynaklı GDELT indeks kaydı; kategori "${entity.data.category}" ve ton "${entity.data.tone}" başlık anahtar sözcükleriyle sınıflandırılmıştır.`,
      };
    case 'webcam':
      return {
        badge: 'Canlı Kamera (LOD)',
        title: entity.data.title,
        insight: `${entity.data.city}, ${entity.data.country} konumundaki herkese açık canlı yayın penceresi.`,
      };
    case 'weatherPoint':
      return {
        badge: `Anlık Hava Durumu • ${entity.data.source === 'live' ? 'Open-Meteo' : entity.data.source === 'cache' ? 'Önbellek' : 'Tahmini'}`,
        title: entity.data.locationLabel,
        insight: `${entity.data.conditionTr}; sıcaklık ${FMT1.format(entity.data.temperatureC)}°C (hissedilen ${FMT1.format(entity.data.apparentTemperatureC)}°C), rüzgar ${FMT1.format(entity.data.windSpeedKmh)} km/sa.`,
      };
    case 'epidemicCountry': {
      const dm = DISEASE_VISUAL_META[entity.data.disease];
      return {
        badge: `Salgın Haritası • ${dm.shortTr}`,
        title: entity.data.nameTr,
        insight: `${entity.data.nameTr} için ${dm.labelTr} risk düzeyi "${entity.data.riskLevel.toUpperCase()}"; ${FMT1.format(entity.data.value)} ${entity.data.unitLabel} (${entity.data.year}).`,
      };
    }
    case 'epidemicHotspot': {
      const dm = DISEASE_VISUAL_META[entity.data.disease];
      return {
        badge: `Aktif Salgın Odağı • ${dm.shortTr}`,
        title: entity.data.title,
        insight: `${entity.data.countryName} bölgesinde ${FMT.format(entity.data.casesReported)} bildirilen vaka ile ${entity.data.severity.toUpperCase()} düzeyinde sürveyans aktif.`,
      };
    }
  }
}

function extractContextCoords(
  entity: SelectedEntity
): { lat: number; lng: number; label: string; iso3: string | null; countryName: string | null } {
  switch (entity.type) {
    case 'city':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: `${entity.data.name}, ${entity.data.countryName}`,
        iso3: entity.data.countryIso3,
        countryName: entity.data.countryName,
      };
    case 'country':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.nameTr,
        iso3: entity.data.iso3,
        countryName: entity.data.nameTr,
      };
    case 'weatherPoint':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.locationLabel,
        iso3: null,
        countryName: entity.data.locationLabel,
      };
    case 'airQuality':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: `${entity.data.city}, ${entity.data.country}`,
        iso3: null,
        countryName: entity.data.country,
      };
    case 'electricity':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.countryName,
        iso3: entity.data.countryIso3,
        countryName: entity.data.countryName,
      };
    case 'epidemicCountry':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.nameTr,
        iso3: entity.data.iso3,
        countryName: entity.data.nameTr,
      };
    case 'epidemicHotspot':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.countryName,
        iso3: entity.data.countryIso3,
        countryName: entity.data.countryName,
      };
    case 'news':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.countryName,
        iso3: entity.data.countryIso3 ?? null,
        countryName: entity.data.countryName,
      };
    case 'earthquake':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.place,
        iso3: null,
        countryName: entity.data.place,
      };
    case 'eonet':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.title,
        iso3: null,
        countryName: null,
      };
    case 'forest':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.region,
        iso3: null,
        countryName: entity.data.country,
      };
    case 'flight':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.callsign,
        iso3: null,
        countryName: entity.data.country,
      };
    case 'vessel':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.name,
        iso3: null,
        countryName: entity.data.flag,
      };
    case 'port':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.name,
        iso3: null,
        countryName: entity.data.country,
      };
    case 'webcam':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.data.city,
        iso3: null,
        countryName: entity.data.country,
      };
    case 'iss':
    case 'satellite':
      return {
        lat: entity.data.lat,
        lng: entity.data.lng,
        label: entity.type === 'iss' ? 'ISS' : entity.data.name,
        iso3: null,
        countryName: null,
      };
    case 'cable':
      return {
        lat: entity.data.landingPoints[0]?.lat ?? 39,
        lng: entity.data.landingPoints[0]?.lng ?? 35,
        label: entity.data.name,
        iso3: null,
        countryName: entity.data.countries[0] ?? null,
      };
    case 'cyber':
      return {
        lat: entity.data.endLat,
        lng: entity.data.endLng,
        label: entity.data.targetCountry,
        iso3: null,
        countryName: entity.data.targetCountry,
      };
    case 'aurora':
      return {
        lat: entity.data.northOvalLat,
        lng: 15,
        label: 'Kuzey Kutup Bölgesi',
        iso3: null,
        countryName: null,
      };
  }
}

export default function RightDetailDrawer({
  countries = [],
  news,
  eonetEvents,
  forestHotspots,
  earthquakes = [],
  earthquakeBbox = null,
  flights = [],
  vessels = [],
  satellites = [],
  cities = [],
  cameras = [],
  connectivityData = null,
  onOpenStandaloneRadar,
}: RightDetailDrawerProps) {
  const selectedEntity = useGlobeStore((s) => s.selectedEntity);
  const selectEntity = useGlobeStore((s) => s.selectEntity);
  const closeEntityPanel = useGlobeStore((s) => s.closeEntityPanel);
  const openWebcam = useGlobeStore((s) => s.openWebcam);
  const sourceStatus = useGlobeStore((s) => s.sourceStatus);
  const activeTab = useGlobeStore((s) => s.activeDrawerTab);
  const setActiveTab = useGlobeStore((s) => s.setActiveDrawerTab);

  useEffect(() => {
    if (!selectedEntity) return;
    if (selectedEntity.type === 'weatherPoint') {
      setActiveTab('atmosphere');
    }
  }, [selectedEntity, setActiveTab]);

  const countryNews = useMemo(() => {
    if (selectedEntity?.type !== 'country') return [];
    const c = selectedEntity.data;
    const norm = c.nameTr.toLocaleLowerCase('tr-TR');
    return news
      .filter(
        (n) =>
          n.countryName.toLocaleLowerCase('tr-TR').includes(norm) ||
          norm.includes(n.countryName.toLocaleLowerCase('tr-TR')) ||
          Math.hypot(n.lat - c.lat, n.lng - c.lng) <= 15
      )
      .slice(0, 3);
  }, [selectedEntity, news]);

  const countryFires = useMemo(() => {
    if (selectedEntity?.type !== 'country') return [];
    const c = selectedEntity.data;
    const norm = c.nameTr.toLocaleLowerCase('tr-TR');
    const items: Array<{ id: string; title: string; sub: string; url?: string }> = [];

    for (const f of forestHotspots) {
      if (
        f.country.toLocaleLowerCase('tr-TR').includes(norm) ||
        Math.hypot(f.lat - c.lat, f.lng - c.lng) <= 13
      ) {
        items.push({
          id: f.id,
          title: f.region,
          sub: `${FMT.format(f.lossHa)} ha • Yangın %${f.fireConfidence}`,
        });
      }
    }

    for (const ev of eonetEvents) {
      if (Math.hypot(ev.lat - c.lat, ev.lng - c.lng) <= 13) {
        items.push({
          id: ev.id,
          title: ev.title,
          sub: ev.categoryLabelTr,
          url: ev.sourceUrl,
        });
      }
    }

    return items.slice(0, 3);
  }, [selectedEntity, forestHotspots, eonetEvents]);

  if (!selectedEntity) return null;

  // Resolve freshest dead-reckoned telemetry for moving entities so the open
  // drawer live-updates without resetting the user's selection.
  const liveFlight =
    selectedEntity.type === 'flight'
      ? (flights.find((f) => f.id === selectedEntity.data.id) ?? selectedEntity.data)
      : null;
  const liveVessel =
    selectedEntity.type === 'vessel'
      ? (vessels.find((v) => v.id === selectedEntity.data.id) ?? selectedEntity.data)
      : null;
  const liveSatellite =
    selectedEntity.type === 'satellite'
      ? (satellites.find((s) => s.id === selectedEntity.data.id) ?? selectedEntity.data)
      : null;

  const meta = getEntityMeta(selectedEntity);
  const ctx = extractContextCoords(selectedEntity);

  return (
    <aside className="glass-hud fixed right-3 top-[72px] z-30 flex max-h-[calc(100vh-146px)] w-[356px] max-w-[92vw] flex-col gap-3 overflow-y-auto rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-cyan-300">
            {meta.badge}
          </span>
          <h2 className="mt-1.5 text-base font-bold text-white leading-snug">{meta.title}</h2>
        </div>
        <button
          type="button"
          aria-label="Detay panelini kapat"
          onClick={(e) => {
            e.stopPropagation();
            closeEntityPanel();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 6-Tab Navigation Bar */}
      <nav
        aria-label="Detay Sekmeleri"
        className="grid grid-cols-6 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1"
      >
        {DRAWER_TABS.map(({ id, label, icon: Icon }) => {
          const isCurrent = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[8.5px] font-semibold transition-colors ${
                isCurrent
                  ? 'border border-cyan-400/45 bg-cyan-500/20 text-cyan-100'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {activeTab === 'atmosphere' && (
        <SectionErrorBoundary resetKey={`${activeTab}-${ctx.label}`} label="Atmosfer sekmesi">
          <AtmosphereTab
            lat={ctx.lat}
            lng={ctx.lng}
            label={ctx.label}
            initialData={selectedEntity.type === 'weatherPoint' ? selectedEntity.data : null}
          />
        </SectionErrorBoundary>
      )}

      {activeTab === 'radar' && (
        <SectionErrorBoundary resetKey={`${activeTab}-${ctx.label}`} label="Radar sekmesi">
          <RadarSummaryTab
            lat={ctx.lat}
            lng={ctx.lng}
            label={ctx.label}
            flights={flights}
            vessels={vessels}
            flightSource={sourceStatus.flights}
            onOpenStandaloneRadar={onOpenStandaloneRadar}
          />
        </SectionErrorBoundary>
      )}

      {activeTab === 'disasters' && (
        <SectionErrorBoundary resetKey={activeTab} label="Afetler sekmesi">
          <DisastersTab
            earthquakes={earthquakes}
            earthquakeBbox={earthquakeBbox}
            eonetEvents={eonetEvents}
          />
        </SectionErrorBoundary>
      )}

      {activeTab === 'elections-news' && (
        <SectionErrorBoundary resetKey={`${activeTab}-${ctx.iso3 ?? ''}`} label="2027 & Haberler sekmesi">
          <div className="space-y-4">
            <Elections2027Tab countryIso3={ctx.iso3} countryName={ctx.countryName} />
            <div className="h-px bg-white/10" />
            <CountryNewsTab countryIso3={ctx.iso3} countryName={ctx.countryName} />
          </div>
        </SectionErrorBoundary>
      )}

      {activeTab === 'layers' && (
        <SectionErrorBoundary resetKey={`${activeTab}-${ctx.iso3 ?? ''}`} label="Katmanlar & Kameralar sekmesi">
          <LayersCamerasTab
            cameras={cameras}
            focusedCountryCode={
              ctx.iso3 ? ISO3_TO_ISO2[ctx.iso3.toUpperCase()] ?? undefined : undefined
            }
            focusedCountryName={ctx.countryName}
          />
        </SectionErrorBoundary>
      )}

      {activeTab === 'overview' && (
        <>
          <InsightCard text={meta.insight} />

      {selectedEntity.type === 'country' && (
        <div className="space-y-3">
          <ProvenanceBadge
            sourceName="World Bank + WHO GHO (Sayaç: Referans Model)"
            status={mapSourceModeToProvenance(sourceStatus.population)}
            updatedAt={new Date().toISOString()}
          />
          <div className="text-xs text-slate-400">
            {selectedEntity.data.region} • ISO-3: {selectedEntity.data.iso3}
          </div>
          <CountryLiveBox country={selectedEntity.data} />
          <CountryMinimumWageCard iso3={selectedEntity.data.iso3} />
          <CountryCompareCard
            primary={selectedEntity.data}
            countries={countries}
            connectivityData={connectivityData}
          />
          <CountryCitiesCard countryIso3={selectedEntity.data.iso3} cities={cities} />
          <div className="space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
              <span className="text-slate-400">Doğum / Ölüm Oranı</span>
              <span className="font-semibold text-white">
                <span className="text-emerald-300">{FMT1.format(selectedEntity.data.birthRate)}‰</span>
                {' / '}
                <span className="text-rose-300">{FMT1.format(selectedEntity.data.deathRate)}‰</span>
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
              <span className="text-slate-400">Yaşam Beklentisi (WB)</span>
              <span className="font-semibold text-white">
                {FMT1.format(selectedEntity.data.lifeExp)} yıl
              </span>
            </div>
            {selectedEntity.data.whoLifeExp != null && (
              <div className="flex justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2">
                <span className="text-emerald-200">WHO WHOSIS_000001</span>
                <span className="font-semibold text-emerald-300">
                  {FMT1.format(selectedEntity.data.whoLifeExp)} yıl
                </span>
              </div>
            )}
            <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
              <span className="text-slate-400">GSYİH</span>
              <span className="font-semibold text-cyan-300">
                {selectedEntity.data.gdpUsd
                  ? `$${FMT2.format(selectedEntity.data.gdpUsd / 1e12)} Trilyon`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
              <span className="text-slate-400">Enflasyon (TÜFE)</span>
              <span className="font-semibold text-amber-300">
                {selectedEntity.data.inflationPct != null
                  ? `%${FMT1.format(selectedEntity.data.inflationPct)}`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
              <span className="text-slate-400">Şebeke CO₂ / Yenilenebilir</span>
              <span className="font-semibold text-emerald-300">
                {selectedEntity.data.carbonIntensity != null
                  ? `${Math.round(selectedEntity.data.carbonIntensity)} g/kWh`
                  : '—'}
                {selectedEntity.data.renewablePct != null
                  ? ` • %${Math.round(selectedEntity.data.renewablePct)}`
                  : ''}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="mb-1 text-[9px] uppercase tracking-wider text-slate-400">
              {selectedEntity.data.yearly && selectedEntity.data.yearly.some((y) => y.population != null)
                ? `Nüfus Eğilimi (${selectedEntity.data.yearly[0]?.year}–${selectedEntity.data.yearly[selectedEntity.data.yearly.length - 1]?.year}, World Bank)`
                : 'Nüfus Referans Değeri (WB)'}
            </div>
            <MiniBarSparkline
              values={
                selectedEntity.data.yearly && selectedEntity.data.yearly.some((y) => y.population != null)
                  ? selectedEntity.data.yearly.filter((y) => y.population != null).map((y) => y.population as number)
                  : [selectedEntity.data.population]
              }
            />
          </div>
          {/* 4.5G/5G Connectivity & Speed Card */}
          {(() => {
            const conn = connectivityData?.countries.find(
              (c) => c.iso3 === selectedEntity.data.iso3
            );
            return (
              <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-2.5 text-xs tabular-nums">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <Wifi className="h-3.5 w-3.5" />
                  <span>4.5G / 5G Çekim Kalitesi &amp; Hız</span>
                </div>
                {conn ? (
                  <>
                    <ProvenanceBadge
                      sourceName={conn.sourceName}
                      status={mapSourceModeToProvenance(conn.source)}
                      updatedAt={conn.updatedAt}
                      note={conn.sourceNote ?? connectivityData?.statusNote}
                    />
                    <div className="grid grid-cols-2 gap-1.5 text-center font-mono">
                      <div className="rounded-lg bg-white/[0.04] p-2">
                        <div className="text-[9px] text-slate-400">İndirme (DL)</div>
                        <div className="text-sm font-bold text-emerald-300">
                          {FMT1.format(conn.downloadMbps)} Mbps
                        </div>
                      </div>
                      <div className="rounded-lg bg-white/[0.04] p-2">
                        <div className="text-[9px] text-slate-400">Yükleme (UL)</div>
                        <div className="text-sm font-bold text-cyan-300">
                          {FMT1.format(conn.uploadMbps)} Mbps
                        </div>
                      </div>
                      <div className="rounded-lg bg-white/[0.04] p-2">
                        <div className="text-[9px] text-slate-400">RTT / Gecikme</div>
                        <div className="text-xs font-bold text-white">{conn.latencyMs} ms</div>
                      </div>
                      <div className="rounded-lg bg-white/[0.04] p-2">
                        <div className="text-[9px] text-slate-400">Jitter / Skor</div>
                        <div className="text-xs font-bold text-amber-300">
                          {FMT1.format(conn.jitterMs)} ms • {conn.qualityScore}/100
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-[10px] text-slate-400">
                    Bu ülke için doğrulanmış 4.5G/5G ölçüm verisi bulunamadı.
                  </p>
                )}
              </div>
            );
          })()}

          <button
            type="button"
            onClick={() => {
              void fetchPointWeather(
                selectedEntity.data.lat,
                selectedEntity.data.lng,
                selectedEntity.data.nameTr
              ).then((data) => {
                selectEntity({ type: 'weatherPoint', data });
              });
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            <CloudSun className="h-3.5 w-3.5" />
            <span>Anlık Hava Durumu (Open-Meteo)</span>
          </button>

          {/* Country 24h Regional News */}
          <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-300">
              <Newspaper className="h-3 w-3" />
              <span>{countryNews.some((n) => n.simulated) ? 'Örnek Bölgesel Haberler (Simüle)' : 'Son 24 Saat Bölgesel Haberler'}</span>
            </div>
            {countryNews.length > 0 ? (
              <div className="space-y-1.5">
                {countryNews.map((n) => {
                  const inner = (
                    <>
                      <div className="line-clamp-2 text-[11px] font-medium text-slate-100">{n.title}</div>
                      <div className="mt-0.5 text-[9px] text-slate-400">
                        {n.source} • {n.countryName}
                      </div>
                    </>
                  );
                  return n.url ? (
                    <a
                      key={n.id}
                      href={n.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-lg border border-white/[0.06] bg-white/[0.03] p-2 hover:border-cyan-400/40"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div
                      key={n.id}
                      className="rounded-lg border border-amber-500/20 bg-amber-500/[0.04] p-2"
                    >
                      {inner}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-slate-500">
                Bu bölge için son 24 saatte öne çıkan haber kaydı yok.
              </p>
            )}
          </div>

          {/* Country Active Wildfires & Natural Events */}
          <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
              <Flame className="h-3 w-3" />
              <span>Aktif Orman Yangınları &amp; Afetler</span>
            </div>
            {countryFires.length > 0 ? (
              <div className="space-y-1.5">
                {countryFires.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-lg border border-orange-500/20 bg-orange-500/[0.06] px-2.5 py-1.5"
                  >
                    <div className="truncate text-[11px] font-medium text-orange-100">
                      {f.title}
                    </div>
                    <div className="text-[9px] text-slate-400">{f.sub}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-slate-500">
                Yakın çevrede aktif orman yangını veya EONET uyarısı yok.
              </p>
            )}
          </div>
        </div>
      )}

      {selectedEntity.type === 'earthquake' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <p className="text-slate-300">{selectedEntity.data.place}</p>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Derinlik</span>
            <span className="font-semibold text-white">{selectedEntity.data.depthKm.toFixed(1)} km</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Koordinat</span>
            <span className="font-mono text-white">
              {selectedEntity.data.lat.toFixed(2)}, {selectedEntity.data.lng.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Zaman</span>
            <span className="text-white">{new Date(selectedEntity.data.time).toLocaleString('tr-TR')}</span>
          </div>
          <a
            href={selectedEntity.data.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 py-2 font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            <span>USGS Raporunu Aç</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {selectedEntity.type === 'eonet' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Kategori</span>
            <span className="font-semibold text-orange-300">{selectedEntity.data.categoryLabelTr}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Koordinat</span>
            <span className="font-mono text-white">
              {selectedEntity.data.lat.toFixed(2)}, {selectedEntity.data.lng.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Tarih</span>
            <span className="text-white">{new Date(selectedEntity.data.date).toLocaleString('tr-TR')}</span>
          </div>
          <a
            href={selectedEntity.data.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-orange-400/40 bg-orange-500/15 py-2 font-semibold text-orange-200 hover:bg-orange-500/25"
          >
            <span>NASA EONET Kaynağı</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {selectedEntity.type === 'forest' && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Orman Kaybı</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-orange-300">
                {FMT.format(selectedEntity.data.lossHa)} ha
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Yangın Güveni</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-rose-300">
                %{selectedEntity.data.fireConfidence}
              </div>
            </div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Ülke / Bölge</span>
            <span className="font-semibold text-white">{selectedEntity.data.country}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Referans Yılı</span>
            <span className="font-mono text-white">{selectedEntity.data.baseYear}</span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'airQuality' && (
        <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <div className="text-[10px] text-slate-400">PM2.5</div>
            <div className="mt-0.5 font-mono text-base font-bold text-amber-300">
              {selectedEntity.data.pm25.toFixed(1)}
            </div>
            <div className="text-[9px] text-slate-500">µg/m³</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <div className="text-[10px] text-slate-400">Avrupa AQI</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-300">
              {selectedEntity.data.aqiScore}
            </div>
            <div className="text-[9px] text-slate-500">İndeks</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <div className="text-[10px] text-slate-400">NO₂</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-white">
              {selectedEntity.data.no2.toFixed(1)} µg/m³
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <div className="text-[10px] text-slate-400">Ozon (O₃)</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-white">
              {selectedEntity.data.ozone.toFixed(0)} µg/m³
            </div>
          </div>
          <div className="col-span-2 flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">UV İndeksi</span>
            <span className="font-mono font-bold text-cyan-300">
              {selectedEntity.data.uvIndex.toFixed(1)}
            </span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'electricity' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 text-center">
            <div className="font-mono text-xl font-extrabold text-yellow-200">
              {selectedEntity.data.carbonIntensity} gCO₂/kWh
            </div>
            <div className="text-[10px] text-slate-300">Anlık Karbon Yoğunluğu</div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-emerald-300">Yenilenebilir %{selectedEntity.data.renewablePct}</span>
              <span className="text-rose-300">Fosil %{selectedEntity.data.fossilPct}</span>
            </div>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="bg-emerald-400"
                style={{ width: `${selectedEntity.data.renewablePct}%` }}
              />
              <div
                className="bg-rose-400"
                style={{ width: `${selectedEntity.data.fossilPct}%` }}
              />
            </div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Bölge Kodu</span>
            <span className="font-mono text-white">{selectedEntity.data.zone}</span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'aurora' && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
            <div className="font-mono text-2xl font-extrabold text-emerald-300">
              Kp {selectedEntity.data.kpIndex.toFixed(1)}
            </div>
            <div className="text-[10px] text-slate-200">{selectedEntity.data.stormLevelTr}</div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Güneş Rüzgarı</span>
            <span className="font-mono text-white">{FMT.format(selectedEntity.data.solarWindKms)} km/sn</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Kuzey Oval Enlemi</span>
            <span className="font-mono text-emerald-300">{selectedEntity.data.northOvalLat.toFixed(1)}° K</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Güney Oval Enlemi</span>
            <span className="font-mono text-violet-300">{selectedEntity.data.southOvalLat.toFixed(1)}° G</span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'city' && (
        <CityDetailView city={selectedEntity.data} countries={countries} />
      )}

      {selectedEntity.type === 'flight' && (
        <FlightEnrichedDetail flight={liveFlight ?? selectedEntity.data} />
      )}

      {selectedEntity.type === 'vessel' && liveVessel && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 p-3 text-center">
            <div className="text-sm font-bold text-white">
              {liveVessel.originPort} → {liveVessel.destPort}
            </div>
            <div className="mt-0.5 text-[10px] text-teal-300">{liveVessel.vesselType}</div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Hız</span>
            <span className="font-mono text-white">{FMT1.format(liveVessel.speedKnots)} knot</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Bayrak</span>
            <span className="text-white">{liveVessel.flag}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Rota Açısı</span>
            <span className="font-mono text-white">{Math.round(liveVessel.headingDeg)}°</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Canlı Konum</span>
            <span className="font-mono text-white">
              {liveVessel.lat.toFixed(2)}, {liveVessel.lng.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'port' && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Ülke</span>
            <span className="font-semibold text-white">{selectedEntity.data.country}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Yıllık Konteyner Hacmi</span>
            <span className="font-mono font-bold text-amber-300">
              {FMT1.format(selectedEntity.data.annualTeuM)} Milyon TEU
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Koordinat</span>
            <span className="font-mono text-white">
              {selectedEntity.data.lat.toFixed(2)}, {selectedEntity.data.lng.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'iss' && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-3 text-center">
            <div className="font-mono text-lg font-extrabold text-cyan-200">
              {FMT.format(selectedEntity.data.velocityKmh)} km/sa
            </div>
            <div className="text-[10px] text-slate-300">
              Yörünge Hızı ({selectedEntity.data.visibility})
            </div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">İrtifa</span>
            <span className="font-mono text-white">{selectedEntity.data.altitudeKm.toFixed(1)} km</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Koordinat</span>
            <span className="font-mono text-white">
              {selectedEntity.data.lat.toFixed(2)}, {selectedEntity.data.lng.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Görüş Alanı Çapı</span>
            <span className="font-mono text-white">{FMT.format(selectedEntity.data.footprintKm)} km</span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'satellite' && liveSatellite && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-3 text-center">
            <div className="font-mono text-lg font-extrabold text-cyan-200">
              {FMT.format(liveSatellite.velocityKmh)} km/sa
            </div>
            <div className="text-[10px] text-slate-300">
              NORAD #{liveSatellite.noradId} • {liveSatellite.category}
            </div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">İrtifa</span>
            <span className="font-mono text-white">{liveSatellite.altitudeKm.toFixed(1)} km</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Tarama Genişliği (Swath)</span>
            <span className="font-mono text-emerald-300">{FMT.format(liveSatellite.swathKm)} km</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Koordinat</span>
            <span className="font-mono text-white">
              {liveSatellite.lat.toFixed(2)}, {liveSatellite.lng.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'cable' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Uzunluk</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-indigo-300">
                {FMT.format(selectedEntity.data.lengthKm)} km
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Kapasite</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300">
                {selectedEntity.data.capacityTbps} Tbps
              </div>
            </div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Hizmet Yılı (RFS)</span>
            <span className="font-mono text-white">{selectedEntity.data.rfsYear}</span>
          </div>
          <div className="rounded-lg bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] text-slate-400">Konsorsiyum / Sahipler</div>
            <div className="mt-0.5 text-white">{selectedEntity.data.owners}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] text-slate-400">Bağlı Ülkeler</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {selectedEntity.data.countries.map((c) => (
                <span key={c} className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200">
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {selectedEntity.type === 'cyber' && (
        <div className="space-y-2 text-xs tabular-nums">
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center">
            <div className="font-mono text-xl font-extrabold text-rose-300">
              {selectedEntity.data.gbps} Gbps
            </div>
            <div className="text-[10px] text-rose-100">{selectedEntity.data.attackType}</div>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Kaynak → Hedef</span>
            <span className="font-semibold text-white">
              {selectedEntity.data.sourceCountry} → {selectedEntity.data.targetCountry}
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Şiddet</span>
            <span className="font-mono uppercase text-amber-300">{selectedEntity.data.severity}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Zaman</span>
            <span className="text-white">{new Date(selectedEntity.data.timestamp).toLocaleTimeString('tr-TR')}</span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'news' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 text-slate-400">
            <span>{selectedEntity.data.countryName}</span>
            <span>•</span>
            <span>{selectedEntity.data.region}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                selectedEntity.data.tone === 'gerilim'
                  ? 'bg-rose-500/20 text-rose-300'
                  : selectedEntity.data.tone === 'pozitif'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-sky-500/20 text-sky-300'
              }`}
            >
              {selectedEntity.data.tone}
            </span>
          </div>
          <p className="leading-relaxed text-slate-200">{selectedEntity.data.summary}</p>
          {selectedEntity.data.url ? (
            <a
              href={selectedEntity.data.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2 font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <span>Kaynağa Git ({selectedEntity.data.source})</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-center text-[11px] text-amber-200">
              Örnek / simüle kayıt — harici makale bağlantısı yoktur.
            </div>
          )}
        </div>
      )}

      {selectedEntity.type === 'webcam' && (
        <div className="space-y-2.5 text-xs">
          <p className="text-slate-300">
            {selectedEntity.data.city}, {selectedEntity.data.country} ({selectedEntity.data.category})
          </p>
          <button
            type="button"
            onClick={() => openWebcam(selectedEntity.data)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/20 py-2 font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            <Video className="h-3.5 w-3.5" />
            <span>Canlı Önizlemeyi Aç</span>
          </button>
        </div>
      )}

      {selectedEntity.type === 'weatherPoint' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3 text-center">
            <div className="font-mono text-2xl font-extrabold text-white">
              {FMT1.format(selectedEntity.data.temperatureC)}°C
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-sky-200">
              {selectedEntity.data.conditionTr}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-400">
              Hissedilen: {FMT1.format(selectedEntity.data.apparentTemperatureC)}°C
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Nem</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-cyan-300">
                %{selectedEntity.data.humidityPct}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">UV İndeksi</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-amber-300">
                {FMT1.format(selectedEntity.data.uvIndex)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Rüzgar Hızı</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-teal-300">
                {FMT1.format(selectedEntity.data.windSpeedKmh)} km/sa
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <div className="text-[10px] text-slate-400">Rüzgar Yönü</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-white">
                {selectedEntity.data.windDirectionDeg}°
              </div>
            </div>
          </div>

          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Yüzey Basıncı</span>
            <span className="font-mono font-semibold text-white">
              {selectedEntity.data.pressureHpa} hPa
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Koordinat</span>
            <span className="font-mono text-white">
              {selectedEntity.data.lat.toFixed(2)}, {selectedEntity.data.lng.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'epidemicCountry' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center">
            <div className="font-mono text-xl font-extrabold text-white">
              {FMT1.format(selectedEntity.data.value)}
            </div>
            <div className="mt-0.5 text-[10px] text-rose-200">
              {selectedEntity.data.unitLabel}
            </div>
            <span
              className={`mt-1.5 inline-block rounded px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                selectedEntity.data.riskLevel === 'kritik'
                  ? 'bg-rose-500/30 text-rose-200'
                  : selectedEntity.data.riskLevel === 'yuksek'
                  ? 'bg-orange-500/30 text-orange-200'
                  : selectedEntity.data.riskLevel === 'orta'
                  ? 'bg-amber-500/30 text-amber-200'
                  : 'bg-emerald-500/25 text-emerald-200'
              }`}
            >
              Risk: {selectedEntity.data.riskLevel}
            </span>
          </div>

          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Hastalık</span>
            <span className="font-semibold text-white">
              {DISEASE_VISUAL_META[selectedEntity.data.disease].labelTr}
            </span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">İnsidans / Değer</span>
            <span className="font-mono text-cyan-300">
              {FMT1.format(selectedEntity.data.incidencePer100k)}
            </span>
          </div>
          {selectedEntity.data.deaths != null && (
            <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
              <span className="text-slate-400">Bildirilen Ölüm</span>
              <span className="font-mono font-semibold text-rose-300">
                {FMT.format(selectedEntity.data.deaths)}
              </span>
            </div>
          )}
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Gözlem Yılı</span>
            <span className="font-mono text-white">{selectedEntity.data.year}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Kaynak</span>
            <span className="truncate text-right text-[11px] text-slate-200">
              {selectedEntity.data.sourceLabel}
            </span>
          </div>
        </div>
      )}

      {selectedEntity.type === 'epidemicHotspot' && (
        <div className="space-y-2.5 text-xs tabular-nums">
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-center">
            <div className="font-mono text-xl font-extrabold text-rose-200">
              {FMT.format(selectedEntity.data.casesReported)}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-300">
              Bildirilen Vaka • Şiddet: {selectedEntity.data.severity.toUpperCase()}
            </div>
          </div>

          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Ülke / Bölge</span>
            <span className="font-semibold text-white">{selectedEntity.data.countryName}</span>
          </div>
          <div className="flex justify-between rounded-lg bg-white/[0.04] px-3 py-2">
            <span className="text-slate-400">Bildirim Tarihi</span>
            <span className="font-mono text-white">{selectedEntity.data.date}</span>
          </div>
          <p className="leading-relaxed text-slate-200">{selectedEntity.data.summary}</p>
          <a
            href={selectedEntity.data.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/15 py-2 font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            <span>WHO Salgın Kaynağını Aç</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
        </>
      )}
    </aside>
  );
}
