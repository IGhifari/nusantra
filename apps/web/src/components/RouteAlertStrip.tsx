'use client';
import type { RouteAlert } from '../types/components';

import Link from 'next/link';
import { getStatusMeta } from '../lib/statusStyles';
import { StatusIcon } from './StatusBadge';

export default function RouteAlertStrip({
  alert,
  canReplan = false,
  replanning = false,
  onReplan,
  onDismiss,
}: {
  alert: RouteAlert | null;
  canReplan?: boolean;
  replanning?: boolean;
  onReplan?: () => void;
  onDismiss: () => void;
}) {
  if (!alert) return null;
  const meta = getStatusMeta({ severity: alert.severity });

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-status-danger-bg px-4 py-2 text-xs text-status-danger-fg"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <StatusIcon icon={meta?.icon || 'alert'} size={14} />
        <p className="min-w-0 break-words font-semibold leading-snug">
          {alert.count > 1
            ? `${alert.count} laporan gangguan di rute Anda (${alert.stopName})`
            : `${meta?.label || 'GANGGUAN'} di ${alert.stopName}`}
          <span className="ml-1.5 font-normal opacity-85">· laporan komunitas</span>
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {canReplan && onReplan && (
          <button
            type="button"
            onClick={onReplan}
            disabled={replanning}
            aria-busy={replanning}
            className="inline-flex min-h-[44px] items-center rounded-pill bg-status-danger-fg px-3 py-0.5 text-[11px] font-bold text-status-danger-bg transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-70 lg:min-h-[30px]"
          >
            {replanning ? 'Mencari alternatif...' : 'Cari alternatif'}
          </button>
        )}
        {alert.stopId && (
          <Link
            href={`/stops/${alert.stopId}`}
            className="inline-flex min-h-[44px] items-center rounded-pill border border-current/40 px-2.5 py-0.5 text-[11px] font-bold hover:opacity-80 lg:min-h-[30px]"
          >
            Lihat halte
          </Link>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup peringatan rute"
          className="flex h-11 w-11 items-center justify-center rounded-pill hover:bg-black/10 lg:h-7 lg:w-7"
        >
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
