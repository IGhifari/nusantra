'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readJson, isErrorEnvelope } from '../lib/contracts';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { isOwnReportId, removeOwnReport } from '../lib/communityStorage';
import {
  deriveRouteAlert,
  getNextUrgentExpiryDelayMs,
  isUrgentReportStatus,
  pruneTrackedUrgentReports,
  removeTrackedUrgentReport,
  upsertTrackedUrgentReport,
  type TrackedUrgentReport,
} from '../lib/routeAlertLifecycle';
import { API_URL } from '../lib/transitMeta';
import { useLiveReports } from './useLiveReports';
import { createToastTimer } from '../lib/toastTimer';
import type { EntityId, LegStop, PlannedRoute, Report, SavedRoute, Stop, Toast } from '../types/transit';
import type { RouteAlert } from '../types/components';

const CANCEL_WINDOW_MS = 30_000;
const MAX_SAFE_TIMEOUT_MS = 2_147_483_647;

interface HomeLiveActionsOptions {
  activeRoute: PlannedRoute | null;
  favorites: readonly SavedRoute[];
  plannerStops: readonly Stop[];
  allStops: readonly Stop[];
  applyLiveReport: (report: Report) => void;
  removeLiveReport: (stopId: EntityId, reportId?: EntityId) => void;
  onReconnect?: () => void;
}

export function useHomeLiveActions({
  activeRoute,
  favorites,
  plannerStops,
  allStops,
  applyLiveReport,
  removeLiveReport,
  onReconnect,
}: HomeLiveActionsOptions) {
  const [reportSheetStop, setReportSheetStop] = useState<(LegStop & Partial<Stop>) | null>(null);
  const [homeToast, setHomeToast] = useState<Toast | null>(null);
  const [trackedUrgentReports, setTrackedUrgentReports] = useState<TrackedUrgentReport[]>([]);
  const [toastTimer] = useState(createToastTimer);
  useEffect(() => toastTimer.cancel, [toastTimer]);

  const dismissToast = useCallback(() => {
    toastTimer.cancel();
    setHomeToast(null);
  }, [toastTimer]);

  const showToast = useCallback((nextToast: Omit<Toast, 'id'>, autoHideMs = 5000) => {
    setHomeToast({ id: Date.now(), ...nextToast });
    toastTimer.schedule(nextToast.tone, autoHideMs, () => setHomeToast(null));
  }, [toastTimer]);

  const activeRouteStopIds = useMemo(() => {
    const ids = new Set<number>();
    if (activeRoute?.legs) {
      for (const leg of activeRoute.legs) {
        if (leg.from_stop?.id != null) ids.add(Number(leg.from_stop.id));
        if (leg.to_stop?.id != null) ids.add(Number(leg.to_stop.id));
        for (const st of leg.stops || []) {
          ids.add(Number(st.id));
        }
      }
    }
    return ids;
  }, [activeRoute]);

  // Watched stop IDs for thin non-intrusive disruption strip (active route + saved favorites)
  const watchedStopIds = useMemo(() => {
    const ids = new Set<number>(activeRouteStopIds);
    for (const fav of favorites) {
      if (fav.fromId) ids.add(Number(fav.fromId));
      if (fav.toId) ids.add(Number(fav.toId));
    }
    return ids;
  }, [activeRouteStopIds, favorites]);

  const stopNameById = useMemo(
    () => new Map(plannerStops.map((s) => [Number(s.id), s.name])),
    [plannerStops]
  );

  const activeRouteStopIdsRef = useRef(activeRouteStopIds);
  const watchedStopIdsRef = useRef(watchedStopIds);
  const stopNameByIdRef = useRef(stopNameById);
  useEffect(() => {
    activeRouteStopIdsRef.current = activeRouteStopIds;
    watchedStopIdsRef.current = watchedStopIds;
    stopNameByIdRef.current = stopNameById;
  }, [activeRouteStopIds, watchedStopIds, stopNameById]);

  // Permanently prune cleared stops from trackedUrgentReports state whenever
  // authoritative allStops updates (e.g. offline/resync/hide/resolve) so a later
  // non-urgent live_status before expiresAtMs cannot resurrect an old urgent alert.
  const [prevAllStops, setPrevAllStops] = useState(allStops);
  if (allStops !== prevAllStops) {
    setPrevAllStops(allStops);
    if (trackedUrgentReports.length > 0) {
      const next = pruneTrackedUrgentReports(
        trackedUrgentReports,
        allStops,
        Number.NEGATIVE_INFINITY
      );
      if (next.length !== trackedUrgentReports.length) {
        setTrackedUrgentReports(next);
      }
    }
  }

  // Schedule exact bounded expiration timer for tracked urgent reports & refresh on tab visibility recovery.
  useEffect(() => {
    if (trackedUrgentReports.length === 0) return;
    const pruneNow = () => {
      setTrackedUrgentReports((prev) => {
        if (prev.length === 0) return prev;
        const next = pruneTrackedUrgentReports(prev, allStops, Date.now());
        return next.length === prev.length ? prev : next;
      });
    };
    const delayMs = getNextUrgentExpiryDelayMs(trackedUrgentReports, Date.now());
    const timer =
      delayMs !== null ? setTimeout(pruneNow, Math.min(delayMs, MAX_SAFE_TIMEOUT_MS)) : null;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') pruneNow();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (timer !== null) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [trackedUrgentReports, allStops]);

  const routeAlert = useMemo(
    () => deriveRouteAlert(trackedUrgentReports, activeRouteStopIds, watchedStopIds),
    [trackedUrgentReports, activeRouteStopIds, watchedStopIds]
  );

  const setRouteAlert = useCallback((next: RouteAlert | null) => {
    if (next === null) {
      setTrackedUrgentReports([]);
    }
  }, []);

  // Client-side filtering on existing subscribe_all stream (no extra WS subscriptions)
  const handleIncomingWsReport = useCallback(
    (rep: Report) => {
      applyLiveReport(rep);
      const stopId = Number(rep.stop_id);
      if (!isUrgentReportStatus(rep) || isOwnReportId(rep.id)) return;
      if (!watchedStopIdsRef.current.has(stopId)) return;

      const repId = Number(rep.id);
      if (!Number.isFinite(repId)) return;
      const rawExp = rep.expires_at ? Date.parse(rep.expires_at) : Number.NaN;
      const expiresAtMs = Number.isFinite(rawExp) ? rawExp : null;
      if (expiresAtMs !== null && expiresAtMs <= Date.now()) return;

      const stopName = stopNameByIdRef.current.get(stopId) || `Perhentian #${stopId}`;
      setTrackedUrgentReports((prev) =>
        upsertTrackedUrgentReport(prev, {
          id: repId,
          stopId,
          stopName,
          category: rep.category,
          severity: rep.severity,
          expiresAtMs,
        })
      );
    },
    [applyLiveReport]
  );

  const handleIncomingWsRemoved = useCallback(
    (stopId: EntityId, reportId?: EntityId) => {
      removeLiveReport(stopId, reportId);
      setTrackedUrgentReports((prev) => {
        if (prev.length === 0) return prev;
        const next = removeTrackedUrgentReport(prev, stopId, reportId);
        return next.length === prev.length ? prev : next;
      });
    },
    [removeLiveReport]
  );

  const { wsLive } = useLiveReports({
    onNewReport: handleIncomingWsReport,
    onReportRemoved: handleIncomingWsRemoved,
    onReconnect,
  });

  const handleOpenReportSheet = useCallback(
    (stopLike: (LegStop & Partial<Stop>) | null | undefined) => {
      if (!stopLike) return;
      const full = allStops.find((s) => Number(s.id) === Number(stopLike.id)) || stopLike;
      setReportSheetStop(full);
    },
    [allStops]
  );

  const handleCancelOwnReport = useCallback(
    async (reportId: EntityId, stopId: EntityId | undefined) => {
      setHomeToast((prev) => (prev ? { ...prev, undoBusy: true } : prev));
      try {
        const res = await fetch(`${API_URL}/api/reports/${Number(reportId)}/own`, {
          method: 'DELETE',
          headers: { 'X-Device-Id': getOrCreateDeviceId() },
        });
        const json = await readJson(res, isErrorEnvelope);
        if (!res.ok) {
          showToast(
            { tone: 'error', message: json.error || 'Gagal membatalkan laporan.' },
            5000
          );
          return;
        }
        removeOwnReport(reportId);
        removeLiveReport(Number(stopId), reportId);
        showToast({ tone: 'neutral', message: 'Laporan kamu dibatalkan.' }, 4000);
      } catch {
        showToast({ tone: 'error', message: 'Gagal menghubungi server.' }, 5000);
      }
    },
    [showToast, removeLiveReport]
  );

  const handleSheetReportSubmitted = useCallback(
    (newReport: Report | undefined, targetStop: LegStop) => {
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

  return {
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
  };
}
