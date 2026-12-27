'use client';

import type { ReportCardProps } from '../../types/components';

import { useEffect, useState } from 'react';
import { getSeverityLabel, getStatusMeta } from '../../lib/statusStyles';
import {
  formatReportClock,
  getReportCategoryAccentClass,
} from '../../lib/communityPresentation';
import { formatExpiryRemaining, formatTimeAgo, isReportAging } from '../../lib/transitMeta';
import StatusBadge from '../StatusBadge';

const CANCEL_WINDOW_MS = 30_000;

export default function ReportCard({
  report,
  nowMs,
  resolveThreshold = 2,
  hasVoted,
  hasFlagged,
  hasResolved,
  isOwnReport,
  isBusy,
  onUpvote,
  onRequestFlag,
  onResolve,
  onCancelOwn,
}: ReportCardProps) {
  const statusMeta = getStatusMeta({ severity: report.severity });
  const aging = isReportAging(report, nowMs);
  const expiryText = formatExpiryRemaining(report.expires_at, nowMs);
  const clockText = formatReportClock(report.created_at);
  const resolveCount = Number(report.resolve_count || 0);
  const accentClass = getReportCategoryAccentClass(report.category);

  // Live 1s countdown only while this own report is inside the 30s cancel window
  const [cancelLeftSec, setCancelLeftSec] = useState(() => {
    if (!isOwnReport || !report.created_at) return 0;
    return Math.max(
      0,
      Math.ceil((new Date(report.created_at).getTime() + CANCEL_WINDOW_MS - Date.now()) / 1000)
    );
  });

  useEffect(() => {
    if (!isOwnReport || cancelLeftSec <= 0) return;
    const timer = setInterval(() => {
      const left = Math.max(
        0,
        Math.ceil((new Date(report.created_at).getTime() + CANCEL_WINDOW_MS - Date.now()) / 1000)
      );
      setCancelLeftSec(left);
    }, 1000);
    return () => clearInterval(timer);
  }, [isOwnReport, report.created_at, cancelLeftSec]);

  return (
    <li
      className={`rounded-control border p-3.5 text-sm transition-colors ${accentClass} ${
        aging
          ? 'border-border/70 bg-muted/60 opacity-90'
          : 'border-border bg-subtle/70'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {statusMeta ? (
              <StatusBadge meta={statusMeta} />
            ) : (
              <span className="font-semibold text-foreground">
                {getSeverityLabel(report.severity)}
              </span>
            )}
            <span className="text-xs font-medium text-muted-foreground">
              {getSeverityLabel(report.category)} &middot; {formatTimeAgo(report.created_at, nowMs)}
              {clockText ? (
                <span className="font-mono tabular-nums"> ({clockText})</span>
              ) : null}
            </span>
            {aging && (
              <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Sudah lama</span>
              </span>
            )}
            {resolveCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-status-success-bg px-2 py-0.5 text-[11px] font-semibold text-status-success-fg">
                <span className="font-mono tabular-nums">
                  {resolveCount}/{resolveThreshold}
                </span>
                <span>konfirmasi normal</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-label">
            <span>Laporan penumpang</span>
            {expiryText && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-mono tabular-nums">{expiryText}</span>
              </>
            )}
          </div>
        </div>

        {isOwnReport && cancelLeftSec > 0 && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onCancelOwn(report.id)}
            className="min-h-[44px] shrink-0 rounded-pill border border-destructive/50 bg-card px-3 font-mono text-xs font-semibold tabular-nums text-destructive transition-colors hover:bg-status-danger-bg disabled:opacity-50 lg:min-h-[34px]"
          >
            Batalkan ({cancelLeftSec} dtk)
          </button>
        )}
      </div>

      {report.note && (
        <p className="mt-2.5 min-w-0 break-words leading-relaxed text-foreground">
          {report.note}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
        <button
          type="button"
          disabled={hasVoted}
          aria-pressed={hasVoted}
          onClick={() => onUpvote(report.id)}
          aria-label={
            hasVoted
              ? `Sudah kamu dukung (${report.upvote_count} dukungan)`
              : `Dukung laporan ini (${report.upvote_count} dukungan)`
          }
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border px-3 text-xs font-semibold transition-colors lg:min-h-[34px] ${
            hasVoted
              ? 'border-brand bg-brand text-brand-ink'
              : 'border-border-interactive bg-card text-foreground hover:border-brand'
          }`}
        >
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill={hasVoted ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
          </svg>
          <span className="tabular-nums">
            {hasVoted ? `Didukung (${report.upvote_count})` : `Dukung (${report.upvote_count})`}
          </span>
        </button>

        <button
          type="button"
          disabled={hasResolved || isBusy}
          aria-pressed={hasResolved}
          onClick={() => onResolve(report.id)}
          aria-label="Konfirmasi bahwa kondisi ini sudah normal kembali"
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border px-3 text-xs font-semibold transition-colors disabled:opacity-60 lg:min-h-[34px] ${
            hasResolved
              ? 'border-brand bg-status-success-bg text-status-success-fg'
              : 'border-border-interactive bg-card text-foreground hover:border-brand'
          }`}
        >
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{hasResolved ? 'Terkonfirmasi normal' : 'Sudah normal'}</span>
        </button>

        <button
          type="button"
          disabled={hasFlagged}
          onClick={() => onRequestFlag(report.id)}
          aria-label={hasFlagged ? 'Laporan sudah ditandai' : 'Laporkan penyalahgunaan'}
          className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-pill border border-border-interactive bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50 lg:min-h-[34px]"
        >
          <span>{hasFlagged ? 'Dilaporkan' : 'Laporkan'}</span>
        </button>
      </div>
    </li>
  );
}
