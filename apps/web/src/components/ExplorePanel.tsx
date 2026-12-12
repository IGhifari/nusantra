'use client';

import type { ExplorePanelProps } from '../types/components';


import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { getStatusMeta } from '../lib/statusStyles';
import {
  getExploreModeFilters,
  getShortModeBadge,
  getStopColor,
  getStopLineLabel,
} from '../lib/transitMeta';
import StatusBadge from './StatusBadge';
import { EmptyState, ErrorState, SkeletonCardList } from './StateFeedback';

const PAGE_SIZE = 40;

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
}: ExplorePanelProps) {
  const modeFilters = getExploreModeFilters(availableModes);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const filterKeyRef = useRef(`${query}|${modeFilter}|${onlyReported}`);

  useEffect(() => {
    const nextKey = `${query}|${modeFilter}|${onlyReported}`;
    if (filterKeyRef.current === nextKey) return;
    filterKeyRef.current = nextKey;
    setVisibleCount(PAGE_SIZE);
  }, [query, modeFilter, onlyReported]);

  const visibleStops = stops.slice(0, visibleCount);
  const hasMore = stops.length > visibleCount;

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
          className="min-h-[44px] flex-1 rounded-control border border-transparent bg-muted px-3.5 text-[13.5px] text-foreground outline-none placeholder:text-label focus:border-brand focus:bg-card"
        />
        <button
          type="button"
          onClick={onNearby}
          className="min-h-[44px] rounded-control bg-brand px-3.5 text-[12.5px] font-semibold text-brand-ink transition-colors hover:bg-brand-hover"
        >
          Terdekat
        </button>
      </div>

      {/* Filter pills */}
      <div role="group" aria-label="Filter moda dan laporan" className="tc-scroll flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1">
        {modeFilters.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={modeFilter === m.id}
            onClick={() => onModeFilterChange(m.id)}
            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-pill px-3 py-1 text-[11.5px] font-semibold transition-colors lg:min-h-[36px] ${
              modeFilter === m.id
                ? 'bg-brand text-brand-ink'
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
          className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-pill px-3 py-1 text-[11.5px] font-semibold transition-colors lg:min-h-[36px] ${
            onlyReported
              ? 'bg-brand text-brand-ink'
              : 'bg-subtle text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          Laporan (<span className="font-mono tabular-nums">{reportedCount}</span>)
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
        <>
          <ul className="space-y-2">
            {visibleStops.map((stop) => {
            const isSelected = selectedStop?.id === stop.id;
            const statusMeta = getStatusMeta(stop.live_status);

            return (
              <li
                key={stop.id}
                className={`transition-colors ${
                  isSelected
                    ? 'rounded-card border-[1.5px] border-brand bg-card p-3.5 shadow-control'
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
                      <span>{getStopLineLabel(stop)}</span>
                      {stop.code && (
                        <span className="font-mono font-semibold tabular-nums"> · {stop.code}</span>
                      )}
                      {typeof stop.distance_m === 'number' && (
                        <span className="font-mono tabular-nums"> · {stop.distance_m} m</span>
                      )}
                    </div>
                  </div>
                  {statusMeta ? (
                    <StatusBadge meta={statusMeta} />
                  ) : (
                    <span
                      className="shrink-0 whitespace-nowrap rounded-[5px] px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wide text-white"
                      style={{ backgroundColor: getStopColor(stop) }}
                    >
                      {getShortModeBadge(stop.mode)}
                    </span>
                  )}
                </button>

                {isSelected && (
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
                    <span className="text-[11.5px] text-muted-foreground">
                      {stop.live_status ? (
                        <>
                          <span className="font-mono font-bold tabular-nums text-foreground">
                            {stop.live_status.report_count}
                          </span>{' '}
                          laporan aktif
                        </>
                      ) : (
                        'Belum ada laporan terbaru'
                      )}
                    </span>
                    <Link
                      href={`/stops/${stop.id}`}
                      className="inline-flex min-h-[44px] items-center rounded-pill bg-brand px-3.5 py-1 text-[11.5px] font-semibold text-brand-ink transition-colors hover:bg-brand-hover lg:min-h-[36px]"
                    >
                      Detail &amp; Lapor
                    </Link>
                  </div>
                )}
              </li>
            );
            })}
          </ul>
          {hasMore && (
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              className="mt-3 min-h-[44px] w-full rounded-control border border-border bg-subtle px-3.5 text-[12.5px] font-semibold text-foreground transition-colors hover:border-primary lg:min-h-[38px]"
            >
              Muat lebih banyak ({stops.length - visibleCount} lagi)
            </button>
          )}
        </>
      )}
    </div>
  );
}
