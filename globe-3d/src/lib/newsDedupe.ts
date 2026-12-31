import type { GeopoliticalNewsItem } from '@/services/types';

export const ISO3_TO_ISO2: Record<string, string> = {
  TUR: 'TR', USA: 'US', DEU: 'DE', GBR: 'GB', FRA: 'FR', JPN: 'JP', CHN: 'CN',
  IND: 'IN', BRA: 'BR', EGY: 'EG', RUS: 'RU', UKR: 'UA', ITA: 'IT', ESP: 'ES',
  POL: 'PL', IRN: 'IR', ISR: 'IL', SAU: 'SA', ARE: 'AE', QAT: 'QA', CAN: 'CA',
  MEX: 'MX', IDN: 'ID', KOR: 'KR', PAK: 'PK', ZAF: 'ZA', NGA: 'NG', ARG: 'AR',
  AUS: 'AU', GRC: 'GR', FIN: 'FI', CHE: 'CH', EST: 'EE', KEN: 'KE', NLD: 'NL',
  SWE: 'SE', NOR: 'NO', BEL: 'BE', AUT: 'AT', PRT: 'PT', CZE: 'CZ', ROU: 'RO',
  HUN: 'HU', AZE: 'AZ', GEO: 'GE', IRQ: 'IQ', SYR: 'SY', JOR: 'JO', LBN: 'LB',
};

// GDELT FIPS-2 sourcecountry codes mapped from ISO-2
export const ISO2_TO_GDELT_FIPS: Record<string, string> = {
  TR: 'TU', US: 'US', DE: 'GM', GB: 'UK', FR: 'FR', JP: 'JA', CN: 'CH',
  IN: 'IN', BR: 'BR', EG: 'EG', RU: 'RS', UA: 'UP', IT: 'IT', ES: 'SP',
  PL: 'PL', IR: 'IR', IL: 'IS', SA: 'SA', AE: 'AE', QA: 'QA', CA: 'CA',
  MX: 'MX', ID: 'ID', KR: 'KS', PK: 'PK', ZA: 'SF', NG: 'NI', AR: 'AR',
  AU: 'AS', GR: 'GR', FI: 'FI', CH: 'SZ', EE: 'EN', KE: 'KE', NL: 'NL',
  SE: 'SW', NO: 'NO',
};

/**
 * Strips tracking query params (utm_*, fbclid, etc.), fragments, trailing slashes,
 * and `www.` so identical articles from slightly different URLs collapse cleanly.
 */
export function canonicalizeNewsUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const cleanParams = new URLSearchParams();
    u.searchParams.forEach((v, k) => {
      const lk = k.toLowerCase();
      if (
        !lk.startsWith('utm_') &&
        lk !== 'fbclid' &&
        lk !== 'gclid' &&
        lk !== 'ref' &&
        lk !== 'source'
      ) {
        cleanParams.set(k, v);
      }
    });
    const path = u.pathname.replace(/\/+$/, '') || '/';
    const qs = cleanParams.toString();
    return `${host}${path}${qs ? `?${qs}` : ''}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function normalizeTitleFingerprint(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9çğıöşü]+/g, ' ')
    .trim()
    .slice(0, 72);
}

/**
 * Deduplicates news strictly by `(countryIso2 + canonicalUrl)` and normalized title
 * fingerprint so the same story never repeats within or across country feeds.
 */
export function deduplicateCountryNews(
  items: GeopoliticalNewsItem[],
  scopeIso2?: string
): GeopoliticalNewsItem[] {
  const seenKeys = new Set<string>();
  const seenTitles = new Set<string>();
  const out: GeopoliticalNewsItem[] = [];

  for (const item of items) {
    const iso2 = (scopeIso2 || item.countryIso2 || 'GLOBAL').toUpperCase();
    const canonical = item.canonicalId || canonicalizeNewsUrl(item.url);
    const dedupeKey = `${iso2}::${canonical}`;
    const titleKey = `${iso2}::${normalizeTitleFingerprint(item.title)}`;

    if (seenKeys.has(dedupeKey) || seenTitles.has(titleKey)) continue;
    seenKeys.add(dedupeKey);
    seenTitles.add(titleKey);
    out.push({
      ...item,
      countryIso2: item.countryIso2 || (scopeIso2 ? scopeIso2.toUpperCase() : undefined),
      canonicalId: canonical,
    });
  }

  return out;
}
