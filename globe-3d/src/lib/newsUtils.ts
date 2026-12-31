export type NewsCategory = 'diplomasi' | 'ekonomi' | 'guvenlik' | 'enerji';
export type NewsTone = 'pozitif' | 'notr' | 'gerilim';

/**
 * GDELT seendate ("20261228T143000Z" veya ISO) değerini ISO 8601 string'e çevirir.
 */
export function parseGdeltDate(seendate?: string, fallbackMs = Date.now()): string {
  if (seendate && /^\d{8}T\d{6}Z?$/.test(seendate)) {
    const y = Number(seendate.slice(0, 4));
    const m = Number(seendate.slice(4, 6)) - 1;
    const d = Number(seendate.slice(6, 8));
    const h = Number(seendate.slice(9, 11));
    const min = Number(seendate.slice(11, 13));
    const s = Number(seendate.slice(13, 15));
    const ms = Date.UTC(y, m, d, h, min, s);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  if (seendate) {
    const parsed = Date.parse(seendate);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return new Date(fallbackMs).toISOString();
}

export function classifyNewsCategory(title: string): NewsCategory {
  const t = title.toLowerCase();
  if (/(oil|gas|energy|pipeline|lng|nuclear power|electricity|enerji)/.test(t)) return 'enerji';
  if (/(war|military|missile|ceasefire|conflict|attack|drone|security|nato|defense)/.test(t)) return 'guvenlik';
  if (/(trade|tariff|market|economy|inflation|gdp|budget|central bank|export|import)/.test(t)) return 'ekonomi';
  return 'diplomasi';
}

export function classifyNewsTone(title: string): NewsTone {
  const t = title.toLowerCase();
  if (/(war|attack|strike|conflict|sanction|crisis|missile|killed|tension|threat|seizure)/.test(t)) return 'gerilim';
  if (/(agreement|deal|peace|cooperation|ceasefire|accord|partnership|summit|agrees)/.test(t)) return 'pozitif';
  return 'notr';
}
