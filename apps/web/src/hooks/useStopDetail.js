'use client';

import { useCallback, useEffect, useState } from 'react';
import { API_URL, WS_URL } from '../lib/transitMeta';
import { getOrCreateDeviceId } from '../lib/deviceId';

export function useStopDetail(id) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState('neutral'); // 'neutral' | 'error' | 'success'
  const [votedIds, setVotedIds] = useState(() => new Set());
  const [flaggedIds, setFlaggedIds] = useState(() => new Set());

  const loadStop = useCallback(async () => {
    if (!id) return;
    try {
      const r = await fetch(`${API_URL}/api/stops/${id}`);
      const json = await r.json();
      if (!r.ok) throw new Error(json.error || 'Gagal memuat detail perhentian.');
      setData(json);
      setError('');
    } catch (err) {
      setError(err?.message || 'Tidak dapat memuat detail stasiun/halte.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    loadStop();
  }, [loadStop]);

  // FR-15: WebSocket live updates with 15s polling fallback
  useEffect(() => {
    if (!id) return;
    let ws;
    let pollTimer;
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
          const msg = JSON.parse(event.data);
          if (msg.type === 'new_report' && msg.data) {
            setData((prev) => {
              if (!prev) return prev;
              const exists = prev.reports.some((r) => r.id === msg.data.id);
              if (exists) return prev;
              const nextReports = [msg.data, ...prev.reports];
              return {
                ...prev,
                reports: nextReports,
                summary: {
                  dominant_severity: msg.data.severity,
                  recent_count: (prev.summary?.recent_count || 0) + 1,
                  window_minutes: 30,
                },
              };
            });
          } else if (msg.type === 'report_removed' && msg.report_id != null) {
            setData((prev) => {
              if (!prev) return prev;
              const nextReports = prev.reports.filter(
                (r) => Number(r.id) !== Number(msg.report_id)
              );
              if (nextReports.length === prev.reports.length) return prev;
              return {
                ...prev,
                reports: nextReports,
                summary:
                  nextReports.length === 0
                    ? null
                    : prev.summary
                      ? {
                          ...prev.summary,
                          recent_count: Math.max(0, (prev.summary.recent_count || 1) - 1),
                        }
                      : null,
              };
            });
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
      if (ws && ws.readyState <= 1) ws.close();
    };
  }, [id, loadStop]);

  const submitReport = useCallback(
    async ({ category, severity, note }) => {
      setFeedback('');
      setSubmitting(true);
      try {
        const deviceId = getOrCreateDeviceId();
        const res = await fetch(`${API_URL}/api/reports`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Device-Id': deviceId,
          },
          body: JSON.stringify({
            stop_id: Number(id),
            category,
            severity,
            note: note.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setFeedbackTone('error');
          setFeedback(json.error || 'Gagal mengirim laporan.');
          return false;
        }
        setFeedbackTone('success');
        setFeedback('Laporan terkirim. Terima kasih telah membantu komuter lain.');
        await loadStop();
        return true;
      } catch {
        setFeedbackTone('error');
        setFeedback('Gagal menghubungi server. Periksa koneksi internet Anda.');
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [id, loadStop]
  );

  const upvoteReport = useCallback(async (reportId) => {
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch(`${API_URL}/api/reports/${reportId}/upvote`, {
        method: 'POST',
        headers: { 'X-Device-Id': deviceId },
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedbackTone('error');
        setFeedback(json.error || 'Gagal memberi upvote.');
        return;
      }
      setVotedIds((prev) => new Set(prev).add(reportId));
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === reportId ? { ...r, upvote_count: json.report.upvote_count } : r
          ),
        };
      });
    } catch {
      setFeedbackTone('error');
      setFeedback('Gagal menghubungi server.');
    }
  }, []);

  const flagReport = useCallback(async (reportId) => {
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch(`${API_URL}/api/reports/${reportId}/flag`, {
        method: 'POST',
        headers: { 'X-Device-Id': deviceId },
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedbackTone('error');
        setFeedback(json.error || 'Gagal melaporkan penyalahgunaan.');
        return;
      }
      setFlaggedIds((prev) => new Set(prev).add(reportId));
      setFeedbackTone('success');
      setFeedback('Laporan ditandai untuk moderasi admin.');
    } catch {
      setFeedbackTone('error');
      setFeedback('Gagal menghubungi server.');
    }
  }, []);

  return {
    data,
    loading,
    error,
    wsConnected,
    submitting,
    feedback,
    feedbackTone,
    votedIds,
    flaggedIds,
    reload: loadStop,
    submitReport,
    upvoteReport,
    flagReport,
  };
}
