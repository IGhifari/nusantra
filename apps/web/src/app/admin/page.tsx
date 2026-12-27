'use client';
import { readJson, readApiJson, isAdminResponse, isErrorEnvelope } from '../../lib/contracts';

import type { FormEvent } from 'react';
import type { AdminReport, ModerationLog } from '../../types/pages';
import type { EntityId } from '../../types/transit';

import Link from 'next/link';
import { useRef, useState } from 'react';
import OfflineBanner from '../../components/OfflineBanner';
import ThemeToggle from '../../components/ThemeToggle';
import StatusBadge from '../../components/StatusBadge';
import { EmptyState, ErrorState, SkeletonCardList } from '../../components/StateFeedback';
import { Chip, Surface } from '../../components/ui';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import {
  filterAdminReports,
  getReportCategoryAccentClass,
  mapAdminApiError,
  summarizeAdminModerationQueue,
  type AdminReportFilter,
} from '../../lib/communityPresentation';
import { API_URL } from '../../lib/transitMeta';
import { getStatusMeta } from '../../lib/statusStyles';

function DeleteConfirmDialog({
  report,
  busy,
  onConfirm,
  onCancel,
}: {
  report: AdminReport | null;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, Boolean(report), () => {
    if (!busy) onCancel();
  });

  if (!report) return null;

  return (
    <div
      className="fixed inset-0 z-[650] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="admin-delete-title"
        aria-describedby="admin-delete-desc"
        tabIndex={-1}
        className="w-full max-w-md rounded-card border border-border-interactive bg-card p-5 shadow-float outline-none"
      >
        <h2 id="admin-delete-title" className="text-base font-bold tracking-tight text-foreground">
          Hapus laporan <span className="font-mono tabular-nums">#{report.id}</span>?
        </h2>
        <p id="admin-delete-desc" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Laporan komunitas di <strong>{report.stop_name}</strong> akan dihapus permanen dari daftar moderasi dan tidak dapat dikembalikan.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] rounded-pill border border-border-interactive bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:border-brand disabled:opacity-50 lg:min-h-[38px]"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={onConfirm}
            className="min-h-[44px] rounded-pill bg-destructive px-4 text-xs font-semibold text-on-destructive transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60 lg:min-h-[38px]"
          >
            {busy ? 'Menghapus...' : 'Ya, hapus permanen'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminModerationPage() {
  const [adminKey, setAdminKey] = useState('');
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [logs, setLogs] = useState<ModerationLog[]>([]);
  const [status, setStatus] = useState('Masukkan ADMIN_KEY untuk memuat laporan.');
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeFilter, setActiveFilter] = useState<AdminReportFilter>('all');
  const [busyReportId, setBusyReportId] = useState<EntityId | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminReport | null>(null);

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
    setActionError('');
    try {
      const res = await fetch(`${API_URL}/api/reports/admin`, {
        headers: { 'X-Admin-Key': trimmedKey },
      });
      const { ok, data: json } = await readApiJson(res, isAdminResponse);
      if (!ok) {
        setError(mapAdminApiError(res.status, 'Gagal memuat laporan. Periksa ADMIN_KEY Anda.', json.error));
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
    if (busyReportId != null) return;
    const nextHidden = !rep.is_hidden;
    const trimmedKey = adminKey.trim();
    setBusyReportId(rep.id);
    setActionError('');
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
      } else {
        const json = await readJson(res, isErrorEnvelope).catch((): { error?: string } => ({}));
        setActionError(
          mapAdminApiError(res.status, 'Gagal memperbarui status visibilitas laporan.', json.error),
        );
      }
    } catch {
      setActionError('Gagal memperbarui status visibilitas laporan.');
    } finally {
      setBusyReportId(null);
    }
  }

  async function reopenResolvedReport(rep: AdminReport) {
    if (busyReportId != null) return;
    const trimmedKey = adminKey.trim();
    setBusyReportId(rep.id);
    setActionError('');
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
        setActionError(mapAdminApiError(res.status, 'Gagal membuka kembali laporan.', json.error));
      }
    } catch {
      setActionError('Gagal membuka kembali laporan.');
    } finally {
      setBusyReportId(null);
    }
  }

  async function clearNeedsReview(rep: AdminReport) {
    if (busyReportId != null) return;
    const trimmedKey = adminKey.trim();
    setBusyReportId(rep.id);
    setActionError('');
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
        setActionError(mapAdminApiError(res.status, 'Gagal menghapus tanda tinjauan.', json.error));
      }
    } catch {
      setActionError('Gagal menghapus tanda tinjauan.');
    } finally {
      setBusyReportId(null);
    }
  }

  async function confirmDeleteReport() {
    if (!deleteTarget || busyReportId != null) return;
    const id = deleteTarget.id;
    const trimmedKey = adminKey.trim();
    setBusyReportId(id);
    setActionError('');
    try {
      const res = await fetch(`${API_URL}/api/reports/${id}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Key': trimmedKey },
      });
      if (res.ok) {
        setReports((prev) => prev.filter((r) => r.id !== id));
        setDeleteTarget(null);
        await loadLogs(trimmedKey);
      } else {
        const json = await readJson(res, isErrorEnvelope).catch((): { error?: string } => ({}));
        setActionError(mapAdminApiError(res.status, 'Gagal menghapus laporan.', json.error));
      }
    } catch {
      setActionError('Gagal menghapus laporan.');
    } finally {
      setBusyReportId(null);
    }
  }

  const counts = summarizeAdminModerationQueue(reports);
  const filteredReports = filterAdminReports(reports, activeFilter);

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-5 pb-16 focus:outline-none sm:py-6">
      <div className="mb-3 overflow-hidden rounded-card">
        <OfflineBanner message="Mode offline — panel moderasi membutuhkan koneksi ke server API." />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-control transition-colors hover:border-brand lg:min-h-[38px]"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/tentang"
            className="inline-flex min-h-[44px] items-center rounded-pill border border-border-interactive bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[38px]"
          >
            Tentang &amp; Data
          </Link>
          <span className="rounded-pill bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-on-primary">
            Panel Admin
          </span>
          <ThemeToggle variant="icon" />
        </div>
      </div>

      <Surface as="section" variant="floating" padding="md">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Moderasi Laporan Komunitas
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Kunci admin hanya digunakan di memori sesi halaman ini dan tidak disimpan di browser.
            </p>
          </div>
        </div>

        <form onSubmit={fetchReports} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            aria-label="Admin Key"
            autoComplete="current-password"
            value={adminKey}
            onChange={(e) => setAdminKey(e.target.value)}
            placeholder="Masukkan ADMIN_KEY dari apps/api/.env"
            className="min-h-[44px] flex-1 rounded-control border border-border-interactive bg-card px-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-label focus:border-brand"
          />
          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="min-h-[44px] shrink-0 rounded-control bg-primary px-4 text-sm font-semibold text-on-primary shadow-control transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? 'Memuat...' : 'Muat Laporan'}
          </button>
        </form>

        {status && (
          <p role="status" aria-live="polite" className="mt-2.5 text-xs font-medium text-muted-foreground">
            {status}
          </p>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-3 rounded-control border border-destructive/30 bg-status-danger-bg px-3.5 py-2 text-xs font-semibold text-status-danger-fg"
          >
            {actionError}
          </div>
        )}

        {/* Real summary & view filter chips when moderation queue is loaded */}
        {hasLoaded && reports.length > 0 && (
          <div className="mt-4 space-y-2.5 border-t border-border pt-3.5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-control border border-border bg-subtle px-3 py-2">
                <div className="text-[11px] font-medium text-label">Total dimuat</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-foreground">
                  {counts.total}
                </div>
              </div>
              <div className="rounded-control border border-border bg-subtle px-3 py-2">
                <div className="text-[11px] font-medium text-label">Perlu ditinjau</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-status-warning-fg">
                  {counts.needsReview}
                </div>
              </div>
              <div className="rounded-control border border-border bg-subtle px-3 py-2">
                <div className="text-[11px] font-medium text-label">Disembunyikan</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-foreground">
                  {counts.hidden}
                </div>
              </div>
              <div className="rounded-control border border-border bg-subtle px-3 py-2">
                <div className="text-[11px] font-medium text-label">Dikonfirmasi normal</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-status-success-fg">
                  {counts.resolved}
                </div>
              </div>
            </div>

            <div role="group" aria-label="Filter daftar moderasi" className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${counts.total})` },
                  { id: 'needs_review', label: `Perlu ditinjau (${counts.needsReview})` },
                  { id: 'hidden', label: `Disembunyikan (${counts.hidden})` },
                  { id: 'resolved', label: `Normal (${counts.resolved})` },
                ] as const
              ).map((opt) => (
                <Chip
                  key={opt.id}
                  selected={activeFilter === opt.id}
                  onClick={() => setActiveFilter(opt.id)}
                >
                  {opt.label}
                </Chip>
              ))}
            </div>
          </div>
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
          ) : hasLoaded && filteredReports.length === 0 ? (
            <EmptyState
              title="Tidak ada laporan pada filter ini"
              description="Ubah filter tampilan untuk melihat laporan moderasi lainnya."
              actionLabel="Tampilkan semua"
              onAction={() => setActiveFilter('all')}
            />
          ) : (
            <ul aria-label="Daftar laporan moderasi" className="space-y-2.5">
              {filteredReports.map((rep) => {
                const statusMeta = getStatusMeta({ severity: rep.severity });
                const isRowBusy = busyReportId === rep.id;
                const accentClass = getReportCategoryAccentClass(rep.category);
                return (
                  <li
                    key={rep.id}
                    className={`rounded-control border p-3.5 text-sm transition-colors ${accentClass} ${
                      rep.is_hidden
                        ? 'border-brand/50 bg-card'
                        : 'border-border bg-subtle/70'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold tabular-nums text-label">
                            #{rep.id}
                          </span>
                          <span className="min-w-0 break-words font-semibold text-foreground">
                            {rep.stop_name} ({rep.stop_mode.toUpperCase()})
                          </span>
                          {statusMeta && <StatusBadge meta={statusMeta} />}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="font-mono tabular-nums">
                            Upvote: {rep.upvote_count} &middot; Flag: {rep.abuse_flag_count} &middot; Normal: {rep.resolve_count ?? 0}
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
                            <span className="rounded-pill border border-border bg-card px-2 py-0.5 text-[11px] font-bold text-foreground">
                              Disembunyikan{rep.hidden_reason ? ` (${rep.hidden_reason})` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 sm:shrink-0">
                        {rep.needs_review && (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => clearNeedsReview(rep)}
                            className="min-h-[44px] rounded-pill border border-brand bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50 lg:min-h-[34px]"
                          >
                            Tandai sudah ditinjau
                          </button>
                        )}
                        {rep.resolved_at && (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => reopenResolvedReport(rep)}
                            className="min-h-[44px] rounded-pill border border-brand bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50 lg:min-h-[34px]"
                          >
                            Buka lagi
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => toggleHide(rep)}
                          className="min-h-[44px] rounded-pill border border-border-interactive bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-brand disabled:opacity-50 lg:min-h-[34px]"
                        >
                          {rep.is_hidden ? 'Tampilkan' : 'Sembunyikan'}
                        </button>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => setDeleteTarget(rep)}
                          className="min-h-[44px] rounded-pill border border-destructive/50 bg-card px-3 text-xs font-semibold text-destructive transition-colors hover:bg-status-danger-bg disabled:opacity-50 lg:min-h-[34px]"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                    {rep.note && (
                      <p className="mt-2 min-w-0 break-words leading-relaxed text-foreground">
                        {rep.note}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {logs.length > 0 && (
          <section aria-labelledby="moderation-log-heading" className="mt-8 border-t border-border pt-6">
            <h2 id="moderation-log-heading" className="text-base font-bold tracking-tight text-foreground">
              Log Moderasi Terbaru
            </h2>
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
                      <td className="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-muted-foreground">
                        {new Date(entry.created_at).toLocaleString('id-ID')}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold tabular-nums">
                        #{entry.report_id}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono">{entry.action}</td>
                      <td className="whitespace-nowrap px-3 py-2">{entry.actor}</td>
                      <td className="break-words px-3 py-2 text-muted-foreground">
                        {entry.reason || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </Surface>

      <DeleteConfirmDialog
        report={deleteTarget}
        busy={Boolean(deleteTarget && busyReportId === deleteTarget.id)}
        onConfirm={confirmDeleteReport}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  );
}
