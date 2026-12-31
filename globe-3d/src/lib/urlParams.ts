/**
 * Saf URL parametre ayrıştırıcıları.
 * Number(null) === 0 tuzağına düşmemek için parametre yoksa veya boşsa null döner.
 */
export function readFiniteNumberParam(
  params: URLSearchParams,
  key: string
): number | null {
  if (!params.has(key)) return null;
  const raw = params.get(key);
  if (raw == null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
