'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import OfflineBanner from '../../../components/OfflineBanner';
import ThemeToggle from '../../../components/ThemeToggle';
import { ErrorState, SkeletonStopDetail } from '../../../components/StateFeedback';
import StopHeaderCard from '../../../components/stop/StopHeaderCard';
import ReportForm from '../../../components/stop/ReportForm';
import ReportList from '../../../components/stop/ReportList';
import { useStopDetail } from '../../../hooks/useStopDetail';

export default function StopDetailPage() {
  const params = useParams();
  const id = params?.id;

  const {
    data,
    loading,
    error,
    wsConnected,
    submitting,
    feedback,
    feedbackTone,
    votedIds,
    flaggedIds,
    reload,
    submitReport,
    upvoteReport,
    flagReport,
  } = useStopDetail(id);

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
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
                ? 'bg-accent-lime text-on-accent-lime'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {wsConnected ? 'LIVE WEBSOCKET' : 'POLLING OTOMATIS'}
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
            <StopHeaderCard stop={data.stop} summary={data.summary} />
            <ReportForm
              submitting={submitting}
              feedback={feedback}
              feedbackTone={feedbackTone}
              onSubmit={submitReport}
            />
            <ReportList
              reports={data.reports}
              votedIds={votedIds}
              flaggedIds={flaggedIds}
              onUpvote={upvoteReport}
              onFlag={flagReport}
            />
          </div>
        )
      )}
    </main>
  );
}
