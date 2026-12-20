'use client';

import type { LegStop, TransferLeg } from '../../types/transit';

export interface TransferLegRowProps {
  leg: TransferLeg;
  onReportStop?: (stop: LegStop) => void;
}

export default function TransferLegRow({ leg, onReportStop }: TransferLegRowProps) {
  return (
    <div className="rounded-control border border-dashed border-border bg-subtle px-3 py-2 text-[12px] text-muted-foreground">
      <div className="font-semibold text-foreground">
        Jalan kaki <span className="font-mono tabular-nums">~{leg.est_minutes} mnt</span>
        {leg.walk_distance_m ? (
          <span className="font-mono tabular-nums"> · {leg.walk_distance_m} m</span>
        ) : (
          ''
        )}
      </div>
      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
        <span>
          {leg.from_stop.name} &rarr; {leg.to_stop.name}
        </span>
        {onReportStop && (
          <button
            type="button"
            onClick={() => onReportStop(leg.to_stop)}
            className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-brand"
          >
            Lapor kondisi
          </button>
        )}
      </div>
    </div>
  );
}
