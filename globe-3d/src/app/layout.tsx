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

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://herseyistatistik.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'HerŞeyİstatistik 3D — Küresel Canlı Veri ve Etkileşimli Dünya Küresi',
    template: '%s | HerŞeyİstatistik',
  },
  description:
    '60 FPS etkileşimli 3D Dünya Küresi ve 2D harita üzerinde canlı USGS depremleri, World Bank/WHO istatistikleri, ADS-B uçuş radarı, Digitraffic deniz trafiği, NASA FIRMS yangınları, RainViewer yağış radarı ve kamu kameraları.',
  keywords: [
    'HerŞeyİstatistik',
    '3D dünya küresi',
    'canlı deprem haritası',
    'uçak radarı',
    'yağış radarı',
    'dünya nüfus sayacı',
    'Türkiye istatistikleri',
    'açık veri',
  ],
  openGraph: {
    type: 'website',
    locale: 'tr_TR',
    url: SITE_URL,
    siteName: 'HerŞeyİstatistik',
    title: 'HerŞeyİstatistik 3D — Küresel Canlı Veri ve Etkileşimli Dünya Küresi',
    description:
      'Gerçek zamanlı küresel istatistikler, canlı uçuş & deniz trafiği, depremler, aktif yangınlar, yağış radarı ve ülke profilleri.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HerŞeyİstatistik 3D — Küresel Canlı Veri Platformu',
    description:
      'Etkileşimli 3D/2D dünya haritası üzerinde gerçek açık veri kaynaklarından canlı küresel telemetri ve istatistikler.',
  },
  robots: {
    index: true,
    follow: true,
  },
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
