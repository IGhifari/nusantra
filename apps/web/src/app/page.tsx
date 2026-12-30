'use client';

import type { FormEvent } from 'react';
import type { UrlState } from '../lib/routePlanHelpers';
import type { Stop, RoutePlan, SavedRoute, UnifiedNetwork } from '../types/transit';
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
import {
  extractDepartIsoDate,
  extractDepartTimeHHMM,
  getDefaultWibHHMM,
  isValidDepartIso,
  parseSingleStopUrlParams,
} from '../lib/routePlanHelpers';
import { parseRouteUrlParams, useRoutePlan } from '../hooks/useRoutePlan';
import { resolveSelectedOriginTimezone } from '../lib/departureTime';
import { createRouteStartupCoordinator } from '../lib/routeStartup';
import { useResolvedStopMetadata } from '../hooks/useResolvedStopMetadata';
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
  const activeTabRef = useRef<HomeSection>(activeTab);
  const deepLinkReadyHandlerRef = useRef<((resolved: UnifiedNetwork) => void) | null>(null);
  const [startupCoordinator] = useState(createRouteStartupCoordinator);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const handleUnifiedNetworkReady = useCallback((resolved: UnifiedNetwork) => {
    deepLinkReadyHandlerRef.current?.(resolved);
  }, []);

  const { network, availableModes, regionCodes, regions, ready: networkReady } = useUnifiedNetwork({
    onReady: handleUnifiedNetworkReady,
  });
  const hasRouteDeepLink = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(parseRouteUrlParams());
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
    defaults: routePlanDefaults,
    fromId,
    toId,
    setFromId,
    setToId,
    setSelectedModes,
    setSortBy,
    setDepartMode,
    setDepartTime,
    setDepartAtIso,
    setAvoidDisruptions,
    executePlan,
    resetPlan: resetRoutePlan,
    handleSwap: swapRouteEndpoints,
    selectedModes,
    planResult,
  } = routePlan;

  // Start valid shared-route deep-link planning as soon as network modes are ready,
  // without waiting serially for the full national stop dataset (START-01..07).
  useEffect(() => {
    deepLinkReadyHandlerRef.current = (resolvedNetwork: UnifiedNetwork) => {
      const resolvedModes = resolvedNetwork.available_modes || availableModes;
      const claimed = startupCoordinator.tryClaimDeepLink(parseRouteUrlParams(resolvedModes));
      if (!claimed) return;
      activeTabRef.current = 'route';
      setActiveTab('route');
      setFromId(claimed.from);
      setToId(claimed.to);
      setSelectedModes(claimed.modes);
      setSortBy(claimed.sortBy);
      setAvoidDisruptions(Boolean(claimed.avoidDisruptions));
      if (claimed.departAt) {
        const hhmm = extractDepartTimeHHMM(claimed.departAt);
        if (hhmm) {
          setDepartMode('custom');
          setDepartTime(hhmm);
          setDepartAtIso(isValidDepartIso(claimed.departAt) ? claimed.departAt : null);
        }
      }
      executePlan(claimed.from, claimed.to, {
        modes: claimed.modes,
        sortBy: claimed.sortBy,
        routeIdx: claimed.routeIdx,
        departAt: claimed.departAt,
        avoidDisruptions: Boolean(claimed.avoidDisruptions),
      });
    };
  }, [
    startupCoordinator,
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
  ]);

  const handleInitialDefaults = useCallback(
    (srcId: string, dstId: string) => {
      const claimedDefaults = startupCoordinator.tryClaimDefaults(
        srcId,
        dstId,
        parseSingleStopUrlParams()
      );
      if (!claimedDefaults) return;
      setSelectedModes([...availableModes]);
      setFromId(claimedDefaults.from);
      setToId(claimedDefaults.to);
    },
    [
      startupCoordinator,
      availableModes,
      setFromId,
      setToId,
      setSelectedModes,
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
    setQuery,
    setModeFilter,
    setOnlyReported,
    setStops,
    setStatus,
  } = stopsState;
  const { refreshViewport } = viewportStopsState;

  const handleWsReconnect = useCallback(() => {
    retryFetchStops({ coalesce: true });
    refreshViewport();
  }, [retryFetchStops, refreshViewport]);

  const {
    wsLive,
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
      activeTabRef.current = 'explore';
      setActiveTab('explore');
      setOnlyReported(false);
      setSelectedStop(null);
    }, [setOnlyReported]),
    onStopsLoaded: setStops,
    onStatusChange: setStatus,
  });
  const { clearNearbyError } = nearby;

  const liveSelectedStop = useMemo(() => {
    if (!selectedStop) return null;
    return (
      stopsState.stops.find((s) => Number(s.id) === Number(selectedStop.id)) ||
      stopsState.allStops.find((s) => Number(s.id) === Number(selectedStop.id)) ||
      viewportStopsState.stops.find((s) => Number(s.id) === Number(selectedStop.id)) ||
      selectedStop
    );
  }, [selectedStop, stopsState.stops, stopsState.allStops, viewportStopsState.stops]);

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

  const metadataKnownStops = useMemo(() => {
    if (viewportStopsState.stops.length === 0) return plannerAllStops;
    return [...plannerAllStops, ...viewportStopsState.stops];
  }, [plannerAllStops, viewportStopsState.stops]);

  const {
    originStop,
    recordStop: recordSelectedStop,
    findStopById,
  } = useResolvedStopMetadata({
    originId: routePlan.fromId,
    knownStops: metadataKnownStops,
    enabled: networkReady,
  });

  const handleOriginStopLocated = useCallback(
    (stop: Stop) => {
      startupCoordinator.markUserInteraction();
      recordSelectedStop(stop);
    },
    [startupCoordinator, recordSelectedStop]
  );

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
    onOriginStopResolved: handleOriginStopLocated,
  });

  useEffect(() => {
    if (!selectedStop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !reportSheetStop) setSelectedStop(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStop, reportSheetStop]);

  const handleResetPlan = useCallback(() => {
    startupCoordinator.markUserInteraction();
    resetRoutePlan();
  }, [startupCoordinator, resetRoutePlan]);

  const handleSwapEndpoints = useCallback(() => {
    startupCoordinator.markUserInteraction();
    swapRouteEndpoints();
  }, [startupCoordinator, swapRouteEndpoints]);

  const handleSelectSection = useCallback(
    (nextSection: HomeSection) => {
      const prevSection = activeTabRef.current;
      activeTabRef.current = nextSection;
      setActiveTab(nextSection);
      setSheetSnap((prevSnap) =>
        getSheetSnapForSectionChange(prevSnap, nextSection, prevSection)
      );
      if (nextSection !== 'explore') {
        setOnlyReported(false);
      }
    },
    [setOnlyReported]
  );

  const handleOpenSearch = useCallback(() => {
    activeTabRef.current = 'explore';
    setActiveTab('explore');
    setOnlyReported(false);
    setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
    setTimeout(() => searchInputRef.current?.focus(), 60);
  }, [setOnlyReported]);

  const handleOpenReportedStops = useCallback(() => {
    activeTabRef.current = 'explore';
    setActiveTab('explore');
    setOnlyReported(true);
    setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
  }, [setOnlyReported]);

  const handlePlanSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      startupCoordinator.markUserInteraction();
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
      executePlan(fromId, toId, { reveal: true });
    },
    [startupCoordinator, executePlan, fromId, toId]
  );

  const handleSelectPreset = useCallback(
    (preset: Preset) => {
      startupCoordinator.markUserInteraction();
      const src = String(preset.from!.id);
      const dst = String(preset.to!.id);
      if (preset.from) recordSelectedStop(preset.from);
      if (preset.to) recordSelectedStop(preset.to);
      activeTabRef.current = 'route';
      setActiveTab('route');
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
      setFromId(src);
      setToId(dst);
      executePlan(src, dst, { reveal: true });
    },
    [startupCoordinator, recordSelectedStop, setFromId, setToId, executePlan]
  );

  const handleSelectSavedRoute = useCallback(
    (saved: SavedRoute) => {
      startupCoordinator.markUserInteraction();
      const src = String(saved.fromId);
      const dst = String(saved.toId);
      const allowedSet = new Set<string>(availableModes);
      const filteredSavedModes = Array.isArray(saved.modes)
        ? saved.modes.filter((m) => allowedSet.has(m))
        : [];
      const nextModes =
        filteredSavedModes.length > 0 ? filteredSavedModes : [...availableModes];
      const nextSort = saved.sort ?? routePlanDefaults.current.sortBy;
      const avoidDisruptions = saved.avoidDisruptions ?? routePlanDefaults.current.avoidDisruptions;
      setAvoidDisruptions(avoidDisruptions);
      activeTabRef.current = 'route';
      setActiveTab('route');
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
      setFromId(src);
      setToId(dst);
      setSelectedModes(nextModes);
      setSortBy(nextSort);
      executePlan(src, dst, { modes: nextModes, sortBy: nextSort, avoidDisruptions, reveal: true });
    },
    [
      startupCoordinator,
      availableModes,
      routePlanDefaults,
      setAvoidDisruptions,
      setFromId,
      setToId,
      setSelectedModes,
      setSortBy,
      executePlan,
    ]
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
    setQuery('');
    setModeFilter('all');
    setOnlyReported(false);
    clearNearbyError();
    retryFetchStops();
  }, [setQuery, setModeFilter, setOnlyReported, clearNearbyError, retryFetchStops]);

  const handleSetStopAsOrigin = useCallback(
    (stop: Stop) => {
      startupCoordinator.markUserInteraction();
      recordSelectedStop(stop);
      clearOriginLocationFeedback();
      setFromId(String(stop.id));
      activeTabRef.current = 'route';
      setActiveTab('route');
      setSelectedStop(null);
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
    },
    [startupCoordinator, recordSelectedStop, clearOriginLocationFeedback, setFromId]
  );

  const handleSetStopAsDestination = useCallback(
    (stop: Stop) => {
      startupCoordinator.markUserInteraction();
      recordSelectedStop(stop);
      setToId(String(stop.id));
      activeTabRef.current = 'route';
      setActiveTab('route');
      setSelectedStop(null);
      setSheetSnap((prev) => (prev === 'peek' ? 'half' : prev));
    },
    [startupCoordinator, recordSelectedStop, setToId]
  );

  const destStop = findStopById(routePlan.toId);
  const originCode = originStop?.region_code;
  const originTzInfo = resolveSelectedOriginTimezone({
    fromId: routePlan.fromId,
    originStop,
    regions,
  });
  const originTimezone = originTzInfo.timeZone;
  const originTimezoneResolved = !routePlan.fromId.trim() || originTzInfo.resolved;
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
          onResetPlan={handleResetPlan}
          onSelectTab={handleSelectSection}
        />
      }
      panelBody={
        <>
          {(activeTab === 'route' || activeTab === 'explore') && (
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
                        startupCoordinator.markUserInteraction();
                        clearOriginLocationFeedback();
                        routePlan.setFromId(id);
                      }}
                      onSelectTo={(id) => {
                        startupCoordinator.markUserInteraction();
                        routePlan.setToId(id);
                      }}
                      onSelectFromStop={recordSelectedStop}
                      onSelectToStop={recordSelectedStop}
                      onUseLocationAsOrigin={handleUseLocationAsOrigin}
                      onSwap={handleSwapEndpoints}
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
                    onResetPlan={handleResetPlan}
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
            </>
          )}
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
