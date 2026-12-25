'use client';

import type { FormEvent } from 'react';
import type { Stop, RoutePlan, SavedRoute } from '../types/transit';
import type { Preset } from '../types/components';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OfflineBanner from '../components/OfflineBanner';
import NavRail from '../components/NavRail';
import RoutePlanner from '../components/RoutePlanner';
import PlannerEndpoints from '../components/planner/PlannerEndpoints';
import PlannerFilters from '../components/planner/PlannerFilters';
import PlannerQuickPicks from '../components/planner/PlannerQuickPicks';
import { RegionCoverageInfo } from '../components/RegionCoverageInfo';
import RouteResults from '../components/RouteResults';
import ExplorePanel from '../components/ExplorePanel';
import SummaryCard from '../components/SummaryCard';
import ReportSheet from '../components/ReportSheet';
import ToastStack from '../components/ToastStack';
import RouteAlertStrip from '../components/RouteAlertStrip';
import HomeDrawerHeader, { HOME_TAB_IDS, HOME_TABPANEL_IDS } from '../components/home/HomeDrawerHeader';
import { useGeolocation } from '../hooks/useGeolocation';
import { useNearbyStops } from '../hooks/useNearbyStops';
import { SUPPORTED_REGION_CODES, NETWORK_REGION_CODE, useUnifiedNetwork } from '../hooks/useUnifiedNetwork';
import { useStops } from '../hooks/useStops';
import { useViewportStops } from '../hooks/useViewportStops';
import type { MapViewport } from '../hooks/useViewportStops';
import { extractDepartTimeHHMM, isValidDepartIso } from '../lib/routePlanHelpers';
import { parseRouteUrlParams, useRoutePlan } from '../hooks/useRoutePlan';
import { getDefaultWibHHMM } from '../lib/routePlanHelpers';
import { useSavedRoutes } from '../hooks/useSavedRoutes';
import { useHomeLiveActions } from '../hooks/useHomeLiveActions';
import { useOriginLocator } from '../hooks/useOriginLocator';

const TransitMap = dynamic(() => import('../components/TransitMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-background text-sm text-muted-foreground">
      Memuat peta jaringan transit...
    </div>
  ),
});

export default function HomePage() {
  const [activeTab, setActiveTab] = useState('route');
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const hasRestoredUrlRef = useRef(false);

  const { network, availableModes, regionCodes, regions, ready: networkReady } = useUnifiedNetwork();
  const hasRouteDeepLink = useMemo(
    () => Boolean(parseRouteUrlParams(availableModes)),
    [availableModes]
  );

  const savedRoutes = useSavedRoutes();
  const { recordHistory, toggleFavorite } = savedRoutes;

  const allowedRegionCodes = useMemo(
    () => new Set([...SUPPORTED_REGION_CODES, ...regionCodes, NETWORK_REGION_CODE]),
    [regionCodes]
  );

  const regionFavorites = useMemo(
    () => savedRoutes.favorites.filter((f) => allowedRegionCodes.has(f.regionCode || 'jabodetabek')),
    [savedRoutes.favorites, allowedRegionCodes]
  );

  const regionHistory = useMemo(
    () => savedRoutes.history.filter((h) => allowedRegionCodes.has(h.regionCode || 'jabodetabek')),
    [savedRoutes.history, allowedRegionCodes]
  );

  const handlePlanSuccess = useCallback(
    (data: RoutePlan, meta: { modes?: string[]; sortBy?: string }) => {
      setSelectedStop(null);
      if (data?.origin && data?.destination) {
        const first = data.routes?.[0];
        recordHistory({
          regionCode: NETWORK_REGION_CODE,
          fromId: data.origin.id,
          fromName: data.origin.name,
          fromMode: data.origin.mode,
          toId: data.destination.id,
          toName: data.destination.name,
          toMode: data.destination.mode,
          modes: meta?.modes,
          sort: meta?.sortBy,
          estMinutes: first?.total_est_minutes ?? null,
          estFareIdr: first?.total_est_fare_idr ?? null,
        });
      }
    },
    [recordHistory]
  );

  const routePlan = useRoutePlan({ availableModes, onPlanSuccess: handlePlanSuccess });
  const {
    setFromId,
    setToId,
    setSelectedModes,
    setSortBy,
    setDepartMode,
    setDepartTime,
    setDepartAtIso,
    setAvoidDisruptions,
    executePlan,
    selectedModes,
    sortBy,
    planResult,
  } = routePlan;

  const handleInitialDefaults = useCallback(
    (srcId: string, dstId: string) => {
      const urlParams = parseRouteUrlParams(availableModes);
      if (urlParams && !hasRestoredUrlRef.current) {
        hasRestoredUrlRef.current = true;
        setActiveTab('route');
        setFromId(urlParams.from);
        setToId(urlParams.to);
        setSelectedModes(urlParams.modes);
        setSortBy(urlParams.sortBy);
        setAvoidDisruptions(Boolean(urlParams.avoidDisruptions));
        if (urlParams.departAt) {
          const hhmm = extractDepartTimeHHMM(urlParams.departAt);
          if (hhmm) {
            setDepartMode('custom');
            setDepartTime(hhmm);
            setDepartAtIso(isValidDepartIso(urlParams.departAt) ? urlParams.departAt : null);
          }
        }
        executePlan(urlParams.from, urlParams.to, {
          modes: urlParams.modes,
          sortBy: urlParams.sortBy,
          routeIdx: urlParams.routeIdx,
          departAt: urlParams.departAt,
          avoidDisruptions: Boolean(urlParams.avoidDisruptions),
        });
        return;
      }
      setSelectedModes([...availableModes]);
      setFromId(srcId);
      setToId(dstId);
    },
    [
      availableModes,
      setFromId,
      setToId,
      setSelectedModes,
      setSortBy,
      setDepartMode,
      setDepartTime,
      setDepartAtIso,
      setAvoidDisruptions,
      executePlan,
    ]
  );

  const [mapViewport, setMapViewport] = useState<MapViewport | null>(null);
  const stopsState = useStops({
    enabled: networkReady,
    onInitialDefaults: handleInitialDefaults,
  });
  const viewportStopsState = useViewportStops({
    modeFilter: stopsState.modeFilter,
    onlyReported: stopsState.onlyReported,
    enabled:
      networkReady &&
      stopsState.query.trim().length === 0 &&
      !stopsState.isStaleCache &&
      (stopsState.allStops.length > 1500 || stopsState.truncated),
    viewport: mapViewport,
    fallbackStops: stopsState.allStops,
  });
  const {
    applyLiveReport,
    removeLiveReport,
    setOnlyReported,
    setStops,
    setStatus,
  } = stopsState;

  const {
    wsLive,
    lastLiveEvent,
    reportSheetStop,
    setReportSheetStop,
    homeToast,
    dismissToast,
    routeAlert,
    setRouteAlert,
    handleOpenReportSheet,
    handleSheetReportSubmitted,
  } = useHomeLiveActions({
    activeRoute: routePlan.activeRoute,
    favorites: savedRoutes.favorites,
    plannerStops: stopsState.plannerStops,
    allStops: stopsState.allStops,
    applyLiveReport,
    removeLiveReport,
  });

  const geo = useGeolocation();
  const { requestLocation } = geo;
  const nearby = useNearbyStops({
    requestLocation,
    onBeforeLocate: useCallback(() => {
      setActiveTab('explore');
      setOnlyReported(false);
      setSelectedStop(null);
    }, [setOnlyReported]),
    onStopsLoaded: setStops,
    onStatusChange: setStatus,
  });

  const {
    locatingOrigin,
    originLocationHint,
    originLocationError,
    clearOriginLocationFeedback,
    handleUseLocationAsOrigin,
  } = useOriginLocator({
    requestLocation,
    selectedModes,
    setFromId,
  });

  useEffect(() => {
    if (!selectedStop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !reportSheetStop) setSelectedStop(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStop, reportSheetStop]);

  const handleOpenSearch = useCallback(() => {
    setActiveTab('explore');
    setOnlyReported(false);
    setTimeout(() => searchInputRef.current?.focus(), 60);
  }, [setOnlyReported]);

  const revealResults = useRef(false);
  useEffect(() => {
    if (!revealResults.current) return;
    if (routePlan.planning) {
      const controller = new AbortController();
      const cancel = () => { revealResults.current = false; };
      for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
        window.addEventListener(event, cancel, { signal: controller.signal, passive: true });
      }
      return () => controller.abort();
    }
    revealResults.current = false;
    if (!planResult?.routes.length || window.matchMedia('(min-width: 1024px)').matches) return;
    const heading = document.getElementById('route-results-heading');
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [planResult, routePlan.planning, routePlan.planError]);

  const handlePlanSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      revealResults.current = window.matchMedia('(max-width: 1023px)').matches;
      routePlan.executePlan(routePlan.fromId, routePlan.toId);
    },
    [routePlan]
  );

  const handleSelectPreset = useCallback(
    (preset: Preset) => {
      const src = String(preset.from!.id);
      const dst = String(preset.to!.id);
      setActiveTab('route');
      routePlan.setFromId(src);
      routePlan.setToId(dst);
      routePlan.executePlan(src, dst);
    },
    [routePlan]
  );

  const handleSelectSavedRoute = useCallback(
    (saved: SavedRoute) => {
      const src = String(saved.fromId);
      const dst = String(saved.toId);
      const allowedSet = new Set<string>(availableModes);
      const filteredSavedModes = Array.isArray(saved.modes)
        ? saved.modes.filter((m) => allowedSet.has(m))
        : [];
      const nextModes =
        filteredSavedModes.length > 0 ? filteredSavedModes : [...availableModes];
      const nextSort = saved.sort || 'fastest';
      setActiveTab('route');
      routePlan.setFromId(src);
      routePlan.setToId(dst);
      routePlan.setSelectedModes(nextModes);
      routePlan.setSortBy(nextSort);
      routePlan.executePlan(src, dst, { modes: nextModes, sortBy: nextSort });
    },
    [routePlan, availableModes]
  );

  const isCurrentFavorite = savedRoutes.isFavorite(
    routePlan.planResult?.origin?.id || routePlan.fromId,
    routePlan.planResult?.destination?.id || routePlan.toId
  );

  const handleToggleCurrentFavorite = useCallback(() => {
    if (!planResult?.origin || !planResult?.destination) return;
    toggleFavorite({
      regionCode: NETWORK_REGION_CODE,
      fromId: planResult.origin.id,
      fromName: planResult.origin.name,
      fromMode: planResult.origin.mode,
      toId: planResult.destination.id,
      toName: planResult.destination.name,
      toMode: planResult.destination.mode,
      modes: selectedModes,
      sort: sortBy,
    });
  }, [planResult, selectedModes, sortBy, toggleFavorite]);

  const handleResetFilters = useCallback(() => {
    stopsState.setQuery('');
    stopsState.setModeFilter('all');
    stopsState.setOnlyReported(false);
    nearby.clearNearbyError();
    stopsState.retryFetchStops();
  }, [stopsState, nearby]);

  const plannerAllStops = useMemo(() => {
    const base = stopsState.allStops || [];
    const extras = [planResult?.origin, planResult?.destination].filter((stop): stop is Stop => Boolean(stop));
    if (extras.length === 0) return base;
    const seen = new Set(base.map((s) => Number(s.id)));
    const merged = [...base];
    for (const stop of extras) {
      const id = Number(stop.id);
      if (Number.isFinite(id) && !seen.has(id)) {
        seen.add(id);
        merged.push(stop);
      }
    }
    return merged;
  }, [stopsState.allStops, planResult]);

  const originCode = plannerAllStops.find((stop) => String(stop.id) === String(routePlan.fromId))?.region_code;
  const originTimezone = regions.find((region) => region.code === originCode)?.timezone || 'Asia/Jakarta';
  useEffect(() => {
    if (routePlan.departMode === 'now') setDepartTime(getDefaultWibHHMM(originTimezone));
  }, [originTimezone, routePlan.departMode, setDepartTime]);

  const mapStops = useMemo(() => {
    const base =
      stopsState.query.trim().length > 0 || !viewportStopsState.hasLoaded
        ? stopsState.stops
        : viewportStopsState.stops;
    if (!selectedStop) return base;
    if (base.some((s) => Number(s.id) === Number(selectedStop.id))) return base;
    return [...base, selectedStop];
  }, [stopsState.query, stopsState.stops, viewportStopsState.hasLoaded, viewportStopsState.stops, selectedStop]);

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-background lg:h-screen lg:overflow-hidden">
      {/* Full-bleed monochrome interactive map canvas */}
      <div className="relative h-[max(18rem,32vh)] w-full shrink-0 lg:fixed lg:inset-0 lg:h-full">
        <TransitMap
          activeRegion={network}
          skipInitialFit={hasRouteDeepLink}
          stops={mapStops}
          selectedStop={selectedStop}
          activeRoute={routePlan.activeRoute}
          userLocation={geo.userLocation}
          lastLiveEvent={lastLiveEvent}
          onSelectStop={setSelectedStop}
          onReportStop={handleOpenReportSheet}
          onNearby={nearby.findNearby}
          onOpenSearch={handleOpenSearch}
          onViewportChange={setMapViewport}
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

      {/* Floating main drawer card (left on desktop, bottom sheet on mobile) */}
      <main
        id="main-content"
        tabIndex={-1}
        className="pointer-events-auto relative z-[450] flex w-full flex-1 flex-col overflow-hidden rounded-t-[20px] border-t border-border bg-card shadow-float focus:outline-none lg:fixed lg:bottom-4 lg:left-[88px] lg:top-4 lg:w-[364px] lg:rounded-card lg:border"
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-pill bg-border lg:hidden"
        />
        <OfflineBanner isStaleData={stopsState.isStaleCache} />
        <RouteAlertStrip alert={routeAlert} onDismiss={() => setRouteAlert(null)} />

        <HomeDrawerHeader
          activeTab={activeTab}
          wsLive={wsLive}
          hasPlanResult={Boolean(routePlan.planResult)}
          stopsCount={stopsState.allStops.length}
          onResetPlan={routePlan.resetPlan}
          onSelectTab={setActiveTab}
        />

        {/* Scrollable Drawer Body */}
        <div className="tc-scroll flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div
            id={HOME_TABPANEL_IDS.route}
            role="tabpanel"
            aria-labelledby={HOME_TAB_IDS.route}
            hidden={activeTab !== 'route'}
          >
            {activeTab === 'route' && (
              <>
                <RegionCoverageInfo
                  regions={regions.filter(r => r.status === 'active' && regionCodes.includes(r.code))}
                  ready={networkReady}
                  origin={originCode}
                />
                <RoutePlanner
              planning={routePlan.planning}
              planError={routePlan.planError}
              onSubmit={handlePlanSubmit}
              onRetry={() => routePlan.executePlan(routePlan.fromId, routePlan.toId)}
              endpoints={
                <PlannerEndpoints
                  regions={regions}
                  activeRegionCode={NETWORK_REGION_CODE}
                  regionCodes={regionCodes}
                  showRegionLabels
                  allStops={plannerAllStops}
                  fromId={routePlan.fromId}
                  toId={routePlan.toId}
                  isFilteredByMode={routePlan.isFilteredByMode}
                  locatingOrigin={locatingOrigin}
                  originLocationHint={originLocationHint}
                  originLocationError={originLocationError}
                  onSelectFrom={(id) => {
                    clearOriginLocationFeedback();
                    routePlan.setFromId(id);
                  }}
                  onSelectTo={routePlan.setToId}
                  onUseLocationAsOrigin={handleUseLocationAsOrigin}
                  onSwap={routePlan.handleSwap}
                  onResetModes={routePlan.handleResetModes}
                />
              }
              filters={
                <PlannerFilters
                  originTimezone={originTimezone}
                  availableModes={availableModes}
                  selectedModes={routePlan.selectedModes}
                  modeHint={routePlan.modeHint}
                  sortBy={routePlan.sortBy}
                  departMode={routePlan.departMode}
                  departTime={routePlan.departTime}
                  departDate={routePlan.activeDepartAt?.split('T')[1] ? routePlan.activeDepartAt.slice(0, 10) : undefined}
                  avoidDisruptions={routePlan.avoidDisruptions}
                  onToggleMode={routePlan.handleToggleMode}
                  onChangeSort={routePlan.handleChangeSort}
                  onToggleAvoidDisruptions={routePlan.handleToggleAvoidDisruptions}
                  onChangeDepartMode={routePlan.handleChangeDepartMode}
                  onChangeDepartTime={routePlan.handleChangeDepartTime}
                />
              }
              quickPicks={
                !routePlan.planResult && !routePlan.planning ? (
                  <PlannerQuickPicks
                    availableModes={availableModes}
                    presets={stopsState.presets}
                    favorites={regionFavorites}
                    history={regionHistory}
                    onSelectPreset={handleSelectPreset}
                    onSelectSavedRoute={handleSelectSavedRoute}
                    onRemoveFavorite={savedRoutes.removeFavorite}
                    onRemoveHistoryItem={savedRoutes.removeHistoryItem}
                    onClearHistory={savedRoutes.clearHistory}
                  />
                ) : null
              }
            >
              <RouteResults
                planning={routePlan.planning}
                planResult={routePlan.planResult}
                selectedRouteIdx={routePlan.selectedRouteIdx}
                sortBy={routePlan.sortBy}
                isFilteredByMode={routePlan.isFilteredByMode}
                isCurrentFavorite={isCurrentFavorite}
                shareFeedback={routePlan.shareFeedback}
                onSelectRoute={routePlan.setSelectedRouteIdx}
                onResetPlan={routePlan.resetPlan}
                onResetModes={routePlan.handleResetModes}
                onApplySuggestedTime={routePlan.handleApplySuggestedTime}
                onToggleFavorite={handleToggleCurrentFavorite}
                onShareRoute={routePlan.shareCurrentRoute}
                onReportStop={handleOpenReportSheet}
              />
                </RoutePlanner>
              </>
            )}
          </div>
          <div
            id={HOME_TABPANEL_IDS.explore}
            role="tabpanel"
            aria-labelledby={HOME_TAB_IDS.explore}
            hidden={activeTab !== 'explore'}
          >
            {activeTab === 'explore' && (
              <ExplorePanel
              availableModes={availableModes}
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
        </div>
      </main>

      {/* Floating bottom-right status pill / active summary card (desktop) + selected-stop sheet (mobile) */}
      <SummaryCard
        activeRegion={network}
        activeRoute={routePlan.activeRoute}
        planResult={routePlan.planResult}
        activeRouteModes={routePlan.activeRouteModes}
        selectedStop={selectedStop}
        defaultReportStop={
          selectedStop ||
          routePlan.planResult?.origin ||
          stopsState.presets[0]?.from ||
          stopsState.allStops[0] ||
          null
        }
        counts={stopsState.counts}
        wsLive={wsLive}
        isCurrentFavorite={isCurrentFavorite}
        shareFeedback={routePlan.shareFeedback}
        onToggleFavorite={handleToggleCurrentFavorite}
        onShareRoute={routePlan.shareCurrentRoute}
        onReportStop={handleOpenReportSheet}
        onClearSelectedStop={() => setSelectedStop(null)}
      />

      {/* Quick 3-tap Report Bottom Sheet opened from map popups, route legs, or summary card */}
      <ReportSheet
        isOpen={Boolean(reportSheetStop)}
        stop={reportSheetStop}
        onClose={() => setReportSheetStop(null)}
        onSubmitted={handleSheetReportSubmitted}
      />

      <ToastStack toast={homeToast} onDismiss={dismissToast} />
    </div>
  );
}
