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
    <details className="my-2 text-sm text-foreground" data-testid="region-coverage">
      <summary className="cursor-pointer py-1 font-medium">Cakupan wilayah</summary>
      {!ready ? <p>Memuat cakupan…</p> : !region ? <p>Data cakupan tidak dapat dimuat.</p> : (
        <>
          <select aria-label="Lihat cakupan wilayah" value={region.code}
            onChange={event => setSelected(event.target.value)}
            className="my-2 w-full rounded-md border border-border bg-card p-2">
            {regions.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
          </select>
          <div role="status">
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
