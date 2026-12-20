'use client';

import type { PlannedRoute } from '../../types/transit';
import { formatRupiah } from '../../lib/transitMeta';

export default function RouteFarePanel({ route }: { route: PlannedRoute }) {
  const jk = route.jaklingko;
  const jkApplied = Boolean(jk?.applied);

  return (
    <>
      {/* Tarif Integrasi JakLingko */}
      {jkApplied && (
        <div className="mt-3 rounded-control border border-border bg-status-success-bg px-3 py-2 text-[11.5px] text-status-success-fg">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <svg
                aria-hidden="true"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Tarif Integrasi JakLingko</span>
            </span>
            {jk.savings_idr > 0 && (
              <span className="rounded-pill bg-card px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-foreground">
                Hemat {formatRupiah(jk.savings_idr)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-snug">
            Berlaku dengan aplikasi JakLingko atau KUE teraktivasi di reader JakLingko (batas maks.{' '}
            <span className="font-mono tabular-nums">{jk.max_duration_minutes || 180}</span> menit).
          </p>
        </div>
      )}

      {/* Peringatan jam operasional / layanan terakhir / jam perkiraan */}
      {Array.isArray(route.warnings) && route.warnings.length > 0 && (
        <div
          role="status"
          className="mt-3 space-y-1.5 rounded-control border border-border bg-status-warning-bg px-3 py-2 text-[11.5px] font-medium text-status-warning-fg"
        >
          {route.warnings.map((warnMsg, wIdx) => (
            <div key={wIdx} className="flex items-start gap-1.5">
              <svg
                aria-hidden="true"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mt-0.5 shrink-0"
              >
                <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <span>{warnMsg}</span>
            </div>
          ))}
        </div>
      )}

      {/* 4-column wayfinding metrics grid with tabular numerals */}
      <div className="mt-3.5 grid grid-cols-4 gap-2 border-b border-border pb-3.5">
        <div>
          <div className="text-[11px] font-medium text-label">Durasi</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold tabular-nums text-foreground">
            ~{route.total_est_minutes} mnt
          </div>
          {route.est_arrival_local && (
            <div className="text-[10px] text-label">
              Tiba ~{route.est_arrival_local} {route.arrival_zone_label || 'WIB'}
            </div>
          )}
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Tarif</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[12px] font-bold tabular-nums text-foreground">
            <span>{formatRupiah(route.total_est_fare_idr)}</span>
            {jkApplied &&
              route.normal_est_fare_idr != null &&
              route.total_est_fare_idr != null &&
              route.normal_est_fare_idr > route.total_est_fare_idr && (
                <span
                  className="text-[11px] font-normal text-label line-through"
                  aria-label={`Tarif normal ${formatRupiah(route.normal_est_fare_idr)}`}
                >
                  {formatRupiah(route.normal_est_fare_idr)}
                </span>
              )}
            {route.fare_estimated && !route.fare_unavailable && route.total_est_fare_idr != null && (
              <span className="whitespace-nowrap rounded border border-border bg-subtle px-1.5 py-0.5 font-sans text-[10.5px] font-bold text-foreground">
                perkiraan
              </span>
            )}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Jarak</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold tabular-nums text-foreground">
            {route.total_distance_km} km
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Transit</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold tabular-nums text-foreground">
            {route.transfer_count === 0 ? 'Langsung' : `${route.transfer_count} kali`}
          </div>
        </div>
      </div>
    </>
  );
}
