'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readJson, isErrorEnvelope } from '../lib/contracts';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { isOwnReportId, removeOwnReport } from '../lib/communityStorage';
import { API_URL } from '../lib/transitMeta';
import { useLiveReports } from './useLiveReports';
import type { EntityId, LegStop, PlannedRoute, Report, SavedRoute, Stop, Toast } from '../types/transit';
import type { RouteAlert } from '../types/components';

const CANCEL_WINDOW_MS = 30_000;
const ALERT_THROTTLE_MS = 5_000;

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
  const [routeAlert, setRouteAlert] = useState<RouteAlert | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAlertAtRef = useRef(0);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setHomeToast(null);
  }, []);

  const showToast = useCallback((nextToast: Omit<Toast, 'id'>, autoHideMs = 5000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setHomeToast({ id: Date.now(), ...nextToast });
    if (autoHideMs > 0) {
      toastTimerRef.current = setTimeout(() => setHomeToast(null), autoHideMs);
    }
  }, []);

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

  // Clear stale route alert when the underlying report expires on authoritative allStops
  // or when an active-route alert no longer applies to the displayed itinerary.
  useEffect(() => {
    setRouteAlert((prev) => {
      if (!prev) return prev;
      const matchingStop = allStops.find((s) => Number(s.id) === Number(prev.stopId));
      if (matchingStop && !matchingStop.live_status) {
        return null;
      }
      if (prev.affectsActiveRoute && !activeRouteStopIds.has(Number(prev.stopId))) {
        return null;
      }
      return prev;
    });
  }, [allStops, activeRouteStopIds]);

  // Client-side filtering on existing subscribe_all stream (no extra WS subscriptions)
  const handleIncomingWsReport = useCallback(
    (rep: Report) => {
      applyLiveReport(rep);
      const stopId = Number(rep.stop_id);
      const isUrgent = rep.category === 'disruption' || rep.severity === 'penuh_sesak';
      if (!isUrgent || isOwnReportId(rep.id)) return;
      if (!watchedStopIdsRef.current.has(stopId)) return;

      const now = Date.now();
      const stopName = stopNameByIdRef.current.get(stopId) || `Perhentian #${stopId}`;
      const affectsActiveRoute = activeRouteStopIdsRef.current.has(stopId);
      if (now - lastAlertAtRef.current < ALERT_THROTTLE_MS) {
        setRouteAlert((prev) => ({
          stopId,
          stopName,
          severity: rep.severity,
          count: (prev?.count || 1) + 1,
          affectsActiveRoute: affectsActiveRoute || Boolean(prev?.affectsActiveRoute),
        }));
      } else {
        lastAlertAtRef.current = now;
        setRouteAlert({
          stopId,
          stopName,
          severity: rep.severity,
          count: 1,
          affectsActiveRoute,
        });
      }
    },
    [applyLiveReport]
  );

  const handleIncomingWsRemoved = useCallback(
    (stopId: EntityId, reportId?: EntityId) => {
      removeLiveReport(stopId, reportId);
      setRouteAlert((prev) => (prev && Number(prev.stopId) === Number(stopId) ? null : prev));
    },
    [removeLiveReport]
  );

  const { wsLive, lastLiveEvent } = useLiveReports({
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
  };
}
