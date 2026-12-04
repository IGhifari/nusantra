'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import OfflineBanner from '../components/OfflineBanner';
import NavRail from '../components/NavRail';
import RoutePlanner from '../components/RoutePlanner';
import RouteResults from '../components/RouteResults';
import ExplorePanel from '../components/ExplorePanel';
import SummaryCard from '../components/SummaryCard';
import ThemeToggle from '../components/ThemeToggle';
import { useGeolocation } from '../hooks/useGeolocation';
import { useNearbyStops } from '../hooks/useNearbyStops';
import { useLiveReports } from '../hooks/useLiveReports';
import { useStops } from '../hooks/useStops';
import { useRoutePlan } from '../hooks/useRoutePlan';

const TransitMap = dynamic(() => import('../components/TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-background text-sm text-muted-foreground">
      Memuat peta Jabodetabek...
    </div>
  ),
});

export default function HomePage() {
  const [activeTab, setActiveTab] = useState('route');
  const [selectedStop, setSelectedStop] = useState(null);
  const searchInputRef = useRef(null);

  const routePlan = useRoutePlan({
    onPlanSuccess: useCallback(() => setSelectedStop(null), []),
  });

  const handleInitialDefaults = useCallback(
    (srcId, dstId) => {
      routePlan.setFromId(srcId);
      routePlan.setToId(dstId);
    },
    [routePlan.setFromId, routePlan.setToId]
  );

  const stopsState = useStops({ onInitialDefaults: handleInitialDefaults });
  const { wsLive, lastLiveEvent } = useLiveReports({
    onNewReport: stopsState.applyLiveReport,
    onReportRemoved: stopsState.removeLiveReport,
  });

  const geo = useGeolocation();
  const nearby = useNearbyStops({
    requestLocation: geo.requestLocation,
    onBeforeLocate: useCallback(() => {
      setActiveTab('explore');
      stopsState.setOnlyReported(false);
      setSelectedStop(null);
    }, [stopsState.setOnlyReported]),
    onStopsLoaded: stopsState.setStops,
    onStatusChange: stopsState.setStatus,
  });

  // Escape closes active stop selection on desktop too
  useEffect(() => {
    if (!selectedStop) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedStop(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStop]);

  const handleOpenSearch = useCallback(() => {
    setActiveTab('explore');
    stopsState.setOnlyReported(false);
    setTimeout(() => searchInputRef.current?.focus(), 60);
  }, [stopsState.setOnlyReported]);

  const handlePlanSubmit = useCallback(
    (e) => {
      e.preventDefault();
      routePlan.executePlan(routePlan.fromId, routePlan.toId);
    },
    [routePlan]
  );

  const handleSelectPreset = useCallback(
    (preset) => {
      const src = String(preset.from.id);
      const dst = String(preset.to.id);
      setActiveTab('route');
      routePlan.setFromId(src);
      routePlan.setToId(dst);
      routePlan.executePlan(src, dst);
    },
    [routePlan]
  );

  const handleResetFilters = useCallback(() => {
    stopsState.setQuery('');
    stopsState.setModeFilter('all');
    stopsState.setOnlyReported(false);
    nearby.clearNearbyError();
    stopsState.retryFetchStops();
  }, [stopsState, nearby]);

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-background lg:h-screen lg:overflow-hidden">
      {/* Full-bleed monochrome interactive map canvas */}
      <div className="relative h-[46vh] w-full shrink-0 lg:fixed lg:inset-0 lg:h-full">
        <TransitMap
          stops={stopsState.stops}
          selectedStop={selectedStop}
          activeRoute={routePlan.activeRoute}
          userLocation={geo.userLocation}
          lastLiveEvent={lastLiveEvent}
          onSelectStop={setSelectedStop}
          onNearby={nearby.findNearby}
          onOpenSearch={handleOpenSearch}
        />
      </div>

      {/* Floating slim left icon rail (desktop) */}
      <NavRail
        activeTab={activeTab}
        onlyReported={stopsState.onlyReported}
        reportedCount={stopsState.counts.reported}
        onSelectRouteTab={() => {
          setActiveTab('route');
          stopsState.setOnlyReported(false);
        }}
        onSelectExploreTab={() => {
          setActiveTab('explore');
          stopsState.setOnlyReported(false);
        }}
        onSelectReportedTab={() => {
          setActiveTab('explore');
          stopsState.setOnlyReported(true);
        }}
        onNearby={nearby.findNearby}
      />

      {/* Floating main drawer card (left on desktop, bottom panel on mobile) */}
      <main className="pointer-events-auto relative z-[450] flex w-full flex-1 flex-col overflow-hidden bg-card lg:fixed lg:bottom-4 lg:left-[88px] lg:top-4 lg:w-[364px] lg:rounded-card lg:border lg:border-border lg:shadow-float">
        <OfflineBanner isStaleData={stopsState.isStaleCache} />

        {/* Drawer Header */}
        <header className="flex items-center justify-between px-5 pb-3 pt-4">
          <div className="flex items-center gap-2">
            <h1 className="text-[18px] font-bold tracking-tight text-foreground">
              {activeTab === 'route' ? 'Perjalanan' : 'Stasiun & Halte'}
            </h1>
            {wsLive && (
              <span
                role="status"
                aria-atomic="true"
                className="inline-flex items-center gap-1 rounded-pill bg-accent-lime px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-on-accent-lime"
                title="Pembaruan laporan live aktif"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-on-accent-lime" />
                LIVE
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {routePlan.planResult && activeTab === 'route' && (
              <button
                type="button"
                onClick={routePlan.resetPlan}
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
          <div role="tablist" aria-label="Mode tampilan" className="grid grid-cols-2 rounded-pill bg-subtle p-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'route'}
              onClick={() => setActiveTab('route')}
              className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
                activeTab === 'route'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Rute
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'explore'}
              onClick={() => setActiveTab('explore')}
              className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
                activeTab === 'explore'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Halte ({stopsState.allStops.length})
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="tc-scroll flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {activeTab === 'route' ? (
            <RoutePlanner
              allStops={stopsState.allStops}
              fromId={routePlan.fromId}
              toId={routePlan.toId}
              planning={routePlan.planning}
              planError={routePlan.planError}
              showPresets={!routePlan.planResult && !routePlan.planning}
              presets={stopsState.presets}
              onSelectFrom={routePlan.setFromId}
              onSelectTo={routePlan.setToId}
              onSwap={routePlan.handleSwap}
              onSubmit={handlePlanSubmit}
              onRetry={() => routePlan.executePlan(routePlan.fromId, routePlan.toId)}
              onSelectPreset={handleSelectPreset}
            >
              <RouteResults
                planning={routePlan.planning}
                planResult={routePlan.planResult}
                selectedRouteIdx={routePlan.selectedRouteIdx}
                onSelectRoute={routePlan.setSelectedRouteIdx}
                onResetPlan={routePlan.resetPlan}
              />
            </RoutePlanner>
          ) : (
            <ExplorePanel
              searchInputRef={searchInputRef}
              query={stopsState.query}
              modeFilter={stopsState.modeFilter}
              onlyReported={stopsState.onlyReported}
              reportedCount={stopsState.counts.reported}
              status={stopsState.status}
              stops={stopsState.stops}
              loading={stopsState.stopsLoading || nearby.nearbyLoading}
              error={nearby.nearbyError || stopsState.stopsError}
              selectedStop={selectedStop}
              onQueryChange={(val) => {
                setSelectedStop(null);
                nearby.clearNearbyError();
                stopsState.setQuery(val);
              }}
              onModeFilterChange={(val) => {
                nearby.clearNearbyError();
                stopsState.setModeFilter(val);
              }}
              onToggleOnlyReported={() => {
                nearby.clearNearbyError();
                stopsState.setOnlyReported((v) => !v);
              }}
              onNearby={nearby.findNearby}
              onSelectStop={setSelectedStop}
              onRetry={() => {
                nearby.clearNearbyError();
                stopsState.retryFetchStops();
              }}
              onResetFilters={handleResetFilters}
            />
          )}
        </div>
      </main>

      {/* Floating bottom-right summary card (desktop) + selected-stop sheet (mobile) */}
      <SummaryCard
        activeRoute={routePlan.activeRoute}
        planResult={routePlan.planResult}
        activeRouteModes={routePlan.activeRouteModes}
        selectedStop={selectedStop}
        counts={stopsState.counts}
        wsLive={wsLive}
        firstPreset={stopsState.presets[0]}
        onTryFirstPreset={handleSelectPreset}
        onClearSelectedStop={() => setSelectedStop(null)}
      />
    </div>
  );
}
