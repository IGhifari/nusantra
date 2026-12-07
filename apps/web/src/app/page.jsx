'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OfflineBanner from '../components/OfflineBanner';
import NavRail from '../components/NavRail';
import RegionSwitcher from '../components/RegionSwitcher';
import RoutePlanner from '../components/RoutePlanner';
import RouteResults from '../components/RouteResults';
import ExplorePanel from '../components/ExplorePanel';
import SummaryCard from '../components/SummaryCard';
import ThemeToggle from '../components/ThemeToggle';
import ReportSheet from '../components/ReportSheet';
import ToastStack from '../components/ToastStack';
import RouteAlertStrip from '../components/RouteAlertStrip';
import { useGeolocation } from '../hooks/useGeolocation';
import { useNearbyStops } from '../hooks/useNearbyStops';
import { useLiveReports } from '../hooks/useLiveReports';
import { useRegion } from '../hooks/useRegion';
import { useStops } from '../hooks/useStops';
import { parseRouteUrlParams, useRoutePlan } from '../hooks/useRoutePlan';
import { useSavedRoutes } from '../hooks/useSavedRoutes';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { isOwnReportId, removeOwnReport } from '../lib/communityStorage';
import { API_URL } from '../lib/transitMeta';

const CANCEL_WINDOW_MS = 30_000;
const ALERT_THROTTLE_MS = 5_000;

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
  const [selectedStop, setSelectedStop] = useState(null);
  const [reportSheetStop, setReportSheetStop] = useState(null);
  const [homeToast, setHomeToast] = useState(null);
  const [routeAlert, setRouteAlert] = useState(null);
  const [locatingOrigin, setLocatingOrigin] = useState(false);
  const [originLocationHint, setOriginLocationHint] = useState('');
  const [originLocationError, setOriginLocationError] = useState('');
  const searchInputRef = useRef(null);
  const hasRestoredUrlRef = useRef(false);
  const toastTimerRef = useRef(null);
  const lastAlertAtRef = useRef(0);

  const regionState = useRegion();
  const { regions, activeRegion, regionCode, regionReady, selectRegion } = regionState;
  const availableModes = activeRegion.available_modes;

  const activeMemberRegions = useMemo(
    () =>
      Array.isArray(activeRegion.memberRegions) && activeRegion.memberRegions.length > 0
        ? activeRegion.memberRegions
        : [regionCode],
    [activeRegion.memberRegions, regionCode]
  );

  const plannerRegionCodes = useMemo(
    () =>
      Array.isArray(activeRegion.plannerRegionCodes) && activeRegion.plannerRegionCodes.length > 0
        ? activeRegion.plannerRegionCodes
        : activeMemberRegions,
    [activeRegion.plannerRegionCodes, activeMemberRegions]
  );

  const savedRoutes = useSavedRoutes();
  const { recordHistory, toggleFavorite } = savedRoutes;

  const regionFavorites = useMemo(() => {
    const allowed = new Set(activeMemberRegions);
    return savedRoutes.favorites.filter((f) => allowed.has(f.regionCode || 'jabodetabek'));
  }, [savedRoutes.favorites, activeMemberRegions]);

  const regionHistory = useMemo(() => {
    const allowed = new Set(activeMemberRegions);
    return savedRoutes.history.filter((h) => allowed.has(h.regionCode || 'jabodetabek'));
  }, [savedRoutes.history, activeMemberRegions]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setHomeToast(null);
  }, []);

  const showToast = useCallback((nextToast, autoHideMs = 5000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setHomeToast({ id: Date.now(), ...nextToast });
    if (autoHideMs > 0) {
      toastTimerRef.current = setTimeout(() => setHomeToast(null), autoHideMs);
    }
  }, []);

  const handlePlanSuccess = useCallback(
    (data, meta) => {
      setSelectedStop(null);
      if (data?.origin && data?.destination) {
        const first = data.routes?.[0];
        recordHistory({
          regionCode,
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
    [recordHistory, regionCode]
  );

  const routePlan = useRoutePlan({ availableModes, onPlanSuccess: handlePlanSuccess });
  const {
    setFromId,
    setToId,
    setSelectedModes,
    setSortBy,
    setDepartMode,
    setDepartTime,
    setAvoidDisruptions,
    executePlan,
    resetForRegion,
    selectedModes,
    sortBy,
    planResult,
  } = routePlan;

  const handleInitialDefaults = useCallback(
    (srcId, dstId) => {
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
          setDepartMode('custom');
          setDepartTime(urlParams.departAt);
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
      setAvoidDisruptions,
      executePlan,
    ]
  );

  const stopsState = useStops({
    regionCode,
    memberRegions: activeMemberRegions,
    enabled: regionReady,
    onInitialDefaults: handleInitialDefaults,
  });
  const {
    applyLiveReport,
    removeLiveReport,
    setOnlyReported,
    setStops,
    setStatus,
    setQuery,
    setModeFilter,
  } = stopsState;

  // Keep selected route modes synced when initial region resolves (e.g. direct visit to /?region=bandung_raya)
  const syncedRegionModesRef = useRef(null);
  useEffect(() => {
    if (!regionReady) return;
    if (syncedRegionModesRef.current === regionCode) return;
    syncedRegionModesRef.current = regionCode;
    if (!hasRestoredUrlRef.current) {
      setSelectedModes([...availableModes]);
    }
  }, [regionReady, regionCode, availableModes, setSelectedModes]);

  // Watched stop IDs for thin non-intrusive disruption strip (active route + saved favorites)
  const watchedStopIds = useMemo(() => {
    const ids = new Set();
    if (routePlan.activeRoute?.legs) {
      for (const leg of routePlan.activeRoute.legs) {
        for (const st of leg.stops || []) {
          ids.add(Number(st.id));
        }
      }
    }
    for (const fav of savedRoutes.favorites) {
      if (fav.fromId) ids.add(Number(fav.fromId));
      if (fav.toId) ids.add(Number(fav.toId));
    }
    return ids;
  }, [routePlan.activeRoute, savedRoutes.favorites]);

  const stopNameById = useMemo(
    () => new Map(stopsState.plannerStops.map((s) => [Number(s.id), s.name])),
    [stopsState.plannerStops]
  );

  const watchedStopIdsRef = useRef(watchedStopIds);
  const stopNameByIdRef = useRef(stopNameById);
  useEffect(() => {
    watchedStopIdsRef.current = watchedStopIds;
    stopNameByIdRef.current = stopNameById;
  }, [watchedStopIds, stopNameById]);

  // Client-side filtering on existing subscribe_all stream (no extra WS subscriptions)
  const handleIncomingWsReport = useCallback(
    (rep) => {
      applyLiveReport(rep);
      const stopId = Number(rep.stop_id);
      const isUrgent = rep.category === 'disruption' || rep.severity === 'penuh_sesak';
      if (!isUrgent || isOwnReportId(rep.id)) return;
      if (!watchedStopIdsRef.current.has(stopId)) return;

      const now = Date.now();
      const stopName = stopNameByIdRef.current.get(stopId) || `Perhentian #${stopId}`;
      if (now - lastAlertAtRef.current < ALERT_THROTTLE_MS) {
        setRouteAlert((prev) => ({
          stopId,
          stopName,
          severity: rep.severity,
          count: (prev?.count || 1) + 1,
        }));
      } else {
        lastAlertAtRef.current = now;
        setRouteAlert({
          stopId,
          stopName,
          severity: rep.severity,
          count: 1,
        });
      }
    },
    [applyLiveReport]
  );

  const handleIncomingWsRemoved = useCallback(
    (stopId) => {
      removeLiveReport(stopId);
      setRouteAlert((prev) => (prev && Number(prev.stopId) === Number(stopId) ? null : prev));
    },
    [removeLiveReport]
  );

  const { wsLive, lastLiveEvent } = useLiveReports({
    onNewReport: handleIncomingWsReport,
    onReportRemoved: handleIncomingWsRemoved,
  });

  const geo = useGeolocation();
  const { requestLocation } = geo;
  const nearby = useNearbyStops({
    regionCode,
    memberRegions: activeMemberRegions,
    requestLocation,
    onBeforeLocate: useCallback(() => {
      setActiveTab('explore');
      setOnlyReported(false);
      setSelectedStop(null);
    }, [setOnlyReported]),
    onStopsLoaded: setStops,
    onStatusChange: setStatus,
  });

  const handleSelectRegion = useCallback(
    (nextCode) => {
      const target = regions.find((r) => r.code === nextCode);
      if (!target || target.code === regionCode) return;
      hasRestoredUrlRef.current = true;
      syncedRegionModesRef.current = target.code;
      setSelectedStop(null);
      setReportSheetStop(null);
      setRouteAlert(null);
      setOriginLocationHint('');
      setOriginLocationError('');
      setQuery('');
      setModeFilter('all');
      setOnlyReported(false);
      nearby.clearNearbyError();
      resetForRegion(target.available_modes);
      selectRegion(target.code);
    },
    [
      regions,
      regionCode,
      setQuery,
      setModeFilter,
      setOnlyReported,
      nearby,
      resetForRegion,
      selectRegion,
    ]
  );

  const handleOpenReportSheet = useCallback(
    (stopLike) => {
      if (!stopLike) return;
      const full =
        stopsState.allStops.find((s) => Number(s.id) === Number(stopLike.id)) || stopLike;
      setReportSheetStop(full);
    },
    [stopsState.allStops]
  );

  const handleCancelOwnReport = useCallback(
    async (reportId, stopId) => {
      setHomeToast((prev) => (prev ? { ...prev, undoBusy: true } : prev));
      try {
        const res = await fetch(`${API_URL}/api/reports/${Number(reportId)}/own`, {
          method: 'DELETE',
          headers: { 'X-Device-Id': getOrCreateDeviceId() },
        });
        const json = await res.json();
        if (!res.ok) {
          showToast(
            { tone: 'error', message: json.error || 'Gagal membatalkan laporan.' },
            5000
          );
          return;
        }
        removeOwnReport(reportId);
        removeLiveReport(Number(stopId));
        showToast({ tone: 'neutral', message: 'Laporan kamu dibatalkan.' }, 4000);
      } catch {
        showToast({ tone: 'error', message: 'Gagal menghubungi server.' }, 5000);
      }
    },
    [showToast, removeLiveReport]
  );

  const handleSheetReportSubmitted = useCallback(
    (newReport, targetStop) => {
      if (!newReport) return;
      applyLiveReport(newReport);
      const undoExpiresAt = new Date(newReport.created_at).getTime() + CANCEL_WINDOW_MS;
      showToast(
        {
          tone: 'success',
          message: `Laporan untuk ${targetStop?.name || 'halte'} terkirim.`,
          undoExpiresAt,
          onUndo: () => handleCancelOwnReport(newReport.id, newReport.stop_id),
        },
        CANCEL_WINDOW_MS + 500
      );
    },
    [applyLiveReport, showToast, handleCancelOwnReport]
  );

  // "Lokasi saya" as Route Planner Origin
  const handleUseLocationAsOrigin = useCallback(() => {
    setOriginLocationError('');
    setOriginLocationHint('');
    setLocatingOrigin(true);

    requestLocation(
      async ({ lat, lng }) => {
        try {
          const params = new URLSearchParams({
            lat: String(lat),
            lng: String(lng),
            radius: '5000',
            region: regionCode,
          });
          const res = await fetch(`${API_URL}/api/stops/nearby?${params.toString()}`);
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Gagal mencari stasiun atau halte terdekat.');
          }
          const list = data.stops || [];
          if (list.length === 0) {
            setOriginLocationError(
              'Tidak ditemukan stasiun atau halte dalam radius 5 km dari lokasi Anda.'
            );
            return;
          }
          const modeSet = new Set(selectedModes);
          const best = list.find((s) => modeSet.has(s.mode)) || list[0];
          setFromId(String(best.id));
          setOriginLocationHint(
            `Titik asal otomatis: ${best.name} (${best.distance_m} m dari lokasi Anda)`
          );
        } catch (err) {
          setOriginLocationError(err?.message || 'Gagal mendeteksi titik keberangkatan terdekat.');
        } finally {
          setLocatingOrigin(false);
        }
      },
      (errMsg) => {
        setOriginLocationError(errMsg);
        setLocatingOrigin(false);
      }
    );
  }, [requestLocation, regionCode, selectedModes, setFromId]);

  useEffect(() => {
    if (!selectedStop) return;
    const onKeyDown = (e) => {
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

  const handleSelectSavedRoute = useCallback(
    (saved) => {
      const src = String(saved.fromId);
      const dst = String(saved.toId);
      const allowedSet = new Set(availableModes);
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
      regionCode,
      fromId: planResult.origin.id,
      fromName: planResult.origin.name,
      fromMode: planResult.origin.mode,
      toId: planResult.destination.id,
      toName: planResult.destination.name,
      toMode: planResult.destination.mode,
      modes: selectedModes,
      sort: sortBy,
    });
  }, [planResult, regionCode, selectedModes, sortBy, toggleFavorite]);

  const handleResetFilters = useCallback(() => {
    stopsState.setQuery('');
    stopsState.setModeFilter('all');
    stopsState.setOnlyReported(false);
    nearby.clearNearbyError();
    stopsState.retryFetchStops();
  }, [stopsState, nearby]);

  const plannerAllStops = useMemo(() => {
    const base = stopsState.allStops || [];
    const extras = [planResult?.origin, planResult?.destination].filter(Boolean);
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

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-background lg:h-screen lg:overflow-hidden">
      {/* Full-bleed monochrome interactive map canvas */}
      <div className="relative h-[46vh] w-full shrink-0 lg:fixed lg:inset-0 lg:h-full">
        <TransitMap
          activeRegion={activeRegion}
          stops={stopsState.stops}
          selectedStop={selectedStop}
          activeRoute={routePlan.activeRoute}
          userLocation={geo.userLocation}
          lastLiveEvent={lastLiveEvent}
          onSelectStop={setSelectedStop}
          onReportStop={handleOpenReportSheet}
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

      {/* Floating main drawer card (left on desktop, bottom sheet on mobile) */}
      <main className="pointer-events-auto relative z-[450] flex w-full flex-1 flex-col overflow-hidden rounded-t-[20px] border-t border-border bg-card shadow-float lg:fixed lg:bottom-4 lg:left-[88px] lg:top-4 lg:w-[364px] lg:rounded-card lg:border">
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-pill bg-border lg:hidden"
        />
        <OfflineBanner isStaleData={stopsState.isStaleCache} />
        <RouteAlertStrip alert={routeAlert} onDismiss={() => setRouteAlert(null)} />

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

        {/* Region Switcher (Jabodetabek – Jawa Barat / Semarang Raya / Yogyakarta–Solo) */}
        <RegionSwitcher
          regions={regions}
          activeRegionCode={regionCode}
          onSelectRegion={handleSelectRegion}
        />

        {/* Pill segmented tabs */}
        <div className="px-5 pb-3.5">
          <div role="tablist" aria-label="Mode tampilan" className="grid grid-cols-2 rounded-pill border border-border bg-subtle p-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'route'}
              onClick={() => setActiveTab('route')}
              className={`min-h-[44px] rounded-pill text-[13px] font-semibold transition-colors lg:min-h-[38px] ${
                activeTab === 'route'
                  ? 'bg-brand text-brand-ink shadow-sm'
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
                  ? 'bg-brand text-brand-ink shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Halte (<span className="font-mono tabular-nums">{stopsState.allStops.length}</span>)
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="tc-scroll flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {activeTab === 'route' ? (
            <RoutePlanner
              availableModes={availableModes}
              activeRegionCode={regionCode}
              regionCodes={plannerRegionCodes}
              showRegionLabels={plannerRegionCodes.length > 1}
              allStops={plannerAllStops}
              fromId={routePlan.fromId}
              toId={routePlan.toId}
              selectedModes={routePlan.selectedModes}
              isFilteredByMode={routePlan.isFilteredByMode}
              modeHint={routePlan.modeHint}
              sortBy={routePlan.sortBy}
              departMode={routePlan.departMode}
              departTime={routePlan.departTime}
              avoidDisruptions={routePlan.avoidDisruptions}
              planning={routePlan.planning}
              planError={routePlan.planError}
              locatingOrigin={locatingOrigin}
              originLocationHint={originLocationHint}
              originLocationError={originLocationError}
              showPresets={!routePlan.planResult && !routePlan.planning}
              presets={stopsState.presets}
              favorites={regionFavorites}
              history={regionHistory}
              onSelectFrom={(id) => {
                setOriginLocationHint('');
                setOriginLocationError('');
                routePlan.setFromId(id);
              }}
              onSelectTo={routePlan.setToId}
              onUseLocationAsOrigin={handleUseLocationAsOrigin}
              onSwap={routePlan.handleSwap}
              onToggleMode={routePlan.handleToggleMode}
              onResetModes={routePlan.handleResetModes}
              onChangeSort={routePlan.handleChangeSort}
              onToggleAvoidDisruptions={routePlan.handleToggleAvoidDisruptions}
              onChangeDepartMode={routePlan.handleChangeDepartMode}
              onChangeDepartTime={routePlan.handleChangeDepartTime}
              onSubmit={handlePlanSubmit}
              onRetry={() => routePlan.executePlan(routePlan.fromId, routePlan.toId)}
              onSelectPreset={handleSelectPreset}
              onSelectSavedRoute={handleSelectSavedRoute}
              onRemoveFavorite={savedRoutes.removeFavorite}
              onRemoveHistoryItem={savedRoutes.removeHistoryItem}
              onClearHistory={savedRoutes.clearHistory}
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
          ) : (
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
      </main>

      {/* Floating bottom-right status pill / active summary card (desktop) + selected-stop sheet (mobile) */}
      <SummaryCard
        activeRegion={activeRegion}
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
