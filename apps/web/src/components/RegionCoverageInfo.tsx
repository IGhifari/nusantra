import { useState } from 'react';
import type { CoverageClass, Region } from '@transit/shared';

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
  const region = regions.find(r => r.code === (selected ?? origin)) ?? regions[0];
  const coverage = region?.coverage;
  return (
    <details className="my-2 rounded-control border border-border bg-subtle px-3 text-xs leading-relaxed text-foreground" data-testid="region-coverage">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-brand">Cakupan wilayah</summary>
      {!ready ? <p>Memuat cakupan…</p> : !region ? <p>Data cakupan tidak dapat dimuat.</p> : (
        <>
          <select aria-label="Lihat cakupan wilayah" value={region.code}
            onChange={event => setSelected(event.target.value)}
            className="mb-2 min-h-11 w-full rounded-control border border-border bg-card px-2 text-sm focus-visible:outline-brand">
            {regions.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
          </select>
          <div role="status" className="space-y-1 pb-3">
            {coverage ? (
              <>
                <strong>{labels[coverage.classification]}</strong>
                <p>{coverage.served_active_routes} rute melayani wilayah ini. {region.active_stops_count} perhentian aktif.</p>
                {coverage.classification === 'unavailable'
                  ? <p>Rute belum tersedia.{region.active_stops_count > 0 && ' Perhentian tetap dapat dicari.'}</p>
                  : <p>Arah, sambungan, dan jadwal bergantung pada perjalanan.</p>}
                {coverage.inactive_owned_routes > 0 && <p>{coverage.inactive_owned_routes} rute lokal tidak aktif.</p>}
              </>
            ) : 'Informasi cakupan belum tersedia.'}
          </div>
        </>
      )}
    </details>
  );
}
