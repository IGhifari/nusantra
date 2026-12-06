'use client';

import Link from 'next/link';
import { getStatusMeta } from '../lib/statusStyles';
import {
  getExploreModeFilters,
  getShortModeBadge,
  getStopColor,
  getStopLineLabel,
} from '../lib/transitMeta';
import StatusBadge from './StatusBadge';
import { EmptyState, ErrorState, SkeletonCardList } from './StateFeedback';

export default function ExplorePanel({
  availableModes,
  searchInputRef,
  query,
  modeFilter,
  onlyReported,
  reportedCount,
  status,
  stops,
  loading,
  error,
  selectedStop,
  onQueryChange,
  onModeFilterChange,
  onToggleOnlyReported,
  onNearby,
  onSelectStop,
  onRetry,
  onResetFilters,
}) {
  const modeFilters = getExploreModeFilters(availableModes);

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          ref={searchInputRef}
          type="search"
          aria-label="Cari stasiun atau halte"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Cari stasiun atau halte..."
          className="min-h-[44px] flex-1 rounded-control border border-transparent bg-muted px-3.5 text-[13.5px] text-foreground outline-none placeholder:text-label focus:border-primary focus:bg-card"
        />
        <button
          type="button"
          onClick={onNearby}
          className="min-h-[44px] rounded-control bg-primary px-3.5 text-[12.5px] font-semibold text-on-primary transition-opacity hover:opacity-90"
        >
          Terdekat
        </button>
      </div>

      {/* Filter pills */}
      <div role="group" aria-label="Filter moda dan laporan" className="flex flex-wrap gap-1.5">
        {modeFilters.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={modeFilter === m.id}
            onClick={() => onModeFilterChange(m.id)}
            className={`min-h-[44px] rounded-pill px-3 py-1 text-[11.5px] font-semibold transition-colors lg:min-h-[36px] ${
              modeFilter === m.id
                ? 'bg-primary text-on-primary'
                : 'bg-subtle text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            {m.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={onlyReported}
          onClick={onToggleOnlyReported}
          className={`min-h-[44px] rounded-pill px-3 py-1 text-[11.5px] font-semibold transition-colors lg:min-h-[36px] ${
            onlyReported
              ? 'bg-accent-lime text-on-accent-lime'
              : 'bg-subtle text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          Laporan ({reportedCount})
        </button>
      </div>

      <p role="status" aria-live="polite" className="text-[11.5px] text-label">
        {status}
      </p>

      {error ? (
        <ErrorState
          title="Gagal memuat daftar perhentian"
          message={error}
          onRetry={onRetry}
        />
      ) : loading ? (
        <SkeletonCardList count={5} />
      ) : stops.length === 0 ? (
        <EmptyState
          title={onlyReported ? 'Belum ada laporan aktif' : 'Tidak ada stasiun atau halte ditemukan'}
          description={
            onlyReported
              ? 'Saat ini belum ada laporan kepadatan atau gangguan aktif. Anda dapat membuka halaman stasiun untuk mengirim laporan baru.'
              : 'Coba ubah kata kunci pencarian atau reset filter moda.'
          }
          actionLabel="Tampilkan semua perhentian"
          onAction={onResetFilters}
        />
      ) : (
        <ul className="space-y-2">
          {stops.map((stop) => {
            const isSelected = selectedStop?.id === stop.id;
            const statusMeta = getStatusMeta(stop.live_status);

            return (
              <li
                key={stop.id}
                className={`transition-colors ${
                  isSelected
                    ? 'rounded-card border-[1.5px] border-primary bg-card p-3.5 shadow-control'
                    : 'rounded-control bg-muted hover:bg-subtle hover:ring-1 hover:ring-border'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectStop(stop)}
                  className={`flex min-h-[44px] w-full items-start justify-between gap-2 text-left ${
                    isSelected ? '' : 'px-3.5 py-3'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                      {stop.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {getStopLineLabel(stop)}
                      {stop.code ? ` · ${stop.code}` : ''}
                      {typeof stop.distance_m === 'number' ? ` · ${stop.distance_m} m` : ''}
                    </div>
                  </div>
                  {statusMeta ? (
                    <StatusBadge meta={statusMeta} />
                  ) : (
                    <span
                      className="shrink-0 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white"
                      style={{ backgroundColor: getStopColor(stop) }}
                    >
                      {getShortModeBadge(stop.mode)}
                    </span>
                  )}
                </button>

                {isSelected && (
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
                    <span className="text-[11.5px] text-muted-foreground">
                      {stop.live_status
                        ? `${stop.live_status.report_count} laporan aktif`
                        : 'Belum ada laporan terbaru'}
                    </span>
                    <Link
                      href={`/stops/${stop.id}`}
                      className="inline-flex min-h-[44px] items-center rounded-pill bg-primary px-3.5 py-1 text-[11.5px] font-semibold text-on-primary transition-opacity hover:opacity-90 lg:min-h-[36px]"
                    >
                      Detail &amp; Lapor
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
