'use client';

import type { PlannedRoute } from '../../types/transit';
import { formatRupiah } from '../../lib/transitMeta';

export default function RouteFarePanel({ route }: { route: PlannedRoute }) {
  const jk = route.jaklingko;
  const jkApplied = Boolean(jk?.applied);
  const hasWarnings = Array.isArray(route.warnings) && route.warnings.length > 0;

  if (!jkApplied && !hasWarnings) return null;

  return (
    <div className="mt-3 space-y-2">
      {/* Tarif Integrasi JakLingko */}
      {jkApplied && (
        <div className="rounded-control border border-status-success-fg/20 bg-status-success-bg px-3 py-2 text-[11.5px] text-status-success-fg">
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

      {/* Critical Journey Warnings & Disclosures (always visible, never collapsed) */}
      {hasWarnings && (
        <div
          role="status"
          className="space-y-1.5 rounded-control border border-status-warning-fg/20 bg-status-warning-bg px-3 py-2 text-[11.5px] font-medium text-status-warning-fg"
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
              <span className="min-w-0 break-words leading-snug">{warnMsg}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
