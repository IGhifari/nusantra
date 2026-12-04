'use client';

import { getStatusMeta } from '../../lib/statusStyles';
import { getStopColor, getStopLineLabel } from '../../lib/transitMeta';
import StatusBadge from '../StatusBadge';

export default function StopHeaderCard({ stop, summary }) {
  const summaryMeta = summary
    ? getStatusMeta({ severity: summary.dominant_severity })
    : null;

  return (
    <section className="rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: getStopColor(stop) }}
            >
              {stop.mode === 'transjakarta' ? 'TRANSJAKARTA' : stop.mode.toUpperCase()}
            </span>
            {stop.code && (
              <span className="text-xs font-semibold text-label">{stop.code}</span>
            )}
            <span className="text-xs text-muted-foreground">· {getStopLineLabel(stop)}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">{stop.name}</h1>
          <p className="mt-1 text-xs text-label">
            Koordinat: {Number(stop.latitude).toFixed(6)}, {Number(stop.longitude).toFixed(6)}
          </p>
        </div>
        {summary && summaryMeta && (
          <StatusBadge
            meta={summaryMeta}
            suffix={` · ${summary.recent_count} laporan (${summary.window_minutes} mnt)`}
            className="px-3 py-1.5 text-xs"
          />
        )}
      </div>
      {stop.metadata?.bus_transit && (
        <p className="mt-2.5 text-xs font-medium text-muted-foreground">
          Transit bus: {stop.metadata.bus_transit}
        </p>
      )}
      {stop.metadata?.notes && (
        <p className="mt-1 text-xs text-label">{stop.metadata.notes}</p>
      )}
    </section>
  );
}
