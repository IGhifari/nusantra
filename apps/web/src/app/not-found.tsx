import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-4 py-10 focus:outline-none">
      <section className="w-full rounded-card border border-border bg-card p-6 text-center shadow-float">
        <span className="inline-flex rounded-pill border border-border bg-subtle px-3 py-1 font-mono text-xs font-bold tracking-wider text-foreground">
          404 · HALAMAN TIDAK DITEMUKAN
        </span>
        <h1 className="mt-3 text-xl font-bold tracking-tight text-foreground">
          Stasiun atau halaman tujuan tidak ditemukan
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Tautan yang Anda buka mungkin salah ketik atau sudah tidak tersedia. Kembali ke peta utama untuk mencari rute atau halte aktif.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-pill bg-primary px-5 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            Kembali ke Peta &amp; Rute
          </Link>
          <Link
            href="/tentang"
            className="inline-flex min-h-[44px] items-center rounded-pill border border-border bg-card px-5 text-xs font-semibold text-foreground transition-colors hover:border-primary"
          >
            Tentang &amp; Data
          </Link>
        </div>
      </section>
    </main>
  );
}
