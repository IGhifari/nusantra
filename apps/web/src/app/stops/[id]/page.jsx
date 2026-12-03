'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import OfflineBanner from '../../../components/OfflineBanner';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';

const SEVERITY_OPTIONS = {
  crowding: [
    { value: 'lengang', label: 'Lengang' },
    { value: 'ramai', label: 'Ramai' },
    { value: 'penuh_sesak', label: 'Penuh Sesak' },
  ],
  disruption: [
    { value: 'keterlambatan', label: 'Keterlambatan' },
    { value: 'jalur_terganggu', label: 'Jalur Terganggu' },
    { value: 'lainnya', label: 'Lainnya' },
  ],
};

const LABELS = {
  lengang: 'Lengang',
  ramai: 'Ramai',
  penuh_sesak: 'Penuh Sesak',
  keterlambatan: 'Keterlambatan',
  jalur_terganggu: 'Jalur Terganggu',
  lainnya: 'Lainnya',
  crowding: 'Kepadatan',
  disruption: 'Gangguan',
};

function getOrCreateDeviceId() {
  if (typeof window === 'undefined') return '';
  let id = window.localStorage.getItem('tc_device_id');
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem('tc_device_id', id);
  }
  return id;
}

function formatTimeAgo(iso) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour} jam lalu`;
}

export default function StopDetailPage() {
  const params = useParams();
  const id = params?.id;

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  // Fast 3-tap report form state (FR-9)
  const [category, setCategory] = useState('crowding');
  const [severity, setSeverity] = useState('ramai');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [votedIds, setVotedIds] = useState(new Set());
  const [flaggedIds, setFlaggedIds] = useState(new Set());

  const loadStop = useCallback(async () => {
    if (!id) return;
    try {
      const r = await fetch(`${API_URL}/api/stops/${id}`);
      const json = await r.json();
      if (!r.ok) throw new Error(json.error || 'Gagal memuat detail');
      setData(json);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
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

  function handleCategoryChange(nextCat) {
    setCategory(nextCat);
    setSeverity(SEVERITY_OPTIONS[nextCat][0].value);
  }

  async function handleSubmitReport(e) {
    e.preventDefault();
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
        setFeedback(json.error || 'Gagal mengirim laporan.');
      } else {
        setNote('');
        setFeedback('Laporan terkirim. Terima kasih telah membantu komuter lain.');
        await loadStop();
      }
    } catch {
      setFeedback('Gagal menghubungi server.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpvote(reportId) {
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch(`${API_URL}/api/reports/${reportId}/upvote`, {
        method: 'POST',
        headers: { 'X-Device-Id': deviceId },
      });
      const json = await res.json();
      if (!res.ok) {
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
      setFeedback('Gagal menghubungi server.');
    }
  }

  async function handleFlag(reportId) {
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch(`${API_URL}/api/reports/${reportId}/flag`, {
        method: 'POST',
        headers: { 'X-Device-Id': deviceId },
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json.error || 'Gagal melaporkan penyalahgunaan.');
        return;
      }
      setFlaggedIds((prev) => new Set(prev).add(reportId));
      setFeedback('Laporan ditandai untuk moderasi admin.');
    } catch {
      setFeedback('Gagal menghubungi server.');
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-3 overflow-hidden rounded-lg">
        <OfflineBanner message="Mode offline — laporan komunitas langsung tidak tersedia saat offline." />
      </div>
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-400">
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <span className="text-xs text-slate-500">
          {wsConnected ? 'Live (WebSocket)' : 'Polling otomatis'}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!data && !error && <p className="text-sm text-slate-500">Memuat informasi stasiun/halte...</p>}

      {data && (
        <div className="space-y-4">
          {/* Station Header + FR-13 Status Summary */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-red-600">
                  {data.stop.mode} {data.stop.code ? `· ${data.stop.code}` : ''}
                </div>
                <h1 className="mt-1 text-2xl font-bold">{data.stop.name}</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Koordinat: {Number(data.stop.latitude).toFixed(6)}, {Number(data.stop.longitude).toFixed(6)}
                </p>
              </div>
              {data.summary && (
                <div className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  {LABELS[data.summary.dominant_severity] || data.summary.dominant_severity} ·{' '}
                  {data.summary.recent_count} laporan dalam {data.summary.window_minutes} menit terakhir
                </div>
              )}
            </div>
            {data.stop.metadata?.bus_transit && (
              <p className="mt-2 text-sm text-teal-700 dark:text-teal-400">
                Transit bus: {data.stop.metadata.bus_transit}
              </p>
            )}
            {data.stop.metadata?.notes && (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{data.stop.metadata.notes}</p>
            )}
          </section>

          {/* FR-9: Fast Community Report Form (max 3 taps, guest) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Laporkan Kondisi Sekarang</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tanpa login (tamu). Kedaluwarsa otomatis 60 menit (kepadatan) / 3 jam (gangguan). Maks 5 laporan/jam.
            </p>

            <form onSubmit={handleSubmitReport} className="mt-3 space-y-3">
              {/* Tap 1: Category */}
              <div className="flex gap-2">
                {(['crowding', 'disruption']).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`min-h-[44px] flex-1 rounded-lg border text-sm font-medium transition ${
                      category === cat
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {LABELS[cat]}
                  </button>
                ))}
              </div>

              {/* Tap 2: Severity */}
              <div className="grid grid-cols-3 gap-2">
                {SEVERITY_OPTIONS[category].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSeverity(opt.value)}
                    className={`min-h-[44px] rounded-lg border px-2 text-xs font-medium transition sm:text-sm ${
                      severity === opt.value
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Optional note <= 140 chars */}
              <div>
                <input
                  type="text"
                  maxLength={140}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Catatan opsional (misal: peron 2 antre panjang, maks 140 karakter)"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="mt-1 text-right text-xs text-slate-400">{note.length}/140</div>
              </div>

              {/* Tap 3: Submit */}
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </form>

            {feedback && (
              <p className="mt-2 text-xs font-medium text-blue-700 dark:text-blue-400">{feedback}</p>
            )}
          </section>

          {/* Active Community Reports List (FR-10, FR-12, FR-17) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Laporan Komunitas Aktif ({data.reports.length})</h2>
            {data.reports.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                Belum ada laporan aktif dalam jendela waktu terbaru.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {data.reports.map((rep) => (
                  <li key={rep.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">
                          {LABELS[rep.severity] || rep.severity}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          {LABELS[rep.category] || rep.category} · {formatTimeAgo(rep.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={votedIds.has(rep.id)}
                          onClick={() => handleUpvote(rep.id)}
                          className="min-h-[36px] rounded-md border border-slate-300 px-2.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          Upvote ({rep.upvote_count})
                        </button>
                        <button
                          type="button"
                          disabled={flaggedIds.has(rep.id)}
                          onClick={() => handleFlag(rep.id)}
                          className="min-h-[36px] rounded-md border border-slate-200 px-2 text-xs text-slate-500 hover:text-red-600 disabled:opacity-50 dark:border-slate-800"
                        >
                          {flaggedIds.has(rep.id) ? 'Dilaporkan' : 'Laporkan'}
                        </button>
                      </div>
                    </div>
                    {rep.note && <p className="mt-1.5 text-slate-700 dark:text-slate-300">{rep.note}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
