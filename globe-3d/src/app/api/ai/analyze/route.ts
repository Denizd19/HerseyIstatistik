import { NextResponse } from 'next/server';
import { checkAiRateLimit, validateAiInput } from '@/lib/aiRateLimit';

export const dynamic = 'force-dynamic';

const UPSTREAM_TIMEOUT_MS = 12_000;

const SYSTEM_INSTRUCTION = `Sen HerŞeyİstatistik için çalışan tarafsız bir Küresel İstatistik ve Haber Analizcisisin.
Kullanıcının verdiği metni veya ülke/konu sorusunu Türkçe olarak kısa, net ve yapılandırılmış Markdown biçiminde özetle:
1. **Tek Cümlelik Özet**
2. **Öne Çıkan Bulgular / Sayısal Göstergeler** (3-5 madde; metinde olmayan sayıları uydurma)
3. **Riskler & Dikkat Edilecek Noktalar** (2-3 madde)
4. **Veri Doğrulama Notu** (eksik veya teyit gerektiren noktaları açıkça belirt)`;

function buildDeterministicLocalAnalysis(text: string): string {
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

  const numLine =
    numbers.length > 0
      ? numbers.join(', ')
      : 'Metinde açık sayısal gösterge tespit edilmedi';

  return [
    `### 1. Tek Cümlelik Özet`,
    summary,
    ``,
    `### 2. Öne Çıkan Bulgular`,
    `- **Metin Ölçeği:** ${words.length} kelime, ${sentences.length || 1} cümle analiz edildi.`,
    `- **Tespit Edilen Sayısal İfadeler:** ${numLine}.`,
    sentences[1] ? `- **Ek Bağlam:** ${sentences[1].slice(0, 180)}` : `- **Ek Bağlam:** Tek paragraf / kısa konu özeti.`,
    ``,
    `### 3. Veri Doğrulama Notu`,
    `- Sunucuda \`GEMINI_API_KEY\` veya \`OPENAI_API_KEY\` tanımlı olmadığı için yerel kural tabanlı özetleme çalıştı; canlı LLM yanıtı yerine şeffaf yerel analiz üretildi.`,
  ].join('\n');
}

async function callGemini(text: string, apiKey: string, signal: AbortSignal): Promise<string> {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { temperature: 0.25, maxOutputTokens: 900 },
    }),
  });

  if (res.status === 429) throw new Error('RATE_LIMIT');
  if (res.status === 401 || res.status === 403) throw new Error('AUTH_ERROR');
  if (!res.ok) throw new Error(`UPSTREAM_${res.status}`);

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const output = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
  if (!output) throw new Error('EMPTY_RESPONSE');
  return output;
}

async function callOpenAi(text: string, apiKey: string, signal: AbortSignal): Promise<string> {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.25,
      max_tokens: 900,
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: text },
      ],
    }),
  });

  if (res.status === 429) throw new Error('RATE_LIMIT');
  if (res.status === 401 || res.status === 403) throw new Error('AUTH_ERROR');
  if (!res.ok) throw new Error(`UPSTREAM_${res.status}`);

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const output = json.choices?.[0]?.message?.content?.trim();
  if (!output) throw new Error('EMPTY_RESPONSE');
  return output;
}

export async function POST(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for');
  const clientIp = forwarded?.split(',')[0]?.trim() || 'local-client';
  const rl = checkAiRateLimit(clientIp, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Çok fazla istek gönderdiniz. Lütfen ${rl.retryAfterSec} saniye sonra tekrar deneyin.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec) },
      }
    );
  }

  let body: { text?: unknown };
  try {
    body = (await request.json()) as { text?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Geçersiz istek gövdesi (JSON bekleniyor).' },
      { status: 400 }
    );
  }

  const validated = validateAiInput(body.text);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!geminiKey && !openaiKey) {
    return NextResponse.json({
      mode: 'MOCK_LOCAL',
      provider: 'Yerel Kural Tabanlı Analiz (API Anahtarı Tanımlı Değil)',
      remainingQuota: rl.remaining,
      generatedAt: new Date().toISOString(),
      result: buildDeterministicLocalAnalysis(validated.text),
    });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const result = geminiKey
      ? await callGemini(validated.text, geminiKey, ctrl.signal)
      : await callOpenAi(validated.text, openaiKey!, ctrl.signal);

    return NextResponse.json({
      mode: 'LIVE',
      provider: geminiKey ? 'Google Gemini API' : 'OpenAI API',
      remainingQuota: rl.remaining,
      generatedAt: new Date().toISOString(),
      result,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'UNKNOWN';
    if (err instanceof Error && err.name === 'AbortError') {
      return NextResponse.json(
        { error: 'AI servisi zaman aşımına uğradı (12 sn). Lütfen tekrar deneyin.' },
        { status: 504 }
      );
    }
    if (msg === 'RATE_LIMIT') {
      return NextResponse.json(
        { error: 'AI sağlayıcı kota sınırına ulaştı. Bir süre sonra tekrar deneyin.' },
        { status: 429 }
      );
    }
    if (msg === 'AUTH_ERROR') {
      return NextResponse.json(
        { error: 'Sunucu AI API anahtarı geçersiz veya yetkisiz.' },
        { status: 502 }
      );
    }
    return NextResponse.json(
      { error: 'AI analizi sırasında beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.' },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
