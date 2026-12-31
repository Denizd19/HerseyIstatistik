/**
 * Harici API alanlarını (USGS place, haber başlığı, ülke/şehir adı vb.) HTML
 * tooltip veya innerHTML içine yerleştirirken kaçış karakterleriyle güvenli hale getirir.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
