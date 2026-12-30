'use client';

import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { ReportListProps } from '../../types/components';

import { useMemo, useRef, useState } from 'react';
import { getRovingTabIndex, resolveRovingIndex } from '../../lib/rovingFocus';
import ReportCard from './ReportCard';
import { EmptyState } from '../StateFeedback';

const REPORT_SORT_OPTIONS = [
  { id: 'newest', label: 'Terbaru' },
  { id: 'upvoted', label: 'Paling didukung' },
] as const;

export default function ReportList({
  reports,
  nowMs,
  resolveThreshold = 2,
  votedIds,
  flaggedIds,
  resolvedIds,
  ownReportIds,
  busyActionIds,
  onUpvote,
  onRequestFlag,
  onResolve,
  onCancelOwn,
  onOpenReport,
}: ReportListProps) {
  // Default 'newest': commuters primarily need the most recent condition at the platform right now
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'upvoted'
  const sortRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeSortIndex = REPORT_SORT_OPTIONS.findIndex((opt) => opt.id === sortBy);

  function handleSortKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIdx = resolveRovingIndex(index, REPORT_SORT_OPTIONS.length, e.key, 'radiogroup');
    if (nextIdx === null) return;
    e.preventDefault();
    setSortBy(REPORT_SORT_OPTIONS[nextIdx].id);
    sortRefs.current[nextIdx]?.focus();
  }

  const sortedReports = useMemo(() => {
    const copy = [...reports];
    if (sortBy === 'upvoted') {
      copy.sort(
        (a, b) =>
          (b.upvote_count || 0) - (a.upvote_count || 0) ||
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    } else {
      copy.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    return copy;
  }, [reports, sortBy]);

  return (
    <section
      aria-labelledby="active-reports-heading"
      className="rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="active-reports-heading" className="text-base font-bold tracking-tight text-foreground">
            Laporan Komunitas Aktif ({reports.length})
          </h2>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
            Kontribusi penumpang secara langsung, bukan pengumuman resmi operator.
          </p>
        </div>

        {reports.length > 1 && (
          <div
            role="radiogroup"
            aria-label="Urutan daftar laporan"
            className="inline-flex rounded-pill border border-border bg-subtle p-0.5"
          >
            {REPORT_SORT_OPTIONS.map((opt, idx) => (
              <button
                key={opt.id}
                ref={(el) => {
                  sortRefs.current[idx] = el;
                }}
                type="button"
                role="radio"
                aria-checked={sortBy === opt.id}
                tabIndex={getRovingTabIndex(idx, activeSortIndex)}
                onClick={() => setSortBy(opt.id)}
                onKeyDown={(e) => handleSortKeyDown(e, idx)}
                className={`min-h-[44px] rounded-pill px-3 text-[11px] font-semibold transition-colors lg:min-h-[36px] ${
                  sortBy === opt.id
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {sortedReports.length === 0 ? (
        <div className="mt-3.5">
          <EmptyState
            title="Belum ada laporan aktif"
            description="Kondisi stasiun/halte ini belum dilaporkan penumpang — ketiadaan laporan tidak berarti situasi sepi. Bagikan informasi kepadatan atau gangguan untuk membantu penumpang lain."
            actionLabel="Jadilah yang pertama melapor"
            onAction={onOpenReport}
          />
        </div>
      ) : (
        <ul aria-label="Daftar laporan komunitas aktif" className="mt-3.5 space-y-2.5">
          {sortedReports.map((rep) => {
            const numId = Number(rep.id);
            return (
              <ReportCard
                key={rep.id}
                report={rep}
                nowMs={nowMs}
                resolveThreshold={resolveThreshold}
                hasVoted={votedIds.has(numId)}
                hasFlagged={flaggedIds.has(numId)}
                hasResolved={resolvedIds.has(numId)}
                isOwnReport={ownReportIds.has(numId)}
                isBusy={busyActionIds.has(numId)}
                onUpvote={onUpvote}
                onRequestFlag={onRequestFlag}
                onResolve={onResolve}
                onCancelOwn={onCancelOwn}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}
