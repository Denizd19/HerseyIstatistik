export type AdsbProviderId =
  | 'opensky'
  | 'adsb_lol'
  | 'adsb_fi'
  | 'airplanes_live'
  | 'avio_adsb'
  | 'adsbx';

export interface AdsbProviderSpec {
  id: AdsbProviderId;
  name: string;
  endpoint: string;
  requiresKey: boolean;
  envKeyHint?: string;
  rateLimitNote: string;
  licenseNote: string;
  commercialAllowed: 'yes' | 'restricted' | 'paid_tier';
  coverage: 'global' | 'regional_250nm' | 'feeder_network';
}

export const ADSB_PROVIDER_SPECS: AdsbProviderSpec[] = [
  {
    id: 'opensky',
    name: 'OpenSky Network',
    endpoint: 'https://opensky-network.org/api/states/all',
    requiresKey: false,
    envKeyHint: 'OPENSKY_CLIENT_ID / OPENSKY_CLIENT_SECRET (OAuth2)',
    rateLimitNote: 'Anonim: ~400 kredi/gün; OAuth2: 4.000 kredi/gün (45–60 sn sunucu önbelleği önerilir)',
    licenseNote: 'Akademik / ticari olmayan kullanım ücretsiz; ticari kullanım için lisans gerekir.',
    commercialAllowed: 'restricted',
    coverage: 'global',
  },
  {
    id: 'adsb_lol',
    name: 'adsb.lol',
    endpoint: 'https://api.adsb.lol/v2/lat/{lat}/lon/{lon}/dist/{dist}',
    requiresKey: false,
    rateLimitNote: 'Anahtarsız 250 NM yarıçap sorgusu; makul hız sınırı (~1 istek/sn)',
    licenseNote: 'ODbL / Açık topluluk verisi (atıf gerekir, kurumsal SLA yok).',
    commercialAllowed: 'yes',
    coverage: 'regional_250nm',
  },
  {
    id: 'adsb_fi',
    name: 'adsb.fi',
    endpoint: 'https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{dist}',
    requiresKey: false,
    rateLimitNote: 'Anahtarsız 250 NM yarıçap sorgusu; ~1 istek/sn',
    licenseNote: 'Açık topluluk ADS-B verisi; yüksek hacimli ticari kullanım kısıtlı.',
    commercialAllowed: 'restricted',
    coverage: 'regional_250nm',
  },
  {
    id: 'airplanes_live',
    name: 'airplanes.live',
    endpoint: 'https://api.airplanes.live/v2/point/{lat}/{lon}/{dist}',
    requiresKey: false,
    rateLimitNote: 'Anahtarsız 250 NM yarıçap; 1 istek/sn sınırı (feeder öncelikli)',
    licenseNote: 'Ticari olmayan topluluk erişimi; ticari kullanım için ayrı anlaşma gerekir.',
    commercialAllowed: 'restricted',
    coverage: 'regional_250nm',
  },
  {
    id: 'avio_adsb',
    name: 'AvioADSB',
    endpoint: 'https://api.avioadsb.com/v2/point/{lat}/{lon}/{dist}',
    requiresKey: true,
    envKeyHint: 'AVIOADSB_API_KEY',
    rateLimitNote: 'Feeder / API anahtarı katmanına göre 60–600 istek/dk',
    licenseNote: 'API anahtarı ve kullanım koşullarına tabi; ticari plan desteklenir.',
    commercialAllowed: 'paid_tier',
    coverage: 'feeder_network',
  },
  {
    id: 'adsbx',
    name: 'ADS-B Exchange',
    endpoint: 'https://adsbexchange-com1.p.rapidapi.com/v2/lat/{lat}/lon/{lon}/dist/{dist}/',
    requiresKey: true,
    envKeyHint: 'ADSBX_API_KEY (RapidAPI / Enterprise)',
    rateLimitNote: 'RapidAPI / kurumsal abonelik kotasına bağlı',
    licenseNote: 'Ücretli ticari lisans (anonim ücretsiz uç nokta kapalıdır).',
    commercialAllowed: 'paid_tier',
    coverage: 'global',
  },
];

export function getAdsbProviderSpec(id: AdsbProviderId): AdsbProviderSpec {
  return ADSB_PROVIDER_SPECS.find((p) => p.id === id) ?? ADSB_PROVIDER_SPECS[0]!;
}
