'use client';

import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { useRef } from 'react';
import type { HomeSection } from '../shell/sheetState';

export const HOME_TAB_IDS = {
  route: 'home-tab-route',
  explore: 'home-tab-explore',
} as const;

export const HOME_TABPANEL_IDS = {
  route: 'home-tabpanel-route',
  explore: 'home-tabpanel-explore',
} as const;

const SECTION_TITLES: Record<HomeSection, string> = {
  route: 'Perjalanan',
  explore: 'Stasiun & Halte',
  saved: 'Tersimpan',
  settings: 'Setelan',
};

interface HomeDrawerHeaderProps {
  activeTab: HomeSection;
  hasPlanResult: boolean;
  stopsCount: number;
  sheetControls?: ReactNode;
  onResetPlan: () => void;
  onSelectTab: (tab: HomeSection) => void;
}

export default function HomeDrawerHeader({
  activeTab,
  hasPlanResult,
  stopsCount,
  sheetControls,
  onResetPlan,
  onSelectTab,
}: HomeDrawerHeaderProps) {
  const routeTabRef = useRef<HTMLButtonElement | null>(null);
  const exploreTabRef = useRef<HTMLButtonElement | null>(null);
  const showPrimaryTabs = activeTab === 'route' || activeTab === 'explore';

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
      {/* Panel Header */}
      <header className="flex items-center justify-between gap-2 px-4 pb-2 pt-2.5 lg:px-5 lg:pb-2.5 lg:pt-3.5">
        <h1 className="truncate text-[17px] font-bold tracking-tight text-foreground lg:text-[18px]">
          {SECTION_TITLES[activeTab]}
        </h1>
        <div className="flex shrink-0 items-center gap-1.5">
          {hasPlanResult && activeTab === 'route' && (
            <button
              type="button"
              onClick={onResetPlan}
              title="Reset rute"
              className="min-h-[44px] rounded-pill border border-border-interactive px-3 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-brand hover:text-foreground lg:min-h-[34px]"
            >
              Reset
            </button>
          )}
          {sheetControls}
        </div>
      </header>

      {/* Pill segmented tabs (owned exclusively by Rute / Halte primary flow) */}
      {showPrimaryTabs && (
        <div className="px-4 pb-2.5 lg:px-5 lg:pb-3">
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
              className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[36px] ${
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
              className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[36px] ${
                activeTab === 'explore'
                  ? 'bg-brand text-brand-ink shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Halte (<span className="font-mono tabular-nums">{stopsCount}</span>)
            </button>
          </div>
        </div>
      )}
    </>
  );
}
