'use client';

import type { StopHeaderProps } from '../../types/components';


import { getStatusMeta } from '../../lib/statusStyles';
import { formatTimeAgo, getShortModeBadge, getStopColor, getStopLineLabel } from '../../lib/transitMeta';
import StatusBadge from '../StatusBadge';

export default function StopHeaderCard({
  stop,
  summary,
  activeCount = 0,
  latestReportAt = null,
  nowMs,
  onOpenReport,
}: StopHeaderProps) {
  const summaryMeta = summary
    ? getStatusMeta({ severity: summary.dominant_severity })
    : null;
  const lastAt = summary?.latest_at || latestReportAt;

  return (
    <section className="rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: getStopColor(stop) }}
            >
              {stop.mode === 'transjakarta' ? 'TRANSJAKARTA' : getShortModeBadge(stop.mode)}
            </span>
            {stop.code && (
              <span className="font-mono text-xs font-semibold tabular-nums text-label">{stop.code}</span>
            )}
            <span className="text-xs text-muted-foreground">· {getStopLineLabel(stop)}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">{stop.name}</h1>
          <p className="mt-1 font-mono text-xs tabular-nums text-label">
            Koordinat: {Number(stop.latitude).toFixed(6)}, {Number(stop.longitude).toFixed(6)}
          </p>
        </div>

        {onOpenReport && (
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill bg-primary px-4 text-xs font-semibold text-on-primary shadow-control transition-opacity hover:opacity-90"
          >
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Laporkan kondisi</span>
          </button>
        )}
      </div>

      {/* Ringkasan status halte di atas daftar laporan */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-control bg-muted px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {summary && summaryMeta ? (
            <StatusBadge meta={summaryMeta} />
          ) : (
            <span className="inline-flex items-center gap-1 rounded-pill bg-card px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
              BELUM ADA LAPORAN
            </span>
          )}
          <span className="text-xs font-semibold text-foreground">
            {activeCount > 0 ? `${activeCount} laporan aktif` : 'Belum ada laporan aktif'}
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {lastAt ? `Laporan terakhir ${formatTimeAgo(lastAt, nowMs)}` : 'Pantauan komunitas aktif'}
        </span>
      </div>

      {stop.metadata?.bus_transit && (
        <p className="mt-3 text-xs font-medium text-muted-foreground">
          Transit bus: {stop.metadata.bus_transit}
        </p>
      )}
      {stop.metadata?.notes && (
        <p className="mt-1 text-xs text-label">{stop.metadata.notes}</p>
      )}
    </section>
  );
}
