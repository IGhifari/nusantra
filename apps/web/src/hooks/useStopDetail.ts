'use client';
import { readJson, readApiJson, isStopDetail, isReportMessage, isErrorEnvelope, isUpvoteResult, isFlagResult, isResolveResult, errorMessage } from '../lib/contracts';


import type { EntityId, Report, StopDetail, Toast } from '../types/transit';

import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL, WS_URL } from '../lib/transitMeta';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { createBoundedReportIdTracker } from '../lib/liveReportTracker';
import {
  buildSummaryFromReports,
  filterActiveReports,
  getNextReportTransitionMs,
  reconcileStopReports,
} from '../lib/stopReportState';
import { computeReconnectDelayMs, WS_HEALTHY_CONNECTION_MS } from '../lib/wsReconnect';
import {
  getOwnReports,
  getStoredFlaggedIds,
  getStoredResolvedIds,
  getStoredUpvotedIds,
  isOwnReportId,
  markReportFlagged,
  markReportResolved,
  markReportUpvoted,
  removeOwnReport,
  unmarkReportFlagged,
  unmarkReportResolved,
  unmarkReportUpvoted,
} from '../lib/communityStorage';

const CANCEL_WINDOW_MS = 30_000;
const WS_TOAST_THROTTLE_MS = 5_000;
const MAX_IN_FLIGHT_WS_EVENTS = 100;
const MAX_SAFE_TIMEOUT_MS = 2_147_483_647;

function friendlyActionError(status: number, rawError: string | undefined, fallback: string) {
  if (status === 403) return 'Perangkat ini diblokir sementara dari aksi komunitas.';
  if (status === 404) return 'Laporan tidak ditemukan.';
  if (status === 410) return 'Laporan ini sudah tidak aktif atau telah ditandai normal.';
  if (status === 429) return rawError || 'Terlalu banyak aksi dalam waktu singkat. Coba sebentar lagi.';
  return rawError || fallback;
}

export function useStopDetail(id: EntityId | null | undefined) {
  const [data, setData] = useState<StopDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  const [votedIds, setVotedIds] = useState(() => new Set<number>());
  const [flaggedIds, setFlaggedIds] = useState(() => new Set<number>());
  const [resolvedIds, setResolvedIds] = useState(() => new Set<number>());
  const [ownReportIds, setOwnReportIds] = useState(() => new Set<number>());
  const [busyActionIds, setBusyActionIds] = useState(() => new Set<number>());
  const [toast, setToast] = useState<Toast | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsBatchCountRef = useRef(0);
  const wsLastToastAtRef = useRef(0);
  const wsBatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenReportIdsRef = useRef(createBoundedReportIdTracker());
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const inFlightWsRef = useRef<{ added: Report[]; removed: Set<number> } | null>(null);

  useEffect(() => {
    setVotedIds(getStoredUpvotedIds());
    setFlaggedIds(getStoredFlaggedIds());
    setResolvedIds(getStoredResolvedIds());
    setOwnReportIds(new Set(getOwnReports().map((r) => Number(r.id))));
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback((nextToast: Omit<Toast, "id">, autoHideMs = 5000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), ...nextToast });
    if (autoHideMs > 0) {
      toastTimerRef.current = setTimeout(() => setToast(null), autoHideMs);
    }
  }, []);

  const removeReportFromState = useCallback((reportId: EntityId) => {
    setData((prev) => {
      if (!prev) return prev;
      const nextReports = prev.reports.filter((r) => Number(r.id) !== Number(reportId));
      if (nextReports.length === prev.reports.length) return prev;
      return {
        ...prev,
        reports: nextReports,
        summary: buildSummaryFromReports(nextReports),
      };
    });
  }, []);

  const loadStop = useCallback(async () => {
    if (!id) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const seq = ++requestSeqRef.current;
    const inFlightEvents: { added: Report[]; removed: Set<number> } = {
      added: [],
      removed: new Set<number>(),
    };
    inFlightWsRef.current = inFlightEvents;

    try {
      const r = await fetch(`${API_URL}/api/stops/${id}`, { signal: controller.signal });
      const { ok, data: json } = await readApiJson(r, isStopDetail);
      if (controller.signal.aborted || seq !== requestSeqRef.current) return;
      if (!ok) throw new Error(json.error || 'Gagal memuat detail perhentian.');
      const nowMs = Date.now();
      const mergedReports = reconcileStopReports(
        json.reports,
        inFlightEvents.added,
        inFlightEvents.removed,
        nowMs
      );
      seenReportIdsRef.current.recordMany(mergedReports.map((rep) => rep.id));
      setData({
        ...json,
        reports: mergedReports,
        summary: buildSummaryFromReports(mergedReports, nowMs),
      });
      setError('');
    } catch (err) {
      if (controller.signal.aborted || seq !== requestSeqRef.current) return;
      setError(errorMessage(err) || 'Tidak dapat memuat detail stasiun/halte.');
    } finally {
      if (seq === requestSeqRef.current) {
        if (inFlightWsRef.current === inFlightEvents) {
          inFlightWsRef.current = null;
        }
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    seenReportIdsRef.current.reset();
    wsBatchCountRef.current = 0;
    wsLastToastAtRef.current = 0;
    if (wsBatchTimerRef.current) {
      clearTimeout(wsBatchTimerRef.current);
      wsBatchTimerRef.current = null;
    }
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
    setLoading(true);
    loadStop();

    return () => {
      requestSeqRef.current += 1;
      inFlightWsRef.current = null;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [loadStop]);

  // Live client-side report expiration and 30-minute crowding summary rollover
  const pruneExpiredReports = useCallback(() => {
    const nowMs = Date.now();
    setData((prev) => {
      if (!prev) return prev;
      const nextReports = filterActiveReports(prev.reports, nowMs);
      const nextSummary = buildSummaryFromReports(nextReports, nowMs);
      const reportsChanged = nextReports.length !== prev.reports.length;
      const summaryChanged =
        (prev.summary?.dominant_severity ?? null) !== (nextSummary?.dominant_severity ?? null) ||
        (prev.summary?.recent_count ?? 0) !== (nextSummary?.recent_count ?? 0) ||
        (prev.summary?.total_active_count ?? 0) !== (nextSummary?.total_active_count ?? 0);
      if (!reportsChanged && !summaryChanged) return prev;
      return {
        ...prev,
        reports: nextReports,
        summary: nextSummary,
      };
    });
  }, []);

  useEffect(() => {
    if (!data || data.reports.length === 0) return;
    const delayMs = getNextReportTransitionMs(data.reports, Date.now());
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (delayMs !== null) {
      timer = setTimeout(pruneExpiredReports, Math.min(delayMs, MAX_SAFE_TIMEOUT_MS));
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pruneExpiredReports();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (timer !== null) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [data, pruneExpiredReports]);

  // Throttled non-intrusive toast for incoming reports from other commuters
  const queueIncomingReportToast = useCallback(() => {
    wsBatchCountRef.current += 1;
    const now = Date.now();
    const elapsed = now - wsLastToastAtRef.current;

    const flush = () => {
      const count = wsBatchCountRef.current;
      wsBatchCountRef.current = 0;
      wsLastToastAtRef.current = Date.now();
      if (count <= 0) return;
      showToast(
        {
          tone: 'neutral',
          message:
            count === 1
              ? 'Laporan baru masuk untuk perhentian ini.'
              : `${count} laporan baru masuk untuk perhentian ini.`,
        },
        4500
      );
    };

    if (elapsed >= WS_TOAST_THROTTLE_MS) {
      if (wsBatchTimerRef.current) {
        clearTimeout(wsBatchTimerRef.current);
        wsBatchTimerRef.current = null;
      }
      flush();
    } else if (!wsBatchTimerRef.current) {
      wsBatchTimerRef.current = setTimeout(() => {
        wsBatchTimerRef.current = null;
        flush();
      }, WS_TOAST_THROTTLE_MS - elapsed);
    }
  }, [showToast]);

  // FR-15: WebSocket live updates with bounded exponential reconnect & 15s polling fallback
  useEffect(() => {
    if (!id) return;
    let ws: WebSocket | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let healthyTimer: ReturnType<typeof setTimeout> | null = null;
    let connectionGen = 0;
    let attempt = 0;
    let hasConnectedOnce = false;
    let needsResyncOnOpen = false;
    let disposed = false;

    const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
    const isTabVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

    const stopPolling = () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = () => {
      if (disposed || !isOnline() || !isTabVisible()) return;
      if (pollTimer === null) {
        pollTimer = setInterval(loadStop, 15000);
      }
    };

    const clearReconnectTimers = () => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (healthyTimer !== null) {
        clearTimeout(healthyTimer);
        healthyTimer = null;
      }
    };

    const closeActiveSocket = () => {
      connectionGen += 1;
      const prev = ws;
      ws = null;
      if (prev && prev.readyState <= 1) {
        try {
          prev.close();
        } catch {
          // Ignore close error on already dropped socket
        }
      }
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== null || !isOnline() || !isTabVisible()) return;
      const delay = computeReconnectDelayMs(attempt);
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const connect = () => {
      if (disposed || !isOnline()) {
        setWsConnected(false);
        return;
      }
      if (ws && ws.readyState <= 1) return;
      clearReconnectTimers();
      const gen = ++connectionGen;
      try {
        const socket = new WebSocket(WS_URL);
        ws = socket;
        socket.onopen = () => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
          setWsConnected(true);
          stopPolling();
          try {
            socket.send(JSON.stringify({ type: 'subscribe', stopId: String(id) }));
          } catch {
            // Socket closed immediately after open; onclose handles reconnect
          }
          healthyTimer = setTimeout(() => {
            healthyTimer = null;
            if (!disposed && gen === connectionGen && ws === socket && socket.readyState === 1) {
              attempt = 0;
            }
          }, WS_HEALTHY_CONNECTION_MS);
          if (needsResyncOnOpen) {
            needsResyncOnOpen = false;
            loadStop();
          }
          hasConnectedOnce = true;
        };
        socket.onmessage = (event) => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
          try {
            const msg: unknown = JSON.parse(event.data);
            if (!isReportMessage(msg)) return;
            if (msg.type === 'new_report' && msg.data) {
              const incomingReport = msg.data;
              const isNew = seenReportIdsRef.current.record(incomingReport.id);
              if (inFlightWsRef.current && inFlightWsRef.current.added.length < MAX_IN_FLIGHT_WS_EVENTS) {
                inFlightWsRef.current.added.unshift(incomingReport);
              }
              setData((prev) => {
                if (!prev) return prev;
                const exists = prev.reports.some((r) => Number(r.id) === Number(incomingReport.id));
                if (exists) return prev;
                const nowMs = Date.now();
                const nextReports = filterActiveReports([incomingReport, ...prev.reports], nowMs);
                return {
                  ...prev,
                  reports: nextReports,
                  summary: buildSummaryFromReports(nextReports, nowMs),
                };
              });
              if (isNew && !isOwnReportId(incomingReport.id)) {
                queueIncomingReportToast();
              }
            } else if (msg.type === 'report_removed' && msg.report_id != null) {
              if (inFlightWsRef.current) {
                inFlightWsRef.current.removed.add(Number(msg.report_id));
              }
              removeReportFromState(msg.report_id);
            }
          } catch {
            // Ignore malformed WS message
          }
        };
        socket.onclose = () => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
          if (healthyTimer !== null) {
            clearTimeout(healthyTimer);
            healthyTimer = null;
          }
          ws = null;
          setWsConnected(false);
          if (hasConnectedOnce) {
            needsResyncOnOpen = true;
          }
          startPolling();
          scheduleReconnect();
        };
        socket.onerror = () => {
          if (disposed || gen !== connectionGen || ws !== socket) return;
          setWsConnected(false);
          startPolling();
          if (socket.readyState >= 2) {
            ws = null;
            if (hasConnectedOnce) {
              needsResyncOnOpen = true;
            }
            scheduleReconnect();
          }
        };
      } catch {
        ws = null;
        setWsConnected(false);
        if (hasConnectedOnce) {
          needsResyncOnOpen = true;
        }
        startPolling();
        scheduleReconnect();
      }
    };

    const handleOffline = () => {
      clearReconnectTimers();
      stopPolling();
      closeActiveSocket();
      setWsConnected(false);
      if (hasConnectedOnce) {
        needsResyncOnOpen = true;
      }
    };

    const handleOnline = () => {
      if (disposed) return;
      attempt = 0;
      if (!ws || ws.readyState >= 2) {
        clearReconnectTimers();
        connect();
      }
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (!isTabVisible()) {
        stopPolling();
        return;
      }
      if (!isOnline()) return;
      if (!ws || ws.readyState >= 2) {
        clearReconnectTimers();
        startPolling();
        connect();
      }
    };

    connect();
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearReconnectTimers();
      stopPolling();
      if (wsBatchTimerRef.current) {
        clearTimeout(wsBatchTimerRef.current);
        wsBatchTimerRef.current = null;
      }
      wsBatchCountRef.current = 0;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      closeActiveSocket();
    };
  }, [id, loadStop, queueIncomingReportToast, removeReportFromState]);

  const cancelReport = useCallback(
    async (reportId: EntityId) => {
      const numId = Number(reportId);
      setBusyActionIds((prev) => new Set(prev).add(numId));
      setToast((prev) => (prev ? { ...prev, undoBusy: true } : prev));
      try {
        const deviceId = getOrCreateDeviceId();
        const res = await fetch(`${API_URL}/api/reports/${numId}/own`, {
          method: 'DELETE',
          headers: { 'X-Device-Id': deviceId },
        });
        const json = await readJson(res, isErrorEnvelope);
        if (!res.ok) {
          if (res.status === 410) {
            removeReportFromState(numId);
          }
          showToast(
            { tone: 'error', message: friendlyActionError(res.status, json.error, 'Gagal membatalkan laporan.') },
            5000
          );
          return false;
        }
        removeOwnReport(numId);
        setOwnReportIds((prev) => {
          const next = new Set(prev);
          next.delete(numId);
          return next;
        });
        removeReportFromState(numId);
        showToast({ tone: 'neutral', message: 'Laporan kamu dibatalkan.' }, 4000);
        return true;
      } catch {
        showToast({ tone: 'error', message: 'Gagal menghubungi server untuk membatalkan laporan.' }, 5000);
        return false;
      } finally {
        setBusyActionIds((prev) => {
          const next = new Set(prev);
          next.delete(numId);
          return next;
        });
      }
    },
    [removeReportFromState, showToast]
  );

  const handleReportSubmitted = useCallback(
    (newReport: Report | null | undefined) => {
      if (!newReport) return;
      const numId = Number(newReport.id);
      seenReportIdsRef.current.record(numId);
      setOwnReportIds((prev) => new Set(prev).add(numId));
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.reports.some((r) => Number(r.id) === numId);
        const nextReports = exists ? prev.reports : [newReport, ...prev.reports];
        return {
          ...prev,
          reports: nextReports,
          summary: buildSummaryFromReports(nextReports),
        };
      });

      const undoExpiresAt = new Date(newReport.created_at).getTime() + CANCEL_WINDOW_MS;
      showToast(
        {
          tone: 'success',
          message: 'Laporan terkirim. Terima kasih telah membantu komuter lain.',
          undoExpiresAt,
          onUndo: () => cancelReport(numId),
        },
        CANCEL_WINDOW_MS + 500
      );
    },
    [cancelReport, showToast]
  );

  // Optimistic Upvote with rollback on error
  const upvoteReport = useCallback(
    async (reportId: EntityId) => {
      const numId = Number(reportId);
      if (votedIds.has(numId)) return;

      // Optimistic apply
      markReportUpvoted(numId);
      setVotedIds((prev) => new Set(prev).add(numId));
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          reports: prev.reports.map((r) =>
            Number(r.id) === numId ? { ...r, upvote_count: (r.upvote_count || 0) + 1 } : r
          ),
        };
      });

      const rollback = () => {
        unmarkReportUpvoted(numId);
        setVotedIds((prev) => {
          const next = new Set(prev);
          next.delete(numId);
          return next;
        });
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            reports: prev.reports.map((r) =>
              Number(r.id) === numId
                ? { ...r, upvote_count: Math.max(0, (r.upvote_count || 1) - 1) }
                : r
            ),
          };
        });
      };

      try {
        const deviceId = getOrCreateDeviceId();
        const res = await fetch(`${API_URL}/api/reports/${numId}/upvote`, {
          method: 'POST',
          headers: { 'X-Device-Id': deviceId },
        });
        const { ok, data: json } = await readApiJson(res, isUpvoteResult);
        if (!ok) {
          if (res.status === 409) {
            // Already voted on server: revert extra +1 increment, keep marked as voted
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                reports: prev.reports.map((r) =>
                  Number(r.id) === numId
                    ? { ...r, upvote_count: Math.max(0, (r.upvote_count || 1) - 1) }
                    : r
                ),
              };
            });
            showToast({ tone: 'neutral', message: 'Kamu sudah mendukung laporan ini.' }, 3500);
            return;
          }
          rollback();
          if (res.status === 410 || res.status === 404) {
            removeReportFromState(numId);
          }
          showToast(
            { tone: 'error', message: friendlyActionError(res.status, json.error, 'Gagal mendukung laporan.') },
            5000
          );
          return;
        }
        // Sync authoritative count from server
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            reports: prev.reports.map((r) =>
              Number(r.id) === numId ? { ...r, upvote_count: json.report.upvote_count } : r
            ),
          };
        });
      } catch {
        rollback();
        showToast({ tone: 'error', message: 'Gagal menghubungi server. Dukungan dibatalkan.' }, 5000);
      }
    },
    [votedIds, removeReportFromState, showToast]
  );

  // Optimistic Flag (called after accessible confirmation dialog)
  const flagReport = useCallback(
    async (reportId: EntityId) => {
      const numId = Number(reportId);
      if (flaggedIds.has(numId)) return;

      markReportFlagged(numId);
      setFlaggedIds((prev) => new Set(prev).add(numId));

      try {
        const deviceId = getOrCreateDeviceId();
        const res = await fetch(`${API_URL}/api/reports/${numId}/flag`, {
          method: 'POST',
          headers: { 'X-Device-Id': deviceId },
        });
        const { ok, data: json } = await readApiJson(res, isFlagResult);
        if (!ok) {
          if (res.status !== 409) {
            unmarkReportFlagged(numId);
            setFlaggedIds((prev) => {
              const next = new Set(prev);
              next.delete(numId);
              return next;
            });
          }
          if (res.status === 410 || res.status === 404) {
            removeReportFromState(numId);
          }
          showToast(
            {
              tone: res.status === 409 ? 'neutral' : 'error',
              message: friendlyActionError(res.status, json.error, 'Gagal melaporkan penyalahgunaan.'),
            },
            5000
          );
          return;
        }
        if (json.auto_hidden) {
          removeReportFromState(numId);
          showToast(
            { tone: 'success', message: 'Laporan disembunyikan otomatis untuk peninjauan moderator.' },
            5000
          );
        } else {
          showToast({ tone: 'success', message: 'Laporan ditandai untuk moderasi admin.' }, 4500);
        }
      } catch {
        unmarkReportFlagged(numId);
        setFlaggedIds((prev) => {
          const next = new Set(prev);
          next.delete(numId);
          return next;
        });
        showToast({ tone: 'error', message: 'Gagal menghubungi server.' }, 5000);
      }
    },
    [flaggedIds, removeReportFromState, showToast]
  );

  // Community "Sudah normal" confirmation
  const resolveReport = useCallback(
    async (reportId: EntityId) => {
      const numId = Number(reportId);
      if (resolvedIds.has(numId)) return;

      markReportResolved(numId);
      setResolvedIds((prev) => new Set(prev).add(numId));
      setBusyActionIds((prev) => new Set(prev).add(numId));

      try {
        const deviceId = getOrCreateDeviceId();
        const res = await fetch(`${API_URL}/api/reports/${numId}/resolve`, {
          method: 'POST',
          headers: { 'X-Device-Id': deviceId },
        });
        const { ok, data: json } = await readApiJson(res, isResolveResult);
        if (!ok) {
          if (res.status !== 409) {
            unmarkReportResolved(numId);
            setResolvedIds((prev) => {
              const next = new Set(prev);
              next.delete(numId);
              return next;
            });
          }
          if (res.status === 410 || res.status === 404) {
            removeReportFromState(numId);
          }
          showToast(
            {
              tone: res.status === 409 ? 'neutral' : 'error',
              message: friendlyActionError(res.status, json.error, 'Gagal mengonfirmasi kondisi normal.'),
            },
            5000
          );
          return;
        }

        if (json.resolved) {
          removeReportFromState(numId);
          showToast({ tone: 'success', message: 'Kondisi dikonfirmasi sudah normal.' }, 4500);
        } else {
          setData((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              reports: prev.reports.map((r) =>
                Number(r.id) === numId
                  ? { ...r, resolve_count: json.report.resolve_count }
                  : r
              ),
            };
          });
          showToast(
            {
              tone: 'success',
              message: `Konfirmasi normal dicatat (${json.report.resolve_count}/${json.threshold}).`,
            },
            4500
          );
        }
      } catch {
        unmarkReportResolved(numId);
        setResolvedIds((prev) => {
          const next = new Set(prev);
          next.delete(numId);
          return next;
        });
        showToast({ tone: 'error', message: 'Gagal menghubungi server.' }, 5000);
      } finally {
        setBusyActionIds((prev) => {
          const next = new Set(prev);
          next.delete(numId);
          return next;
        });
      }
    },
    [resolvedIds, removeReportFromState, showToast]
  );

  return {
    data,
    loading,
    error,
    wsConnected,
    votedIds,
    flaggedIds,
    resolvedIds,
    ownReportIds,
    busyActionIds,
    toast,
    dismissToast,
    reload: loadStop,
    handleReportSubmitted,
    upvoteReport,
    flagReport,
    resolveReport,
    cancelReport,
  };
}
