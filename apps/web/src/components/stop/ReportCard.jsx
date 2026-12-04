'use client';

import { getSeverityLabel, getStatusMeta } from '../../lib/statusStyles';
import { formatTimeAgo } from '../../lib/transitMeta';
import StatusBadge from '../StatusBadge';

export default function ReportCard({ report, hasVoted, hasFlagged, onUpvote, onFlag }) {
  const statusMeta = getStatusMeta({ severity: report.severity });

  return (
    <li className="rounded-control bg-muted p-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {statusMeta ? (
            <StatusBadge meta={statusMeta} />
          ) : (
            <span className="font-semibold text-foreground">
              {getSeverityLabel(report.severity)}
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {getSeverityLabel(report.category)} · {formatTimeAgo(report.created_at)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={hasVoted}
            onClick={() => onUpvote(report.id)}
            aria-label={`Dukung laporan ini (${report.upvote_count} upvote)`}
            className="min-h-[44px] rounded-pill border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary disabled:opacity-50 lg:min-h-[36px]"
          >
            Upvote ({report.upvote_count})
          </button>
          <button
            type="button"
            disabled={hasFlagged}
            onClick={() => onFlag(report.id)}
            aria-label={hasFlagged ? 'Laporan sudah ditandai' : 'Tandai laporan sebagai penyalahgunaan'}
            className="min-h-[44px] rounded-pill border border-border bg-card px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50 lg:min-h-[36px]"
          >
            {hasFlagged ? 'Dilaporkan' : 'Laporkan'}
          </button>
        </div>
      </div>
      {report.note && <p className="mt-2 text-foreground">{report.note}</p>}
    </li>
  );
}
