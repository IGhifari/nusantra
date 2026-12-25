import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import PwaRegister from '../components/PwaRegister';

const SITE_TITLE = 'Nusantra — Panduan Transportasi Umum Indonesia';
const SITE_DESCRIPTION =
  'Panduan rute, estimasi tarif, dan laporan penumpang untuk transportasi umum darat dan laut di wilayah yang tersedia.';

export const metadata: Metadata = {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  manifest: '/manifest.json',
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: 'Nusantra',
    locale: 'id_ID',
    type: 'website',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F7F5' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1116' },
  ],
};

// Runs synchronously before paint to eliminate dark/light FOUC
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('tc_theme');var m=(s==='light'||s==='dark'||s==='system')?s:'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var el=document.documentElement;el.classList.toggle('dark',d);el.dataset.themeMode=m;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-brand selection:text-brand-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[900] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-pill focus:border focus:border-border focus:bg-brand focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-brand-ink focus:shadow-float"
        >
          Lewati ke konten utama
        </a>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
