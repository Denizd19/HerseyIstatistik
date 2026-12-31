/**
 * Deterministic rule-based Turkish briefing / analysis generator used when no AI API key
 * is configured or when an upstream AI provider times out / fails.
 */
export function buildDeterministicLocalAnalysis(
  text: string,
  reasonNote?: string
): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const words = text.split(/\s+/).filter(Boolean);
  const numbers = Array.from(new Set(text.match(/\b\d+(?:[.,]\d+)?%?\b/g) ?? [])).slice(0, 8);

  const summary =
    sentences[0] && sentences[0].length > 20
      ? sentences[0].slice(0, 220)
      : text.slice(0, 220);

  const bulletLines = lines.filter((l) => l.startsWith('- ')).slice(0, 4);
  const numLine =
    numbers.length > 0
      ? numbers.join(', ')
      : 'Metinde açık sayısal gösterge tespit edilmedi';

  const findings =
    bulletLines.length > 0
      ? bulletLines
      : [
          `- **Metin Ölçeği:** ${words.length} kelime, ${sentences.length || 1} cümle analiz edildi.`,
          `- **Tespit Edilen Sayısal İfadeler:** ${numLine}.`,
          sentences[1]
            ? `- **Ek Bağlam:** ${sentences[1].slice(0, 180)}`
            : `- **Ek Bağlam:** Tek paragraf / kısa konu özeti.`,
        ];

  return [
    `### 1. Tek Cümlelik Özet`,
    summary,
    ``,
    `### 2. Öne Çıkan Bulgular & Anomaliler`,
    ...findings,
    ``,
    `### 3. Veri Doğrulama & Model Notu`,
    `- ${
      reasonNote ||
      'Sunucuda GEMINI_API_KEY veya OPENAI_API_KEY tanımlı olmadığı için deterministik kural tabanlı özetleme çalıştı (MODEL / KURAL TABANLI).'
    }`,
  ].join('\n');
}
