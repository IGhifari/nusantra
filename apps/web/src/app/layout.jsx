import './globals.css';
import PwaRegister from '../components/PwaRegister';

export const metadata = {
  title: 'Transit Companion — KRL, MRT, LRT & TransJakarta',
  description:
    'Rute gabungan KRL Commuter Line, MRT Jakarta, LRT Jabodebek, LRT Jakarta, dan TransJakarta serta laporan kondisi komunitas.',
  manifest: '/manifest.json',
};

export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ececec' },
    { media: '(prefers-color-scheme: dark)', color: '#0f0f12' },
  ],
};

// Runs synchronously before paint to eliminate dark/light FOUC
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('tc_theme');var m=(s==='light'||s==='dark'||s==='system')?s:'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var el=document.documentElement;el.classList.toggle('dark',d);el.dataset.themeMode=m;}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased selection:bg-accent-lime selection:text-on-accent-lime">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
