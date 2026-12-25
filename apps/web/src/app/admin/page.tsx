'use client';
import { readJson, readApiJson, isAdminResponse, isErrorEnvelope } from '../../lib/contracts';

import type { FormEvent } from 'react';
import type { AdminReport, ModerationLog } from '../../types/pages';
import type { EntityId } from '../../types/transit';

import Link from 'next/link';
import { useState } from 'react';
import OfflineBanner from '../../components/OfflineBanner';
import ThemeToggle from '../../components/ThemeToggle';
import StatusBadge from '../../components/StatusBadge';
import { EmptyState, ErrorState, SkeletonCardList } from '../../components/StateFeedback';
import { API_URL } from '../../lib/transitMeta';
import { getStatusMeta } from '../../lib/statusStyles';

export default function AdminModerationPage() {
  const [adminKey, setAdminKey] = useState('');
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [logs, setLogs] = useState<ModerationLog[]>([]);
  const [status, setStatus] = useState('Masukkan ADMIN_KEY untuk memuat laporan.');
  const [error, setError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);

  async function loadLogs(key: string) {
    try {
      const res = await fetch(`${API_URL}/api/reports/admin/log?limit=50`, {
        headers: { 'X-Admin-Key': key },
      });
      if (res.ok) {
        const json = await readJson(res, isAdminResponse);
        setLogs(json.logs || []);
      }
    } catch {
      // Ignore secondary log load failure
    }
  }

  async function fetchReports(e?: FormEvent) {
    if (e) e.preventDefault();
    const trimmedKey = adminKey.trim();
    if (!trimmedKey) {
      setError('ADMIN_KEY wajib diisi sebelum memuat laporan.');
      setStatus('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/reports/admin`, {
        headers: { 'X-Admin-Key': trimmedKey },
      });
      const { ok, data: json } = await readApiJson(res, isAdminResponse);
      if (!ok) {
        setError(json.error || 'Gagal memuat laporan. Periksa ADMIN_KEY Anda.');
        setStatus('');
        setReports([]);
        setLogs([]);
        setHasLoaded(false);
      } else {
        setReports(json.reports || []);
        setStatus(`${json.count ?? 0} laporan dimuat.`);
        setHasLoaded(true);
        await loadLogs(trimmedKey);
      }
    } catch {
      setError('Gagal menghubungi backend. Pastikan server API sedang berjalan.');
      setStatus('');
    } finally {
      setLoading(false);
    }
  }

  async function toggleHide(rep: AdminReport) {
    const nextHidden = !rep.is_hidden;
    const trimmedKey = adminKey.trim();
    try {
      const res = await fetch(`${API_URL}/api/reports/${rep.id}/hide`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': trimmedKey,
        },
        body: JSON.stringify({ is_hidden: nextHidden, reason: 'Moderasi admin' }),
      });
      if (res.ok) {
        setReports((prev) =>
          prev.map((r) => (r.id === rep.id ? { ...r, is_hidden: nextHidden } : r))
        );
        await loadLogs(trimmedKey);
      }
    } catch {
      setError('Gagal memperbarui status visibilitas laporan.');
    }
  }

  async function reopenResolvedReport(rep: AdminReport) {
    const trimmedKey = adminKey.trim();
    try {
      const res = await fetch(`${API_URL}/api/reports/${rep.id}/reopen`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': trimmedKey,
        },
        body: JSON.stringify({ reason: 'Dibuka kembali oleh admin' }),
      });
      if (res.ok) {
        setReports((prev) =>
          prev.map((r) => (r.id === rep.id ? { ...r, resolved_at: null } : r))
        );
        await loadLogs(trimmedKey);
      } else {
        const json = await readJson(res, isErrorEnvelope).catch((): { error?: string } => ({}));
        setError(json.error || 'Gagal membuka kembali laporan.');
      }
    } catch {
      setError('Gagal membuka kembali laporan.');
    }
  }

  async function clearNeedsReview(rep: AdminReport) {
    const trimmedKey = adminKey.trim();
    try {
      const res = await fetch(`${API_URL}/api/reports/${rep.id}/review`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': trimmedKey,
        },
        body: JSON.stringify({ reason: 'Ditinjau oleh admin' }),
      });
      if (res.ok) {
        setReports((prev) =>
          prev.map((r) =>
            r.id === rep.id ? { ...r, needs_review: false, needs_review_reason: null } : r
          )
        );
        await loadLogs(trimmedKey);
      } else {
        const json = await readJson(res, isErrorEnvelope).catch((): { error?: string } => ({}));
        setError(json.error || 'Gagal menghapus tanda tinjauan.');
      }
    } catch {
      setError('Gagal menghapus tanda tinjauan.');
    }
  }

  async function deleteReport(id: EntityId) {
    const trimmedKey = adminKey.trim();
    try {
      const res = await fetch(`${API_URL}/api/reports/${id}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Key': trimmedKey },
      });
      if (res.ok) {
        setReports((prev) => prev.filter((r) => r.id !== id));
        await loadLogs(trimmedKey);
      }
    } catch {
      setError('Gagal menghapus laporan.');
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-6 focus:outline-none">
      <div className="mb-3 overflow-hidden rounded-card">
        <OfflineBanner message="Mode offline — panel moderasi membutuhkan koneksi ke server API." />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-control transition hover:border-primary lg:min-h-[36px]"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/tentang"
            className="inline-flex min-h-[44px] items-center rounded-pill border border-border bg-card px-3 text-xs font-semibold text-muted-foreground transition hover:border-primary hover:text-foreground lg:min-h-[36px]"
          >
            Tentang &amp; Data
          </Link>
          <span className="rounded-pill bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-on-primary">
            Panel Admin
          </span>
          <ThemeToggle variant="icon" />
        </div>
      </div>

      <section className="rounded-card border border-border bg-card p-5 shadow-float">
        <h1 className="text-xl font-bold tracking-tight text-foreground">Moderasi Laporan Komunitas</h1>

        <form onSubmit={fetchReports} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            aria-label="Admin Key"
            autoComplete="current-password"
            value={adminKey}
            onChange={(e) => setAdminKey(e.target.value)}
            placeholder="Masukkan ADMIN_KEY dari apps/api/.env"
            className="min-h-[44px] flex-1 rounded-control border border-transparent bg-muted px-3.5 text-sm text-foreground outline-none placeholder:text-label focus:border-primary focus:bg-card"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] rounded-control bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? 'Memuat...' : 'Muat Laporan'}
          </button>
        </form>

        {status && (
          <p role="status" aria-live="polite" className="mt-2.5 text-xs text-muted-foreground">
            {status}
          </p>
        )}

        <div className="mt-4">
          {error ? (
            <ErrorState
              title="Gagal memuat panel moderasi"
              message={error}
              onRetry={() => fetchReports()}
            />
          ) : loading ? (
            <SkeletonCardList count={4} />
          ) : hasLoaded && reports.length === 0 ? (
            <EmptyState
              title="Tidak ada laporan untuk dimoderasi"
              description="Belum ada laporan komunitas yang tersimpan saat ini."
              actionLabel="Muat ulang"
              onAction={() => fetchReports()}
            />
          ) : (
            <ul className="space-y-2.5">
              {reports.map((rep) => {
                const statusMeta = getStatusMeta({ severity: rep.severity });
                return (
                  <li
                    key={rep.id}
                    className={`rounded-control border p-3.5 text-sm ${
                      rep.is_hidden
                        ? 'border-primary bg-card'
                        : 'border-transparent bg-muted'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          #{rep.id} · {rep.stop_name} ({rep.stop_mode.toUpperCase()})
                        </span>
                        {statusMeta && <StatusBadge meta={statusMeta} />}
                        <span className="text-xs text-muted-foreground">
                          Upvote: {rep.upvote_count} · Flag: {rep.abuse_flag_count} · Normal: {rep.resolve_count ?? 0}
                        </span>
                        {rep.needs_review && (
                          <span className="inline-flex items-center gap-1 rounded-pill bg-status-warning-bg px-2.5 py-0.5 text-[11px] font-bold text-status-warning-fg">
                            <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                              <line x1="12" y1="9" x2="12" y2="13" />
                              <line x1="12" y1="17" x2="12.01" y2="17" />
                            </svg>
                            <span>
                              Perlu ditinjau{rep.needs_review_reason ? ` (${rep.needs_review_reason})` : ''}
                            </span>
                          </span>
                        )}
                        {rep.resolved_at && (
                          <span className="rounded-pill bg-status-success-bg px-2 py-0.5 text-[11px] font-bold text-status-success-fg">
                            Dikonfirmasi normal
                          </span>
                        )}
                        {rep.is_hidden && (
                          <span className="rounded-pill border border-border bg-subtle px-2 py-0.5 text-[11px] font-bold text-foreground">
                            Disembunyikan{rep.hidden_reason ? ` (${rep.hidden_reason})` : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {rep.needs_review && (
                          <button
                            type="button"
                            onClick={() => clearNeedsReview(rep)}
                            className="min-h-[44px] rounded-pill border border-primary bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted lg:min-h-[36px]"
                          >
                            Tandai sudah ditinjau
                          </button>
                        )}
                        {rep.resolved_at && (
                          <button
                            type="button"
                            onClick={() => reopenResolvedReport(rep)}
                            className="min-h-[44px] rounded-pill border border-primary bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted lg:min-h-[36px]"
                          >
                            Buka lagi
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleHide(rep)}
                          className="min-h-[44px] rounded-pill border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary lg:min-h-[36px]"
                        >
                          {rep.is_hidden ? 'Tampilkan' : 'Sembunyikan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteReport(rep.id)}
                          className="min-h-[44px] rounded-pill border border-destructive/40 bg-card px-3.5 text-xs font-semibold text-destructive transition-colors hover:bg-status-danger-bg lg:min-h-[36px]"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                    {rep.note && <p className="mt-1.5 text-foreground">{rep.note}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {logs.length > 0 && (
          <section className="mt-8 border-t border-border pt-6">
            <h2 className="text-base font-bold tracking-tight text-foreground">Log Moderasi Terbaru</h2>
            <div className="mt-3 overflow-x-auto rounded-control border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Waktu</th>
                    <th className="px-3 py-2.5 font-semibold">Report</th>
                    <th className="px-3 py-2.5 font-semibold">Aksi</th>
                    <th className="px-3 py-2.5 font-semibold">Aktor</th>
                    <th className="px-3 py-2.5 font-semibold">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card text-foreground">
                  {logs.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                        {new Date(entry.created_at).toLocaleString('id-ID')}
                      </td>
                      <td className="px-3 py-2 font-semibold">#{entry.report_id}</td>
                      <td className="px-3 py-2">{entry.action}</td>
                      <td className="px-3 py-2">{entry.actor}</td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {entry.reason || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
