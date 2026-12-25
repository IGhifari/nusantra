'use client';

import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useRef } from 'react';
import Link from 'next/link';
import ThemeToggle from '../ThemeToggle';

export const HOME_TAB_IDS = {
  route: 'home-tab-route',
  explore: 'home-tab-explore',
} as const;

export const HOME_TABPANEL_IDS = {
  route: 'home-tabpanel-route',
  explore: 'home-tabpanel-explore',
} as const;

interface HomeDrawerHeaderProps {
  activeTab: string;
  wsLive: boolean;
  hasPlanResult: boolean;
  stopsCount: number;
  onResetPlan: () => void;
  onSelectTab: (tab: string) => void;
}

export default function HomeDrawerHeader({
  activeTab,
  wsLive,
  hasPlanResult,
  stopsCount,
  onResetPlan,
  onSelectTab,
}: HomeDrawerHeaderProps) {
  const routeTabRef = useRef<HTMLButtonElement | null>(null);
  const exploreTabRef = useRef<HTMLButtonElement | null>(null);

  function activateTab(nextTab: 'route' | 'explore') {
    onSelectTab(nextTab);
    const target = nextTab === 'route' ? routeTabRef.current : exploreTabRef.current;
    target?.focus();
  }

  function handleTabKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      activateTab(activeTab === 'route' ? 'explore' : 'route');
    } else if (e.key === 'Home') {
      e.preventDefault();
      activateTab('route');
    } else if (e.key === 'End') {
      e.preventDefault();
      activateTab('explore');
    }
  }
  return (
    <>
      {/* Drawer Header */}
      <header className="flex items-center justify-between px-5 pb-3 pt-3 lg:pt-4">
        <div className="flex items-center gap-2">
          <h1 className="text-[18px] font-bold tracking-tight text-foreground">
            {activeTab === 'route' ? 'Perjalanan' : 'Stasiun & Halte'}
          </h1>
          {wsLive && (
            <span
              role="status"
              aria-atomic="true"
              className="inline-flex items-center gap-1 rounded-pill border border-status-success-fg/20 bg-status-success-bg px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-status-success-fg"
              title="Pembaruan laporan live aktif"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-status-success-fg" />
              LIVE
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {hasPlanResult && activeTab === 'route' && (
            <button
              type="button"
              onClick={onResetPlan}
              title="Reset rute"
              className="min-h-[44px] rounded-pill border border-border px-3 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-foreground lg:min-h-[36px]"
            >
              Reset
            </button>
          )}
          <div className="flex items-center gap-1.5 lg:hidden">
            <ThemeToggle variant="icon" />
            <Link
              href="/tentang"
              title="Tentang dan Data"
              aria-label="Tentang dan Data"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </Link>
            <Link
              href="/admin"
              title="Moderasi Admin"
              aria-label="Moderasi Admin"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="5" r="1.5" fill="currentColor" />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                <circle cx="12" cy="19" r="1.5" fill="currentColor" />
              </svg>
            </Link>
          </div>
        </div>
      </header>

      {/* Pill segmented tabs */}
      <div className="px-5 pb-3.5">
        <div role="tablist" aria-label="Mode tampilan" className="grid grid-cols-2 rounded-pill border border-border bg-subtle p-1">
          <button
            ref={routeTabRef}
            id={HOME_TAB_IDS.route}
            type="button"
            role="tab"
            aria-selected={activeTab === 'route'}
            aria-controls={HOME_TABPANEL_IDS.route}
            tabIndex={activeTab === 'route' ? 0 : -1}
            onClick={() => onSelectTab('route')}
            onKeyDown={handleTabKeyDown}
            className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
              activeTab === 'route'
                ? 'bg-brand text-brand-ink shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Rute
          </button>
          <button
            ref={exploreTabRef}
            id={HOME_TAB_IDS.explore}
            type="button"
            role="tab"
            aria-selected={activeTab === 'explore'}
            aria-controls={HOME_TABPANEL_IDS.explore}
            tabIndex={activeTab === 'explore' ? 0 : -1}
            onClick={() => onSelectTab('explore')}
            onKeyDown={handleTabKeyDown}
            className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
              activeTab === 'explore'
                ? 'bg-brand text-brand-ink shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Halte (<span className="font-mono tabular-nums">{stopsCount}</span>)
          </button>
        </div>
      </div>
    </>
  );
}
