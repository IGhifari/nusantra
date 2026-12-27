'use client';

import type { FormEvent } from 'react';
import type { UrlState } from '../lib/routePlanHelpers';
import type { Stop, RoutePlan, SavedRoute } from '../types/transit';
import type { Preset } from '../types/components';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OfflineBanner from '../components/OfflineBanner';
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
import {
  AppShell,
  SavedPanel,
  SettingsPanel,
  SheetResizeControls,
  getSheetSnapForSectionChange,
  type HomeSection,
  type SheetSnap,
} from '../components/shell';
import { useGeolocation } from '../hooks/useGeolocation';
import { useNearbyStops } from '../hooks/useNearbyStops';
import { SUPPORTED_REGION_CODES, NETWORK_REGION_CODE, useUnifiedNetwork } from '../hooks/useUnifiedNetwork';
import { useStops } from '../hooks/useStops';
import { useViewportStops } from '../hooks/useViewportStops';
import type { MapViewport } from '../hooks/useViewportStops';
import { extractDepartTimeHHMM, isValidDepartIso } from '../lib/routePlanHelpers';
import { parseRouteUrlParams, useRoutePlan } from '../hooks/useRoutePlan';
import { extractDepartIsoDate, getDefaultWibHHMM } from '../lib/routePlanHelpers';
import { resolveOriginTimezone } from '../lib/departureTime';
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

function journeyIntent(data: RoutePlan, request: UrlState) {
  return {
    regionCode: NETWORK_REGION_CODE,
    fromId: data.origin.id,
    fromName: data.origin.name,
    fromMode: data.origin.mode,
    toId: data.destination.id,
    toName: data.destination.name,
    toMode: data.destination.mode,
    modes: request.modes ? [...request.modes] : null,
    sort: request.sortBy,
    avoidDisruptions: request.avoidDisruptions,
  };
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<HomeSection>('route');
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('half');
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const hasRestoredUrlRef = useRef(false);

  const { network, availableModes, regionCodes, regions, ready: networkReady } = useUnifiedNetwork();
  const hasRouteDeepLink = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('from') && params.get('to'));
  }, []);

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
    (data: RoutePlan, meta: UrlState) => {
      setSelectedStop(null);
      if (data?.origin && data?.destination && data.routes.length > 0) {
        const first = data.routes?.[0];
        recordHistory({
          ...journeyIntent(data, meta),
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
      const singleParams =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const singleFrom = singleParams?.get('from')?.trim();
      const singleTo = singleParams?.get('to')?.trim();
      setSelectedModes([...availableModes]);
      setFromId(singleFrom || srcId);
      setToId(singleTo || dstId);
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
    retryFetchStops,
    setOnlyReported,
    setStops,
    setStatus,
  } = stopsState;
  const { refreshViewport } = viewportStopsState;

  const handleWsReconnect = useCallback(() => {
    retryFetchStops();
    refreshViewport();
  }, [retryFetchStops, refreshViewport]);

  const {
    wsLive,
    lastLiveEvent,
    reportSheetStop,
    setReportSheetStop,
    homeToast,
    showToast,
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
    onReconnect: handleWsReconnect,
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
      if (e.key === 'Escape' && !e.defaultPrevented && !reportSheetStop) setSelectedStop(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStop, reportSheetStop]);

  const liveSelectedStop = useMemo(() => {
    if (!selectedStop) return null;
    return (
      stopsState.stops.find((s) => Number(s.id) === Number(selectedStop.id)) ||
      stopsState.allStops.find((s) => Number(s.id) === Number(selectedStop.id)) ||
      selectedStop
    );
  }, [selectedStop, stopsState.stops, stopsState.allStops]);

  const handleSelectSection = useCallback(
    (nextSection: HomeSection) => {
      setActiveTab((prevSection) => {
        setSheetSnap((prevSnap) =>
          getSheetSnapForSectionChange(prevSnap, nextSection, prevSection)
        );
        return nextSection;
      });
      if (nextSection !== 'explore') {
        setOnlyReported(false);
      }
    },
    [setOnlyReported]
  );

  const handleOpenSearch = useCallback(() => {
    setActiveTab('explore');
    setOnlyReported(false);
    setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
    setTimeout(() => searchInputRef.current?.focus(), 60);
  }, [setOnlyReported]);

  const handleOpenReportedStops = useCallback(() => {
    setActiveTab('explore');
    setOnlyReported(true);
    setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
  }, [setOnlyReported]);

  const handlePlanSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
      routePlan.executePlan(routePlan.fromId, routePlan.toId, { reveal: true });
    },
    [routePlan]
  );

  const handleSelectPreset = useCallback(
    (preset: Preset) => {
      const src = String(preset.from!.id);
      const dst = String(preset.to!.id);
      setActiveTab('route');
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
      routePlan.setFromId(src);
      routePlan.setToId(dst);
      routePlan.executePlan(src, dst, { reveal: true });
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
      const nextSort = saved.sort ?? routePlan.defaults.current.sortBy;
      const avoidDisruptions = saved.avoidDisruptions ?? routePlan.defaults.current.avoidDisruptions;
      routePlan.setAvoidDisruptions(avoidDisruptions);
      setActiveTab('route');
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
      routePlan.setFromId(src);
      routePlan.setToId(dst);
      routePlan.setSelectedModes(nextModes);
      routePlan.setSortBy(nextSort);
      routePlan.executePlan(src, dst, { modes: nextModes, sortBy: nextSort, avoidDisruptions, reveal: true });
    },
    [routePlan, availableModes]
  );

  const { completed, replanAvoidingDisruptions } = routePlan;
  const canReplanAlert = Boolean(routeAlert?.affectsActiveRoute && completed);

  const handleReplanFromAlert = useCallback(async () => {
    if (!routeAlert?.affectsActiveRoute || !completed) return;
    const affectedStopId = routeAlert.stopId;
    setActiveTab('route');
    const outcome = await replanAvoidingDisruptions(affectedStopId);
    if (outcome.status === 'replaced') {
      setRouteAlert(null);
      showToast({ tone: 'success', message: 'Rute alternatif ditampilkan.' }, 4000);
    } else if (outcome.status === 'still_affected') {
      setRouteAlert(null);
      showToast({ tone: 'neutral', message: 'Rute ini masih dapat terdampak laporan gangguan.' }, 5000);
    } else if (outcome.status === 'empty' || outcome.status === 'failed' || outcome.status === 'offline') {
      showToast({ tone: 'error', message: outcome.message }, 5000);
    }
  }, [routeAlert, completed, replanAvoidingDisruptions, setRouteAlert, showToast]);
  const isCurrentFavorite = Boolean(completed && planResult &&
    savedRoutes.isFavorite(planResult.origin.id, planResult.destination.id));

  const handleToggleCurrentFavorite = useCallback(() => {
    if (completed && planResult) toggleFavorite(journeyIntent(planResult, completed));
  }, [completed, planResult, toggleFavorite]);

  const handleResetFilters = useCallback(() => {
    stopsState.setQuery('');
    stopsState.setModeFilter('all');
    stopsState.setOnlyReported(false);
    nearby.clearNearbyError();
    stopsState.retryFetchStops();
  }, [stopsState, nearby]);

  const handleSetStopAsOrigin = useCallback(
    (stop: Stop) => {
      clearOriginLocationFeedback();
      routePlan.setFromId(String(stop.id));
      setActiveTab('route');
      setSelectedStop(null);
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
    },
    [clearOriginLocationFeedback, routePlan]
  );

  const handleSetStopAsDestination = useCallback(
    (stop: Stop) => {
      routePlan.setToId(String(stop.id));
      setActiveTab('route');
      setSelectedStop(null);
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
    },
    [routePlan]
  );

  const plannerAllStops = useMemo(() => {
    const base = stopsState.allStops || [];
    const extras = [planResult?.origin, planResult?.destination, liveSelectedStop].filter(
      (stop): stop is Stop => Boolean(stop)
    );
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
  }, [stopsState.allStops, planResult, liveSelectedStop]);

  const originStop = plannerAllStops.find((stop) => String(stop.id) === String(routePlan.fromId));
  const destStop = plannerAllStops.find((stop) => String(stop.id) === String(routePlan.toId));
  const originCode = originStop?.region_code;
  const originRegion = regions.find((region) => region.code === originCode);
  const originTzInfo = resolveOriginTimezone(originRegion?.timezone);
  const originTimezone = originTzInfo.timeZone;
  const originTimezoneResolved = !originStop || originTzInfo.resolved;
  useEffect(() => {
    if (routePlan.departMode === 'now') setDepartTime(getDefaultWibHHMM(originTimezone));
  }, [originTimezone, routePlan.departMode, setDepartTime]);

  const peekSummary = useMemo(() => {
    if (activeTab === 'explore') {
      return {
        title: 'Stasiun & Halte',
        subtitle: `${stopsState.allStops.length} titik transit`,
      };
    }
    if (activeTab === 'saved') {
      return {
        title: 'Tersimpan',
        subtitle: `${regionFavorites.length} favorit · ${regionHistory.length} riwayat`,
      };
    }
    if (activeTab === 'settings') {
      return {
        title: 'Setelan',
        subtitle: 'Tema, data & moderasi',
      };
    }
    if (routePlan.planResult) {
      return {
        title: `${routePlan.planResult.origin.name} → ${routePlan.planResult.destination.name}`,
        subtitle: routePlan.activeRoute
          ? `~${routePlan.activeRoute.total_est_minutes} mnt · Ketuk Buka panel`
          : 'Ketuk Buka panel untuk melihat hasil',
      };
    }
    if (originStop && destStop) {
      return {
        title: `${originStop.name} → ${destStop.name}`,
        subtitle: 'Ketuk Buka panel untuk cari rute',
      };
    }
    return {
      title: 'Perjalanan',
      subtitle: 'Rencanakan rute antarmoda',
    };
  }, [
    activeTab,
    stopsState.allStops.length,
    regionFavorites.length,
    regionHistory.length,
    routePlan.planResult,
    routePlan.activeRoute,
    originStop,
    destStop,
  ]);

  const liveStatusByStopId = useMemo(() => {
    const map = new Map<number, Stop['live_status']>();
    for (const s of stopsState.allStops) {
      map.set(Number(s.id), s.live_status ?? null);
    }
    return map;
  }, [stopsState.allStops]);

  const mapStops = useMemo(() => {
    const base =
      stopsState.query.trim().length > 0 || !viewportStopsState.hasLoaded
        ? stopsState.stops
        : viewportStopsState.stops.map((s) => {
            const id = Number(s.id);
            if (!liveStatusByStopId.has(id)) return s;
            const liveStatus = liveStatusByStopId.get(id) ?? null;
            return s.live_status === liveStatus ? s : { ...s, live_status: liveStatus };
          });
    if (!liveSelectedStop) return base;
    if (base.some((s) => Number(s.id) === Number(liveSelectedStop.id))) return base;
    return [...base, liveSelectedStop];
  }, [
    stopsState.query,
    stopsState.stops,
    viewportStopsState.hasLoaded,
    viewportStopsState.stops,
    liveStatusByStopId,
    liveSelectedStop,
  ]);

  const hasDesktopSummaryCard = Boolean((routePlan.activeRoute && routePlan.planResult) || liveSelectedStop);

  return (
    <AppShell
      activeSection={activeTab}
      sheetSnap={sheetSnap}
      wsLive={wsLive}
      reportedCount={stopsState.counts.reported}
      favoritesCount={regionFavorites.length}
      peekTitle={peekSummary.title}
      peekSubtitle={peekSummary.subtitle}
      disableEscapeCollapse={Boolean(reportSheetStop || selectedStop)}
      onSelectSection={handleSelectSection}
      onChangeSheetSnap={setSheetSnap}
      map={
        <TransitMap
          activeRegion={network}
          skipInitialFit={hasRouteDeepLink}
          stops={mapStops}
          selectedStop={selectedStop}
          activeRoute={routePlan.activeRoute}
          sheetSnap={sheetSnap}
          hasSummaryCard={hasDesktopSummaryCard}
          locatingNearby={nearby.nearbyLoading}
          userLocation={geo.userLocation}
          lastLiveEvent={lastLiveEvent}
          onSelectStop={setSelectedStop}
          onReportStop={handleOpenReportSheet}
          onNearby={nearby.findNearby}
          onOpenSearch={handleOpenSearch}
          onViewportChange={setMapViewport}
        />
      }
      banners={
        <>
          <OfflineBanner isStaleData={stopsState.isStaleCache} />
          <RouteAlertStrip
            alert={routeAlert}
            canReplan={canReplanAlert}
            replanning={routePlan.replanning}
            onReplan={handleReplanFromAlert}
            onDismiss={() => setRouteAlert(null)}
          />
        </>
      }
      panelHeader={
        <HomeDrawerHeader
          activeTab={activeTab}
          hasPlanResult={Boolean(routePlan.planResult)}
          stopsCount={stopsState.allStops.length}
          sheetControls={
            <SheetResizeControls
              sheetSnap={sheetSnap}
              onChangeSheetSnap={setSheetSnap}
            />
          }
          onResetPlan={routePlan.resetPlan}
          onSelectTab={handleSelectSection}
        />
      }
      panelBody={
        <>
          <div
            id={HOME_TABPANEL_IDS.route}
            role="tabpanel"
            aria-labelledby={HOME_TAB_IDS.route}
            hidden={activeTab !== 'route'}
          >
            {activeTab === 'route' && (
              <>
                {savedRoutes.temporary && <p role="status">Perubahan favorit atau riwayat hanya berlaku di halaman ini.</p>}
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
                      originTimezoneResolved={originTimezoneResolved}
                      availableModes={availableModes}
                      selectedModes={routePlan.selectedModes}
                      modeHint={routePlan.modeHint}
                      sortBy={routePlan.sortBy}
                      departMode={routePlan.departMode}
                      departTime={routePlan.departTime}
                      departDate={extractDepartIsoDate(routePlan.activeDepartAt) ?? undefined}
                      departAtIso={routePlan.departAtIso}
                      avoidDisruptions={routePlan.avoidDisruptions}
                      onToggleMode={routePlan.handleToggleMode}
                      onToggleModeGroup={routePlan.handleToggleModeGroup}
                      onChangeSort={routePlan.handleChangeSort}
                      onToggleAvoidDisruptions={routePlan.handleToggleAvoidDisruptions}
                      onChangeDepartMode={routePlan.handleChangeDepartMode}
                      onChangeDepartTime={routePlan.handleChangeDepartTime}
                      onChangeDepartDate={routePlan.handleChangeDepartDate}
                      onResetFilters={routePlan.handleResetFilters}
                    />
                  }
                  coverage={
                    <RegionCoverageInfo
                      regions={regions.filter((r) => r.status === 'active' && regionCodes.includes(r.code))}
                      ready={networkReady}
                      origin={originCode}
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
                    sortBy={completed?.sortBy ?? routePlan.sortBy}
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
                regions={regions}
                searchInputRef={searchInputRef}
                query={stopsState.query}
                modeFilter={stopsState.modeFilter}
                onlyReported={stopsState.onlyReported}
                reportedCount={stopsState.counts.reported}
                status={stopsState.status}
                stops={stopsState.stops}
                loading={stopsState.stopsLoading || nearby.nearbyLoading}
                nearbyLoading={nearby.nearbyLoading}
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
                onSetAsOrigin={handleSetStopAsOrigin}
                onSetAsDestination={handleSetStopAsDestination}
                onRetry={() => {
                  nearby.clearNearbyError();
                  stopsState.retryFetchStops();
                }}
                onResetFilters={handleResetFilters}
              />
            )}
          </div>
          {activeTab === 'saved' && (
            <SavedPanel
              availableModes={availableModes}
              favorites={regionFavorites}
              history={regionHistory}
              temporary={savedRoutes.temporary}
              onSelectSavedRoute={handleSelectSavedRoute}
              onRemoveFavorite={savedRoutes.removeFavorite}
              onRemoveHistoryItem={savedRoutes.removeHistoryItem}
              onClearHistory={savedRoutes.clearHistory}
              onGoToRoute={() => handleSelectSection('route')}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsPanel
              reportedCount={stopsState.counts.reported}
              favoritesCount={regionFavorites.length}
              historyCount={regionHistory.length}
              storageTemporary={savedRoutes.temporary}
              savedDefaults={routePlan.savedDefaults}
              onUpdateDefaultPreference={routePlan.updateDefaultPreference}
              onResetDefaultPreferences={routePlan.resetDefaultPreferences}
              onClearHistory={savedRoutes.clearHistory}
              onOpenReportedStops={handleOpenReportedStops}
            />
          )}
        </>
      }
      overlays={
        <>
          <SummaryCard
            activeRegion={network}
            regions={regions}
            activeRoute={routePlan.activeRoute}
            planResult={routePlan.planResult}
            activeRouteModes={routePlan.activeRouteModes}
            selectedStop={liveSelectedStop}
            defaultReportStop={
              liveSelectedStop ||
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
            onSetAsOrigin={handleSetStopAsOrigin}
            onSetAsDestination={handleSetStopAsDestination}
            onClearSelectedStop={() => setSelectedStop(null)}
            suspendMobileFocusTrap={Boolean(reportSheetStop)}
          />

          <ReportSheet
            isOpen={Boolean(reportSheetStop)}
            stop={reportSheetStop}
            onClose={() => setReportSheetStop(null)}
            onSubmitted={handleSheetReportSubmitted}
          />

          <ToastStack toast={homeToast} onDismiss={dismissToast} />
        </>
      }
    />
  );
}
