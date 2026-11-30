import './globals.css';
import PwaRegister from '../components/PwaRegister';

export const metadata = {
  title: 'Transit Companion — KRL & TransJakarta',
  description: 'Rute gabungan KRL Bogor Line & TransJakarta serta laporan kondisi komunitas.',
  manifest: '/manifest.json',
};

export const viewport = {
  themeColor: '#1f3864',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
