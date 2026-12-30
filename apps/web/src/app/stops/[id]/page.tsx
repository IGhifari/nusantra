'use client';
import type { EntityId } from '../../../types/transit';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import OfflineBanner from '../../../components/OfflineBanner';
import ThemeToggle from '../../../components/ThemeToggle';
import ReportSheet from '../../../components/ReportSheet';
import ToastStack from '../../../components/ToastStack';
import { ErrorState, SkeletonStopDetail } from '../../../components/StateFeedback';
import StopHeaderCard from '../../../components/stop/StopHeaderCard';
import ReportList from '../../../components/stop/ReportList';
import FlagConfirmDialog from '../../../components/stop/FlagConfirmDialog';
import { Surface } from '../../../components/ui';
import { useStopDetail } from '../../../hooks/useStopDetail';
import { useNowTick } from '../../../hooks/useNowTick';
import { extractStopMetadataFacts } from '../../../lib/mapPresentation';
import { copyTextToClipboard } from '../../../lib/routePlanHelpers';
import { getShortModeBadge } from '../../../lib/transitMeta';

export default function StopDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const nowMs = useNowTick(60_000);

  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [flagTargetId, setFlagTargetId] = useState<EntityId | null>(null);
  const [flagBusy, setFlagBusy] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (shareTimerRef.current !== null) {
        clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
    };
  }, []);

  const {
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
    reload,
    handleReportSubmitted,
    upvoteReport,
    flagReport,
    resolveReport,
    cancelReport,
  } = useStopDetail(id);

  async function handleConfirmFlag() {
    if (flagTargetId == null) return;
    setFlagBusy(true);
    try {
      await flagReport(flagTargetId);
      setFlagTargetId(null);
    } finally {
      setFlagBusy(false);
    }
  }

  async function handleShareStop() {
    if (typeof window === 'undefined') return;
    const copied = await copyTextToClipboard(window.location.href);
    if (!mountedRef.current) return;
    if (shareTimerRef.current !== null) {
      clearTimeout(shareTimerRef.current);
      shareTimerRef.current = null;
    }
    setShareNote(copied ? 'Tautan stasiun disalin' : 'Salin tautan dari bilah alamat browser');
    shareTimerRef.current = setTimeout(() => {
      shareTimerRef.current = null;
      if (mountedRef.current) {
        setShareNote('');
      }
    }, 3500);
  }

  const latestReportAt =
    data && data.reports.length > 0
      ? data.reports.reduce(
          (max, r) => (new Date(r.created_at).getTime() > new Date(max).getTime() ? r.created_at : max),
          data.reports[0].created_at
        )
      : null;

  const metadataFacts = data ? extractStopMetadataFacts(data.stop) : [];
  const servedRoutes = Array.isArray(data?.routes) ? data.routes : [];
  const isNotFound = /not found|tidak ditemukan|invalid stop/i.test(error);

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-5 pb-20 focus:outline-none sm:py-6">
      <div className="mb-3 overflow-hidden rounded-card">
        <OfflineBanner message="Mode offline — laporan komunitas langsung tidak tersedia saat offline. Data belum terkonfirmasi terkini." />
      </div>

      {/* Top utility navigation bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-control transition-colors hover:border-brand lg:min-h-[38px]"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[11px] font-bold tracking-wider ${
              wsConnected
                ? 'bg-status-success-bg text-status-success-fg'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-pill ${
                wsConnected ? 'bg-status-success-fg' : 'bg-muted-foreground'
              }`}
            />
            {wsConnected ? 'Pembaruan langsung' : 'Pembaruan berkala'}
          </span>
          {data && (
            <button
              type="button"
              onClick={handleShareStop}
              aria-label="Bagikan tautan perhentian"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[38px]"
            >
              <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              <span>Bagikan</span>
            </button>
          )}
          <ThemeToggle variant="icon" />
        </div>
      </div>

      {shareNote && (
        <p
          role="status"
          aria-live="polite"
          className="mb-3 rounded-control bg-status-success-bg px-3.5 py-2 text-xs font-semibold text-status-success-fg"
        >
          {shareNote}
        </p>
      )}

      {error ? (
        <div className="space-y-3">
          <ErrorState
            title={isNotFound ? 'Stasiun atau halte tidak ditemukan' : 'Gagal memuat detail stasiun/halte'}
            message={
              isNotFound
                ? 'Perhentian yang diminta tidak tersedia di jaringan aktif Nusantra atau ID tidak valid.'
                : error
            }
            onRetry={isNotFound ? undefined : reload}
          />
          {isNotFound && (
            <div className="flex justify-center">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center rounded-pill bg-brand px-4 text-xs font-semibold text-brand-ink transition-colors hover:bg-brand-hover"
              >
                Buka peta &amp; cari perhentian lain
              </Link>
            </div>
          )}
        </div>
      ) : loading && !data ? (
        <SkeletonStopDetail />
      ) : (
        data && (
          <div className="space-y-4">
            <StopHeaderCard
              stop={data.stop}
              summary={data.summary}
              activeCount={data.reports.length}
              latestReportAt={latestReportAt}
              nowMs={nowMs}
              onOpenReport={() => setReportSheetOpen(true)}
            />

            {/* 4. Routes & Verified Service Metadata (rendered only when real API data exists; uses <dl>/<div> so ReportList keeps first <ul>) */}
            {(servedRoutes.length > 0 || metadataFacts.length > 0) && (
              <Surface as="section" variant="default" padding="md" aria-labelledby="stop-service-heading">
                <h2 id="stop-service-heading" className="text-[15px] font-bold tracking-tight text-foreground">
                  Layanan &amp; Koneksi
                </h2>

                {servedRoutes.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {servedRoutes.map((rt) => (
                      <span
                        key={rt.id}
                        className="inline-flex items-center gap-1.5 rounded-control border border-border bg-subtle px-2.5 py-1 text-xs font-semibold text-foreground"
                      >
                        <span className="font-mono text-[10.5px] font-bold text-label">
                          {rt.code || getShortModeBadge(rt.mode)}
                        </span>
                        <span className="break-words">{rt.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {metadataFacts.length > 0 && (
                  <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {metadataFacts.map((fact) => (
                      <div key={fact.label} className="rounded-control bg-subtle px-3 py-2">
                        <dt className="text-[11px] font-medium text-label">{fact.label}</dt>
                        <dd className="mt-0.5 break-words text-[12.5px] font-medium text-foreground">
                          {fact.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </Surface>
            )}

            {/* 5. Community-Reported Conditions */}
            <ReportList
              reports={data.reports}
              nowMs={nowMs}
              resolveThreshold={data.resolve_threshold ?? 2}
              votedIds={votedIds}
              flaggedIds={flaggedIds}
              resolvedIds={resolvedIds}
              ownReportIds={ownReportIds}
              busyActionIds={busyActionIds}
              onUpvote={upvoteReport}
              onRequestFlag={(reportId) => setFlagTargetId(reportId)}
              onResolve={resolveReport}
              onCancelOwn={cancelReport}
              onOpenReport={() => setReportSheetOpen(true)}
            />

            {/* 6. Supporting Location & Source Disclosure */}
            <Surface as="section" variant="subtle" padding="sm" aria-labelledby="stop-meta-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="stop-meta-heading" className="text-xs font-bold tracking-tight text-foreground">
                    Lokasi &amp; Keterangan Data
                  </h2>
                  <p className="mt-0.5 font-mono text-[11.5px] tabular-nums text-muted-foreground">
                    Koordinat: {Number(data.stop.latitude).toFixed(6)}, {Number(data.stop.longitude).toFixed(6)}
                  </p>
                </div>
                <Link
                  href="/tentang"
                  className="inline-flex min-h-[44px] items-center rounded-pill border border-border-interactive bg-card px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[34px]"
                >
                  Sumber data &amp; cakupan
                </Link>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                Data perhentian berasal dari katalog jaringan Nusantra. Laporan kepadatan dan gangguan bersumber dari kontribusi penumpang secara langsung dan kedaluwarsa otomatis.
              </p>
            </Surface>
          </div>
        )
      )}

      <ReportSheet
        isOpen={reportSheetOpen}
        stop={data?.stop || null}
        onClose={() => setReportSheetOpen(false)}
        onSubmitted={(rep) => handleReportSubmitted(rep)}
      />

      <FlagConfirmDialog
        isOpen={flagTargetId != null}
        busy={flagBusy}
        onConfirm={handleConfirmFlag}
        onCancel={() => setFlagTargetId(null)}
      />

      <ToastStack toast={toast} onDismiss={dismissToast} />
    </main>
  );
}
