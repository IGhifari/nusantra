'use client';

import Link from 'next/link';
import OfflineBanner from '../../components/OfflineBanner';
import ThemeToggle from '../../components/ThemeToggle';

const LINE_COVERAGE = [
  {
    mode: 'KRL Commuter Line & KA Bandara',
    badgeClass: 'bg-transit-krl text-white',
    summary: '8 rute · 85 stasiun',
    details:
      'KRL Bogor Line (Jakarta Kota – Bogor) + Cabang Nambo, KRL Cikarang Line (via Manggarai & Pasar Senen), KRL Rangkasbitung Line (termasuk Stasiun Jatake), KRL Tangerang Line, KRL Tanjung Priok / Pink Line (termasuk Stasiun JIS satu arah barat), dan KA Bandara Soekarno-Hatta (pola reguler 6 stasiun).',
  },
  {
    mode: 'TransJakarta',
    badgeClass: 'bg-transit-tj text-white',
    summary: '32 rute · 528 halte',
    details:
      '31 rute & 519 halte dari seed GTFS (cakupan sebagian, belum mencakup seluruh pengumpan non-BRT atau Mikrotrans) ditambah rute TransJabodetabek P11 (Bogor – Blok M) dengan 9 halte baru.',
  },
  {
    mode: 'MRT Jakarta',
    badgeClass: 'bg-transit-mrt text-white',
    summary: '1 rute · 13 stasiun',
    details:
      'Jalur Utara–Selatan Fase 1 (Lebak Bulus Grab – Bundaran HI Bank DKI). Fase 2A belum dimasukkan karena belum beroperasi penuh.',
  },
  {
    mode: 'LRT Jabodebek & LRT Jakarta',
    badgeClass: 'bg-transit-lrt text-white',
    summary: '3 rute · 27 stasiun',
    details:
      'LRT Jabodebek Cibubur Line (Dukuh Atas – Harjamukti) & Bekasi Line (Dukuh Atas – Jatimulya; berbagi 8 stasiun trunk Dukuh Atas – Cawang, 18 stasiun unik) serta LRT Jakarta Fase 1A + 1B aktif (Pegangsaan Dua – Manggarai, 9 stasiun aktif; Matraman & Proklamasi sementara melintas langsung).',
  },
];

const DATA_SOURCES = [
  {
    service: 'TransJakarta (seed dasar)',
    source: 'GTFS TransJakarta via TUMI Data Hub (gtfs-jakarta), cakupan sebagian 31 rute & 519 halte',
    verified: 'April 2024',
    doc: 'db/seeds/tj_gtfs_seed.sql',
  },
  {
    service: 'TransJabodetabek P11 (Bogor – Blok M)',
    source: 'GTFS resmi PT Transportasi Jakarta (gtfs.transjakarta.co.id, arsip 20 Nov 2026)',
    verified: '3 Desember 2026',
    doc: 'data/p11_sources.md',
  },
  {
    service: 'KRL Bogor Line (utama)',
    source: 'Wikipedia (KAI Commuter Bogor Line) & koordinat OpenStreetMap Nominatim',
    verified: 'Lihat dokumen sumber',
    doc: 'data/stasiun_bogor_line.xlsx',
  },
  {
    service: 'KRL Bogor Cabang Nambo',
    source: 'KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
    verified: '3 Desember 2026',
    doc: 'data/nambo_branch_sources.md',
  },
  {
    service: 'KRL Cikarang Line (Blue Line)',
    source: 'KAI Commuter, Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
    verified: '3 Desember 2026',
    doc: 'data/blue_line_sources.md',
  },
  {
    service: 'KRL Rangkasbitung Line (Green Line)',
    source: 'KAI Commuter (Gapeka 2026 & Stasiun Jatake), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
    verified: '3 Desember 2026',
    doc: 'data/green_line_sources.md',
  },
  {
    service: 'KRL Tangerang Line (Brown Line)',
    source: 'KAI Commuter (Gapeka 2026), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
    verified: '3 Desember 2026',
    doc: 'data/brown_line_sources.md',
  },
  {
    service: 'KRL Tanjung Priok (Pink) & KA Bandara',
    source: 'KAI Commuter (Gapeka 2026, operasional JIS satu arah), Wikipedia ID/EN, OSM Nominatim & Wikidata P625',
    verified: '3 Desember 2026',
    doc: 'data/pink_basoetta_sources.md',
  },
  {
    service: 'MRT Jakarta, LRT Jabodebek, & LRT Jakarta',
    source: 'PT MRT Jakarta (Pergub DKI 34/2019), PT KAI LRT Jabodebek, PT LRT Jakarta, OSM Nominatim & Wikidata P625',
    verified: '3 Desember 2026',
    doc: 'data/mrt_lrt_sources.md',
  },
];

export default function TentangPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="mb-3 overflow-hidden rounded-card">
        <OfflineBanner message="Mode offline — halaman informasi tetap dapat dibaca." />
      </div>

      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground shadow-control transition hover:border-primary lg:min-h-[38px]"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <ThemeToggle variant="segmented" />
      </header>

      <div className="space-y-5">
        {/* Ringkasan Aplikasi */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <div className="inline-flex items-center gap-2">
            <span className="rounded-pill bg-accent-lime px-3 py-0.5 text-[11px] font-bold tracking-wide text-on-accent-lime">
              TENTANG APLIKASI
            </span>
          </div>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-foreground">
            Transit Companion Jabodetabek
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Transit Companion adalah web app ringan (PWA) untuk merencanakan rute gabungan antarmoda transportasi umum Jabodetabek beserta estimasi tarif, estimasi waktu tempuh, dan laporan kondisi stasiun/halte dari sesama penumpang. Aplikasi ini berjalan di atas data jaringan statis lokal dan tidak bergantung pada API posisi kendaraan real-time resmi operator.
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
            <div className="rounded-control bg-muted p-3">
              <dt className="text-[11px] font-medium text-label">Total Rute</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground">44 rute</dd>
            </div>
            <div className="rounded-control bg-muted p-3">
              <dt className="text-[11px] font-medium text-label">Stasiun &amp; Halte</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground">653 titik</dd>
            </div>
            <div className="rounded-control bg-muted p-3">
              <dt className="text-[11px] font-medium text-label">Tautan Transit</dt>
              <dd className="mt-0.5 text-lg font-bold text-foreground">660 tautan</dd>
            </div>
          </dl>
        </section>

        {/* Cakupan Lini */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">Cakupan Lini Saat Ini</h2>
          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            {LINE_COVERAGE.map((item) => (
              <article key={item.mode} className="rounded-control bg-muted p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`rounded-pill px-2.5 py-0.5 text-[11px] font-bold ${item.badgeClass}`}>
                    {item.mode}
                  </span>
                  <span className="text-xs font-semibold text-foreground">{item.summary}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{item.details}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Atribusi & Sumber Data */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">Sumber &amp; Atribusi Data</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Peta dan koordinat memanfaatkan <strong>OpenStreetMap</strong> (&copy; OpenStreetMap contributors, ODbL) serta <strong>Wikidata</strong> (P625, CC0). Data GTFS dasar TransJakarta bersumber dari <strong>TUMI Data Hub</strong> untuk penggunaan non-komersial tanpa klaim kepemilikan.
          </p>

          <div className="mt-4 overflow-x-auto rounded-control border border-border">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Lini / Layanan</th>
                  <th className="px-3 py-2.5 font-semibold">Sumber</th>
                  <th className="px-3 py-2.5 font-semibold">Verifikasi</th>
                  <th className="px-3 py-2.5 font-semibold">Dokumen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card text-foreground">
                {DATA_SOURCES.map((row) => (
                  <tr key={row.service}>
                    <td className="px-3 py-2.5 font-semibold">{row.service}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{row.source}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{row.verified}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-label">
                      {row.doc}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Disclaimer Tarif & Estimasi Waktu */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">
            Disclaimer Tarif &amp; Estimasi Waktu
          </h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
            <li>
              Seluruh tarif dan durasi di aplikasi bersifat <strong>estimasi</strong> dan bukan jadwal ataupun penagihan resmi operator.
            </li>
            <li>
              Estimasi waktu tempuh dihitung dari durasi antar perhentian statis, estimasi jalan kaki transit, dan waktu tunggu rata-rata berbasis headway (<code className="rounded bg-muted px-1 py-0.5 text-foreground">headway / 2</code>), sehingga tidak mencerminkan kemacetan jalan raya atau gangguan operasional mendadak.
            </li>
            <li>
              Pada beberapa lintas (mis. KRL non-Bogor utama dan LRT Jabodebek), jarak antar stasiun dihitung dari koordinat PostGIS sehingga diberi tanda <strong>perkiraan</strong>. Tarif integrasi JakLingko (maks Rp10.000) belum dimodelkan; tarif dihitung terpisah per operator.
            </li>
            <li>
              Daftar stasiun aktif, headway, dan tarif perlu diverifikasi ulang secara berkala mengikuti pembaruan Gapeka atau kebijakan operator.
            </li>
          </ul>
        </section>

        {/* Cara Kerja Laporan Komunitas */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">
            Cara Kerja Laporan Komunitas
          </h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
            <li>
              <strong>Kedaluwarsa otomatis:</strong> laporan kepadatan (Lengang / Ramai / Penuh Sesak) tampil aktif selama <strong>60 menit</strong>, sedangkan laporan gangguan (Keterlambatan / Jalur Terganggu / Lainnya) tampil aktif selama <strong>3 jam</strong>.
            </li>
            <li>
              <strong>Upvote &amp; peringkat:</strong> setiap perangkat dapat memberi 1 upvote per laporan. Daftar laporan diurutkan berdasarkan kombinasi kebaruan dan jumlah upvote.
            </li>
            <li>
              <strong>Moderasi &amp; anti-spam:</strong> pengiriman laporan dibatasi maksimal <strong>5 laporan per perangkat per jam</strong> (ditambah pembatasan per IP). Laporan yang ditandai (flag) mencapai ambang <strong>3 perangkat unik</strong> akan disembunyikan otomatis dan dicatat di log moderasi admin.
            </li>
          </ul>
        </section>

        {/* Catatan Privasi */}
        <section className="rounded-card border border-border bg-card p-5 shadow-float sm:p-6">
          <h2 className="text-base font-bold tracking-tight text-foreground">Catatan Privasi</h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
            <li>
              <strong>Tanpa akun / login:</strong> aplikasi menggunakan ID perangkat anonim (UUID acak) yang disimpan di <code className="rounded bg-muted px-1 py-0.5 text-foreground">localStorage</code> browser Anda hanya untuk membatasi spam, upvote tunggal, dan flag penyalahgunaan.
            </li>
            <li>
              <strong>Lokasi perangkat:</strong> izin geolocation hanya dipakai sesaat di sisi klien saat Anda menekan tombol &ldquo;Lokasi saya&rdquo; atau &ldquo;Terdekat&rdquo; untuk mencari stasiun/halte dalam radius 3 km dan tidak disimpan sebagai riwayat perjalanan.
            </li>
            <li>
              <strong>Preferensi tema:</strong> pilihan tema (Terang / Gelap / Sistem) disimpan lokal di perangkat Anda.
            </li>
          </ul>
        </section>
      </div>

      <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-label">
        <span>Transit Companion · Proyek portofolio non-komersial</span>
        <div className="flex items-center gap-3">
          <Link href="/" className="font-semibold text-foreground hover:underline">
            Beranda
          </Link>
          <Link href="/admin" className="font-semibold text-foreground hover:underline">
            Moderasi Admin
          </Link>
        </div>
      </footer>
    </main>
  );
}
