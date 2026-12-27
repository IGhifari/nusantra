'use client';

import Link from 'next/link';
import type { StopHeaderProps } from '../../types/components';

import { getStatusMeta } from '../../lib/statusStyles';
import {
  buildStopPlannerHref,
  resolveStopRegionLabel,
} from '../../lib/mapPresentation';
import { formatTimeAgo, getShortModeBadge, getStopColor, getStopLineLabel } from '../../lib/transitMeta';
import StatusBadge from '../StatusBadge';
import { Badge, Surface } from '../ui';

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
  const regionLabel = resolveStopRegionLabel(stop.region_code);
  const fromHref = buildStopPlannerHref(stop.id, 'from');
  const toHref = buildStopPlannerHref(stop.id, 'to');

  return (
    <Surface as="section" variant="floating" padding="md" aria-label="Ringkasan perhentian">
      <div className="space-y-4">
        {/* 1. Identity & Transport Mode (stacks cleanly on <640px so 320px stop names never break mid-word) */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: getStopColor(stop) }}
              >
                {stop.mode === 'transjakarta' ? 'TRANSJAKARTA' : getShortModeBadge(stop.mode)}
              </span>
              {stop.code && (
                <span className="rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-foreground">
                  {stop.code}
                </span>
              )}
              {regionLabel && (
                <span className="rounded-pill border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {regionLabel}
                </span>
              )}
            </div>

            <h1 className="mt-2 break-words text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-[26px]">
              {stop.name}
            </h1>
            <p className="mt-1 break-words text-[13px] font-medium text-muted-foreground">
              {getStopLineLabel(stop)}
            </p>
          </div>

          {onOpenReport && (
            <button
              type="button"
              onClick={onOpenReport}
              className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-pill bg-primary px-4 text-xs font-semibold text-on-primary shadow-control transition-opacity hover:opacity-90 sm:w-auto"
            >
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>Laporkan kondisi</span>
            </button>
          )}
        </div>

        {/* 2. Live Community Status Summary (neutral zero-report disclosure) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-muted/80 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {summary && summaryMeta ? (
              <StatusBadge meta={summaryMeta} />
            ) : (
              <Badge variant="neutral">BELUM ADA LAPORAN</Badge>
            )}
            <span className="text-xs font-semibold text-foreground">
              {activeCount > 0 ? (
                <>
                  <span className="font-mono tabular-nums">{activeCount}</span> laporan aktif
                </>
              ) : (
                'Belum ada laporan aktif'
              )}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {lastAt
              ? `Laporan terakhir ${formatTimeAgo(lastAt, nowMs)}`
              : 'Belum ada laporan 30 mnt terakhir (bukan jaminan kondisi lengang)'}
          </span>
        </div>

        {/* 3. Main Passenger Actions (deep-link into existing planner) */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Link
            href={fromHref}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[38px]"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-brand" />
            <span>Rencanakan dari sini</span>
          </Link>
          <Link
            href={toHref}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-border-interactive bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[38px]"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-pill border-[2px] border-brand" />
            <span>Rencanakan ke sini</span>
          </Link>
        </div>
      </div>
    </Surface>
  );
}
