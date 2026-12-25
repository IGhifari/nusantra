'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (error && process.env.NODE_ENV !== 'production') {
      console.error('[Nusantra ErrorBoundary]', error);
    }
  }, [error]);

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-4 py-10 focus:outline-none">
      <section
        role="alert"
        className="w-full rounded-card border border-border bg-card p-6 text-center shadow-float"
      >
        <div
          aria-hidden="true"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-pill bg-status-danger-bg text-status-danger-fg"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <h1 className="mt-4 text-lg font-bold tracking-tight text-foreground">
          Terjadi gangguan pada halaman
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Aplikasi mengalami kendala tak terduga saat memuat tampilan. Anda dapat mencoba memuat ulang bagian ini atau kembali ke beranda.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset?.()}
            className="min-h-[44px] rounded-pill bg-primary px-5 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            Coba Lagi
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-pill border border-border bg-card px-5 text-xs font-semibold text-foreground transition-colors hover:border-primary"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </section>
    </main>
  );
}
