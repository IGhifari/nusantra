'use client';
import type { EntityId } from '../../../types/transit';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import OfflineBanner from '../../../components/OfflineBanner';
import ThemeToggle from '../../../components/ThemeToggle';
import ReportSheet from '../../../components/ReportSheet';
import ToastStack from '../../../components/ToastStack';
import { ErrorState, SkeletonStopDetail } from '../../../components/StateFeedback';
import StopHeaderCard from '../../../components/stop/StopHeaderCard';
import ReportList from '../../../components/stop/ReportList';
import FlagConfirmDialog from '../../../components/stop/FlagConfirmDialog';
import { useStopDetail } from '../../../hooks/useStopDetail';
import { useNowTick } from '../../../hooks/useNowTick';

export default function StopDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const nowMs = useNowTick(60_000);

  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [flagTargetId, setFlagTargetId] = useState<EntityId | null>(null);
  const [flagBusy, setFlagBusy] = useState(false);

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

  const latestReportAt =
    data && data.reports.length > 0
      ? data.reports.reduce(
          (max, r) => (new Date(r.created_at).getTime() > new Date(max).getTime() ? r.created_at : max),
          data.reports[0].created_at
        )
      : null;

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-6 pb-20 focus:outline-none">
      <div className="mb-3 overflow-hidden rounded-card">
        <OfflineBanner message="Mode offline — laporan komunitas langsung tidak tersedia saat offline." />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-control transition hover:border-primary lg:min-h-[36px]"
        >
          &larr; Kembali ke Peta &amp; Rute
        </Link>
        <div className="flex items-center gap-2">
          <span
            role="status"
            className={`rounded-pill px-2.5 py-1 text-[11px] font-bold tracking-wider ${
              wsConnected
                ? 'bg-status-success-bg text-status-success-fg'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {wsConnected ? 'Pembaruan langsung' : 'Pembaruan berkala'}
          </span>
          <ThemeToggle variant="icon" />
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Gagal memuat detail stasiun/halte"
          message={error}
          onRetry={reload}
        />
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
