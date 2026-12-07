import './globals.css';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import PwaRegister from '../components/PwaRegister';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

const SITE_TITLE = 'Nusantra — Panduan Transportasi Umum Indonesia';
const SITE_DESCRIPTION =
  'Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.';

export const metadata = {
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

export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F7F5' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1116' },
  ],
};

// Runs synchronously before paint to eliminate dark/light FOUC
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('tc_theme');var m=(s==='light'||s==='dark'||s==='system')?s:'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var el=document.documentElement;el.classList.toggle('dark',d);el.dataset.themeMode=m;}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-brand selection:text-brand-ink">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
