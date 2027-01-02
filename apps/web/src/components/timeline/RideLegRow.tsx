'use client';

import type { MouseEvent as ReactMouseEvent } from 'react';
import { useId } from 'react';
import type { LegStop, RideLeg } from '../../types/transit';
import { formatLegModeName, formatRupiah } from '../../lib/transitMeta';

export function formatRideLegFareLabel(leg: Pick<RideLeg, 'mode' | 'est_fare_idr'>): string {
  if (leg.est_fare_idr === null || leg.est_fare_idr === undefined) {
    return 'Tarif belum tersedia';
  }
  if (leg.est_fare_idr === 0) {
    if (leg.mode === 'krl') return 'Terintegrasi (transit KRL)';
    if (leg.mode === 'lrt') return 'Terintegrasi (transit LRT)';
    if (leg.mode === 'bus_bodetabek') return 'Rp0 (gratis)';
    if (leg.mode === 'whoosh') return 'Rp0 (gratis pemegang tiket Whoosh)';
    if (leg.mode === 'mjt') return 'Rp0 (integrasi MJT 120 mnt)';
    if (leg.mode === 'trans_metro_dewata') return 'Rp0 (integrasi Bali 180 mnt)';
    if (leg.mode === 'trans_sarbagita') return 'Rp0 (TS1 gratis / integrasi Bali)';
    if (leg.mode === 'transjakarta') return 'Gratis (transit BRT)';
    return 'Rp0 (gratis)';
  }
  return formatRupiah(leg.est_fare_idr);
}

export interface RideLegRowProps {
  leg: RideLeg;
  legColor?: string;
  legAccent?: string;
  isFinalLeg?: boolean;
  isExpanded: boolean;
  onToggleExpanded: (e: ReactMouseEvent) => void;
  onReportStop?: (stop: LegStop) => void;
}

export default function RideLegRow({
  leg,
  legColor,
  legAccent,
  isFinalLeg = false,
  isExpanded,
  onToggleExpanded,
  onReportStop,
}: RideLegRowProps) {
  const intermediate = (leg.stops || []).slice(1, -1);
  const stopsListId = useId();

  return (
    <div className="min-w-0 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {leg.from_stop.code && (
            <span className="shrink-0 rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-foreground">
              {leg.from_stop.code}
            </span>
          )}
          <span className="min-w-0 break-words font-semibold text-foreground">{leg.from_stop.name}</span>
        </div>
        {onReportStop && (
          <button
            type="button"
            onClick={() =>
              onReportStop({
                ...leg.from_stop,
                mode: leg.from_stop.mode || leg.mode,
              })
            }
            aria-label={`Lapor kondisi di ${leg.from_stop.name}`}
            className="min-h-11 min-w-11 text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground lg:min-h-8"
          >
            Lapor
          </button>
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground">
        <span
          className="rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white"
          style={{ backgroundColor: legColor }}
        >
          {formatLegModeName(leg)}
        </span>
        {leg.trip_code && (
          <span className="rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-foreground">
            {leg.trip_code}
          </span>
        )}
        <span className="font-mono tabular-nums">tunggu ~{leg.est_wait_minutes} mnt</span>
        <span className="font-mono tabular-nums">&middot; jalan ~{leg.est_ride_minutes} mnt</span>
        <span className="font-mono font-semibold tabular-nums text-foreground">
          &middot; {formatRideLegFareLabel(leg)}
        </span>
        {leg.hours_assumed && (
          <span className="rounded-pill bg-status-warning-bg px-1.5 py-0.5 text-[10.5px] font-bold text-status-warning-fg">
            Jam perkiraan
          </span>
        )}
        {!leg.geometry_source && (
          <span
            title="Garis putus-putus pada peta menghubungkan antarhalte (geometri koridor resmi belum tersedia)"
            className="rounded-pill border border-border bg-subtle px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground"
          >
            Jalur peta perkiraan
          </span>
        )}
      </div>

      {leg.service_warning && (
        <p className="mt-1 break-words text-[11px] font-medium text-status-warning-fg">{leg.service_warning}</p>
      )}

      {leg.route_name && (
        <p className="mt-0.5 break-words text-[11px] text-muted-foreground">{leg.route_name}</p>
      )}

      {intermediate.length > 0 && (
        <div className="mt-1">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={stopsListId}
            onClick={onToggleExpanded}
            className="inline-flex min-h-[44px] items-center text-[11px] font-medium text-muted-foreground underline decoration-label underline-offset-2 hover:text-foreground lg:min-h-[34px]"
          >
            {isExpanded ? (
              'Sembunyikan perhentian'
            ) : (
              <span>
                Lewati <span className="font-mono tabular-nums">{leg.stop_count}</span> perhentian (
                <span className="font-mono tabular-nums">{leg.distance_km}</span> km)
              </span>
            )}
          </button>
          {isExpanded && (
            <ul id={stopsListId} className="mt-1 space-y-0.5 border-l border-border pl-2.5 text-[11px] text-muted-foreground">
              {intermediate.map((st) => (
                <li key={st.id} className="flex min-w-0 items-center gap-1.5">
                  {st.code && (
                    <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-label">
                      {st.code}
                    </span>
                  )}
                  <span className="min-w-0 break-words">{st.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="relative mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <span
          aria-hidden="true"
          className={`absolute -left-[23px] top-1.5 h-3.5 w-3.5 rounded-pill border-[2.5px] ${
            isFinalLeg ? 'border-card ring-2 ring-brand/40' : 'bg-card'
          }`}
          style={isFinalLeg ? { backgroundColor: legAccent } : { borderColor: legAccent }}
        />
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {leg.to_stop.code && (
            <span className="shrink-0 rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-foreground">
              {leg.to_stop.code}
            </span>
          )}
          <span className="min-w-0 break-words font-semibold text-foreground">Turun di {leg.to_stop.name}</span>
        </div>
        {onReportStop && (
          <button
            type="button"
            onClick={() =>
              onReportStop({
                ...leg.to_stop,
                mode: leg.to_stop.mode || leg.mode,
              })
            }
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
