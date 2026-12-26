'use client';

import type { LegStop, TransferLeg } from '../../types/transit';

export interface TransferLegRowProps {
  leg: TransferLeg;
  onReportStop?: (stop: LegStop) => void;
}

export default function TransferLegRow({ leg, onReportStop }: TransferLegRowProps) {
  return (
    <div className="rounded-control border border-dashed border-border bg-subtle px-3 py-2 text-[12px] text-muted-foreground">
      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-foreground">
        <span>
          Jalan kaki <span className="font-mono tabular-nums">~{leg.est_minutes} mnt</span>
          {leg.walk_distance_m ? (
            <span className="font-mono tabular-nums"> · {leg.walk_distance_m} m</span>
          ) : (
            ''
          )}
        </span>
        {leg.transfer_uncertain && (
          <span className="rounded-pill bg-status-warning-bg px-1.5 py-0.5 text-[10.5px] font-bold text-status-warning-fg">
            Jarak perkiraan
          </span>
        )}
      </div>
      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
        <span className="min-w-0 break-words">
          {leg.from_stop.name} &rarr; {leg.to_stop.name}
        </span>
        {onReportStop && (
          <button
            type="button"
            onClick={() => onReportStop(leg.to_stop)}
            aria-label={`Lapor kondisi di ${leg.to_stop.name}`}
            className="min-h-11 min-w-11 text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground lg:min-h-8"
          >
            Lapor
          </button>
        )}
      </div>
    </div>
  );
}
