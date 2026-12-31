import type { Metadata } from 'next';
import AiAnalyzerClient from '@/components/ai/AiAnalyzerClient';

export const metadata: Metadata = {
  title: 'AI Analizci — HerŞeyİstatistik',
  description: 'Küresel istatistik ve haber metinleri için hızlı, güvenli sunucu tabanlı AI analiz aracı.',
};

export default function AiPage() {
  return <AiAnalyzerClient />;
}
