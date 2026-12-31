import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'HerŞeyİstatistik 3D — Küresel Canlı Veri ve Etkileşimli Dünya Küresi',
  description:
    '60 FPS etkileşimli 3D Dünya Küresi üzerinde canlı depremler, nüfus, doğum/ölüm sayaçları, uçuşlar, jeopolitik haberler ve yakınlaştırmaya bağlı canlı kameralar.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={`${inter.variable} ${jetbrains.variable} dark`}>
      <body className="overflow-hidden bg-[#050811] font-sans text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
