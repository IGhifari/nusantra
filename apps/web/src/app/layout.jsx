import './globals.css';
import PwaRegister from '../components/PwaRegister';

export const metadata = {
  title: 'Transit Companion — KRL & TransJakarta',
  description: 'Rute gabungan KRL Bogor Line & TransJakarta serta laporan kondisi komunitas.',
  manifest: '/manifest.json',
};

export const viewport = {
  themeColor: '#18181b',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#ececec] text-zinc-900 antialiased selection:bg-[#c8f53b] selection:text-zinc-900">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
