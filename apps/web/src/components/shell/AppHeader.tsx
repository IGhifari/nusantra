'use client';

import ThemeToggle from '../ThemeToggle';

interface AppHeaderProps {
  wsLive: boolean;
  onSelectHome: () => void;
}

export function AppHeader({ wsLive, onSelectHome }: AppHeaderProps) {
  return (
    <>
      {/* Desktop upper-left floating Nusantra wordmark above vertical navigation rail */}
      <div className="pointer-events-auto fixed left-4 top-4 z-[450] hidden h-12 items-center gap-2.5 rounded-card border border-border bg-card/95 px-3 shadow-float backdrop-blur-md lg:flex">
        <button
          type="button"
          onClick={onSelectHome}
          title="Nusantra"
          className="inline-flex items-center gap-2.5 rounded-control pr-1 text-left transition-opacity hover:opacity-90"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-brand-ink shadow-sm"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 13V3l9 10V3" />
            </svg>
          </span>
          <span className="text-[15px] font-bold tracking-tight text-foreground">Nusantra</span>
        </button>
        {wsLive && (
          <span
            role="status"
            aria-atomic="true"
            className="inline-flex items-center gap-1 rounded-pill border border-status-success-fg/20 bg-status-success-bg px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wider text-status-success-fg"
            title="Pembaruan laporan live aktif"
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-status-success-fg" />
            LIVE
          </span>
        )}
      </div>

      {/* Mobile top floating bar: compact brand pill (left) + accessible theme button (right) */}
      <div className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[450] flex items-center justify-between gap-2 lg:hidden">
        <div className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-card border border-border bg-card/95 px-2.5 shadow-float backdrop-blur-md">
          <button
            type="button"
            onClick={onSelectHome}
            title="Nusantra"
            className="inline-flex min-h-[44px] items-center gap-2 pr-0.5 text-left"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-brand-ink"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 13V3l9 10V3" />
              </svg>
            </span>
            <span className="text-[14px] font-bold tracking-tight text-foreground">Nusantra</span>
          </button>
          {wsLive && (
            <span
              className="inline-flex items-center gap-1 rounded-pill border border-status-success-fg/20 bg-status-success-bg px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-status-success-fg"
              title="Pembaruan laporan live aktif"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-status-success-fg" />
              LIVE
            </span>
          )}
        </div>

        <div className="pointer-events-auto">
          <ThemeToggle variant="icon" />
        </div>
      </div>
    </>
  );
}
