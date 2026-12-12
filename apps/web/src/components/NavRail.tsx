'use client';


import Link from 'next/link';
import ThemeToggle from './ThemeToggle';

export default function NavRail({
  activeTab,
  onlyReported,
  reportedCount,
  onSelectRouteTab,
  onSelectExploreTab,
  onSelectReportedTab,
  onNearby,
}: { activeTab: string; onlyReported: boolean; reportedCount: number; onSelectRouteTab: () => void; onSelectExploreTab: () => void; onSelectReportedTab: () => void; onNearby: () => void }) {
  return (
    <nav
      aria-label="Navigasi utama"
      className="pointer-events-auto fixed bottom-4 left-4 top-4 z-[450] hidden w-[60px] flex-col items-center justify-between rounded-card border border-border bg-card py-3.5 shadow-float lg:flex"
    >
      {/* Brand mark */}
      <button
        type="button"
        onClick={onSelectRouteTab}
        title="Nusantra"
        aria-label="Nusantra — Beranda"
        className="flex h-10 w-10 items-center justify-center rounded-control bg-brand font-mono text-[14px] font-extrabold tracking-tight text-brand-ink shadow-sm transition-colors hover:bg-brand-hover"
      >
        N
      </button>

      {/* Center nav icons */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onSelectRouteTab}
          title="Perencana Rute"
          aria-label="Perencana Rute"
          aria-pressed={activeTab === 'route'}
          className={`flex h-10 w-10 items-center justify-center rounded-control transition-colors ${
            activeTab === 'route'
              ? 'bg-brand text-brand-ink shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="19" r="3" />
            <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
            <circle cx="18" cy="5" r="3" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onSelectExploreTab}
          title="Stasiun & Halte"
          aria-label="Stasiun & Halte"
          aria-pressed={activeTab === 'explore' && !onlyReported}
          className={`flex h-10 w-10 items-center justify-center rounded-control transition-colors ${
            activeTab === 'explore' && !onlyReported
              ? 'bg-brand text-brand-ink shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onSelectReportedTab}
          title={`Laporan Live (${reportedCount})`}
          aria-label={`Laporan Live, ${reportedCount} titik aktif`}
          aria-pressed={activeTab === 'explore' && onlyReported}
          className={`relative flex h-10 w-10 items-center justify-center rounded-control transition-colors ${
            activeTab === 'explore' && onlyReported
              ? 'bg-brand text-brand-ink shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
            <path d="M12 8v4l2.5 2.5" />
          </svg>
          {reportedCount > 0 && (
            <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-pill bg-destructive ring-2 ring-card" />
          )}
        </button>

        <button
          type="button"
          onClick={onNearby}
          title="Halte Terdekat"
          aria-label="Cari Halte Terdekat"
          className="flex h-10 w-10 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="3 11 22 2 13 21 11 13 3 11" />
          </svg>
        </button>
      </div>

      {/* Bottom utility links */}
      <div className="flex flex-col items-center gap-2">
        <ThemeToggle variant="icon" />
        <Link
          href="/tentang"
          title="Tentang dan Data"
          aria-label="Tentang dan Data"
          className="flex h-10 w-10 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </Link>
        <Link
          href="/admin"
          title="Panel Moderasi Admin"
          aria-label="Panel Moderasi Admin"
          className="flex h-10 w-10 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </Link>
      </div>
    </nav>
  );
}
