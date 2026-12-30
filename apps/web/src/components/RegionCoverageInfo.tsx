'use client';

import { useState } from 'react';
import type { CoverageClass, Region } from '@transit/shared';
import { summarizeRegionalCoverage } from '../lib/plannerFilters';

const labels: Record<CoverageClass, string> = {
  broader_network: 'Jaringan luas',
  partial_network: 'Cakupan parsial',
  limited_corridor: 'Koridor terbatas',
  unavailable: 'Belum tersedia',
};

export function RegionCoverageInfo({ regions, ready, origin }: {
  regions: Region[];
  ready: boolean;
  origin?: string;
}) {
  const [selected, setSelected] = useState<string>();
  const region = regions.find((r) => r.code === (selected ?? origin)) ?? regions[0];
  const coverage = region?.coverage;
  const summary = summarizeRegionalCoverage(regions);

  return (
    <details
      className="rounded-control border border-border bg-subtle px-3 text-xs leading-relaxed text-foreground"
      data-testid="region-coverage"
    >
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 py-2.5 font-semibold focus-visible:outline-brand">
        <span>Cakupan wilayah</span>
        {ready && region && coverage && (
          <span className="truncate text-[11px] font-medium text-muted-foreground">
            {region.name} &middot; {labels[coverage.classification]}
          </span>
        )}
      </summary>
      {!ready ? (
        <p className="pb-3">Memuat cakupan…</p>
      ) : !region ? (
        <p className="pb-3">Data cakupan tidak dapat dimuat.</p>
      ) : (
        <div className="space-y-2 pb-3">
          {summary.registeredCount > 0 && (
            <p className="text-[11px] text-muted-foreground">
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {summary.registeredCount}
              </span>{' '}
              wilayah terdaftar &middot;{' '}
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {summary.modeledServiceCount}
              </span>{' '}
              dengan layanan rute
              {summary.unavailableCount > 0 ? (
                <>
                  {' '}
                  &middot;{' '}
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {summary.unavailableCount}
                  </span>{' '}
                  belum tersedia
                </>
              ) : null}
              . Cakupan bervariasi per wilayah dan belum mencakup seluruh jaringan nasional.
            </p>
          )}
          <select
            aria-label="Lihat cakupan wilayah"
            value={region.code}
            onChange={(event) => setSelected(event.target.value)}
            className="min-h-11 w-full rounded-control border border-border-interactive bg-card px-2.5 text-sm text-foreground focus-visible:outline-brand"
          >
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
          <div role="status" className="space-y-1">
            {coverage ? (
              <>
                <strong>{labels[coverage.classification]}</strong>
                <p>
                  {coverage.served_active_routes} rute melayani wilayah ini.{' '}
                  {region.active_stops_count} perhentian aktif.
                </p>
                {coverage.classification === 'unavailable' ? (
                  <p>
                    Rute belum tersedia.
                    {region.active_stops_count > 0 && ' Perhentian tetap dapat dicari.'}
                  </p>
                ) : (
                  <p>Arah, sambungan, dan jadwal bergantung pada perjalanan.</p>
                )}
                {coverage.inactive_owned_routes > 0 && (
                  <p>{coverage.inactive_owned_routes} rute lokal tidak aktif.</p>
                )}
              </>
            ) : (
              'Informasi cakupan belum tersedia.'
            )}
          </div>
        </div>
      )}
    </details>
  );
}
