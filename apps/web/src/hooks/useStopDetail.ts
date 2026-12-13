'use client';
import { readJson, readApiJson, isStopDetail, isReportMessage, isErrorEnvelope, isUpvoteResult, isFlagResult, isResolveResult, errorMessage } from '../lib/contracts';


import type { EntityId, Report, StopDetail, Toast } from '../types/transit';

import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL, WS_URL } from '../lib/transitMeta';
import { getOrCreateDeviceId } from '../lib/deviceId';
import { createBoundedReportIdTracker } from '../lib/liveReportTracker';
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

function friendlyActionError(status: number, rawError: string | undefined, fallback: string) {
  if (status === 403) return 'Perangkat ini diblokir sementara dari aksi komunitas.';
  if (status === 404) return 'Laporan tidak ditemukan.';
  if (status === 410) return 'Laporan ini sudah tidak aktif atau telah ditandai normal.';
  if (status === 429) return rawError || 'Terlalu banyak aksi dalam waktu singkat. Coba sebentar lagi.';
  return rawError || fallback;
}

function buildSummaryFromReports(reports: Report[]) {
  const recent30 = reports.filter(
    (r) => Date.now() - new Date(r.created_at).getTime() <= 30 * 60 * 1000
  );
  const latestAt =
    reports.length > 0
      ? reports.reduce(
          (max, r) => (new Date(r.created_at).getTime() > new Date(max).getTime() ? r.created_at : max),
          reports[0].created_at
        )
      : null;

  if (recent30.length === 0) return null;
  const freq = new Map<string, number>();
  for (const r of recent30) {
    freq.set(r.severity, (freq.get(r.severity) || 0) + 1 + (r.upvote_count || 0));
  }
  const [topSeverity] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    dominant_severity: topSeverity,
    recent_count: recent30.length,
    total_active_count: reports.length,
    latest_at: latestAt,
    window_minutes: 30,
  };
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
    try {
      const r = await fetch(`${API_URL}/api/stops/${id}`);
      const { ok, data: json } = await readApiJson(r, isStopDetail);
      if (!ok) throw new Error(json.error || 'Gagal memuat detail perhentian.');
      seenReportIdsRef.current.recordMany(json.reports.map((rep) => rep.id));
      setData(json);
      setError('');
    } catch (err) {
      setError(errorMessage(err) || 'Tidak dapat memuat detail stasiun/halte.');
    } finally {
      setLoading(false);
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
  }, [loadStop]);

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

  // FR-15: WebSocket live updates with 15s polling fallback
  useEffect(() => {
    if (!id) return;
    let ws: WebSocket;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let closedByCleanup = false;

    const startPolling = () => {
      if (!pollTimer) {
        pollTimer = setInterval(loadStop, 15000);
      }
    };

    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'subscribe', stopId: String(id) }));
      };
      ws.onmessage = (event) => {
        try {
          const msg: unknown = JSON.parse(event.data);
          if (!isReportMessage(msg)) return;
          if (msg.type === 'new_report' && msg.data) {
            const incomingReport = msg.data;
            const isNew = seenReportIdsRef.current.record(incomingReport.id);
            setData((prev) => {
              if (!prev) return prev;
              const exists = prev.reports.some((r) => Number(r.id) === Number(incomingReport.id));
              if (exists) return prev;
              const nextReports = [incomingReport, ...prev.reports];
              return {
                ...prev,
                reports: nextReports,
                summary: buildSummaryFromReports(nextReports),
              };
            });
            if (isNew && !isOwnReportId(incomingReport.id)) {
              queueIncomingReportToast();
            }
          } else if (msg.type === 'report_removed' && msg.report_id != null) {
            removeReportFromState(msg.report_id);
          }
        } catch {
          // Ignore malformed WS message
        }
      };
      ws.onerror = () => {
        setWsConnected(false);
        if (!closedByCleanup) startPolling();
      };
      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByCleanup) startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      closedByCleanup = true;
      if (pollTimer) clearInterval(pollTimer);
      if (wsBatchTimerRef.current) {
        clearTimeout(wsBatchTimerRef.current);
        wsBatchTimerRef.current = null;
      }
      wsBatchCountRef.current = 0;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (ws && ws.readyState <= 1) ws.close();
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
