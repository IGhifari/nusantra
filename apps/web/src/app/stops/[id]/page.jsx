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
      <div className="mb-3 overflow-hidden rounded-2xl">
        <OfflineBanner message="Mode offline — laporan komunitas langsung tidak tersedia saat offline." />
      </div>
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-900 shadow-sm transition hover:border-zinc-900"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <span
          className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${
            wsConnected ? 'bg-[#c8f53b] text-zinc-900' : 'bg-zinc-200 text-zinc-600'
          }`}
        >
          {wsConnected ? 'LIVE WEBSOCKET' : 'POLLING OTOMATIS'}
        </span>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!data && !error && <p className="text-sm text-zinc-500">Memuat informasi stasiun/halte...</p>}

      {data && (
        <div className="space-y-4">
          {/* Station Header + FR-13 Status Summary */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.08)]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5">
                  <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    {data.stop.mode}
                  </span>
                  {data.stop.code && (
                    <span className="text-xs font-semibold text-zinc-500">{data.stop.code}</span>
                  )}
                </div>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">{data.stop.name}</h1>
                <p className="mt-1 text-xs text-zinc-500">
                  Koordinat: {Number(data.stop.latitude).toFixed(6)}, {Number(data.stop.longitude).toFixed(6)}
                </p>
              </div>
              {data.summary && (
                <div className="rounded-full bg-[#c8f53b] px-3 py-1.5 text-xs font-bold text-zinc-900">
                  {LABELS[data.summary.dominant_severity] || data.summary.dominant_severity} ·{' '}
                  {data.summary.recent_count} laporan ({data.summary.window_minutes} mnt)
                </div>
              )}
            </div>
            {data.stop.metadata?.bus_transit && (
              <p className="mt-2.5 text-xs font-medium text-zinc-700">
                Transit bus: {data.stop.metadata.bus_transit}
              </p>
            )}
            {data.stop.metadata?.notes && (
              <p className="mt-1 text-xs text-zinc-500">{data.stop.metadata.notes}</p>
            )}
          </section>

          {/* FR-9: Fast Community Report Form (max 3 taps, guest) */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.08)]">
            <h2 className="text-base font-bold tracking-tight text-zinc-900">Laporkan Kondisi Sekarang</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Tanpa login (tamu). Kedaluwarsa otomatis 60 menit (kepadatan) / 3 jam (gangguan). Maks 5 laporan/jam.
            </p>

            <form onSubmit={handleSubmitReport} className="mt-3.5 space-y-3">
              {/* Tap 1: Category */}
              <div className="grid grid-cols-2 rounded-full bg-[#f4f4f5] p-1">
                {(['crowding', 'disruption']).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`min-h-[40px] rounded-full text-xs font-semibold transition ${
                      category === cat
                        ? 'bg-zinc-900 text-white shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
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
                    className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold transition sm:text-sm ${
                      severity === opt.value
                        ? 'border-zinc-900 bg-[#c8f53b] text-zinc-900'
                        : 'border-transparent bg-[#f6f6f7] text-zinc-700 hover:bg-zinc-200/70'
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
                  className="min-h-[42px] w-full rounded-xl border border-transparent bg-[#f6f6f7] px-3.5 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white"
                />
                <div className="mt-1 text-right text-xs text-zinc-400">{note.length}/140</div>
              </div>

              {/* Tap 3: Submit */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] w-full rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
                >
                  {submitting ? 'Mengirim...' : 'Kirim Laporan'}
                </button>
              </form>

              {feedback && (
                <p role="status" aria-live="polite" className="mt-2.5 text-xs font-semibold text-zinc-700">
                  {feedback}
                </p>
              )}
          </section>

          {/* Active Community Reports List (FR-10, FR-12, FR-17) */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.08)]">
            <h2 className="text-base font-bold tracking-tight text-zinc-900">
              Laporan Komunitas Aktif ({data.reports.length})
            </h2>
            {data.reports.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-500">
                Belum ada laporan aktif dalam jendela waktu terbaru.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {data.reports.map((rep) => (
                  <li key={rep.id} className="rounded-xl bg-[#f6f6f7] p-3.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-zinc-900">
                          {LABELS[rep.severity] || rep.severity}
                        </span>
                        <span className="ml-2 text-xs text-zinc-500">
                          {LABELS[rep.category] || rep.category} · {formatTimeAgo(rep.created_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={votedIds.has(rep.id)}
                          onClick={() => handleUpvote(rep.id)}
                          className="min-h-[44px] rounded-full border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-50 lg:min-h-[36px]"
                        >
                          Upvote ({rep.upvote_count})
                        </button>
                        <button
                          type="button"
                          disabled={flaggedIds.has(rep.id)}
                          onClick={() => handleFlag(rep.id)}
                          className="min-h-[44px] rounded-full border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-500 hover:text-red-600 disabled:opacity-50 lg:min-h-[36px]"
                        >
                          {flaggedIds.has(rep.id) ? 'Dilaporkan' : 'Laporkan'}
                        </button>
                      </div>
                    </div>
                    {rep.note && <p className="mt-1.5 text-zinc-700">{rep.note}</p>}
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
