'use client';

import type { ExplorePanelProps } from '../types/components';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { getStatusMeta } from '../lib/statusStyles';
import {
  formatStopDistance,
  hasStopInterchangeMetadata,
  resolveStopRegionLabel,
} from '../lib/mapPresentation';
import {
  getExploreModeFilters,
  getShortModeBadge,
  getStopColor,
  getStopLineLabel,
} from '../lib/transitMeta';
import StatusBadge from './StatusBadge';
import { EmptyState, ErrorState, SkeletonCardList } from './StateFeedback';
import { Button, Chip, TextField } from './ui';

const PAGE_SIZE = 40;

export default function ExplorePanel({
  availableModes,
  regions,
  searchInputRef,
  query,
  modeFilter,
  onlyReported,
  reportedCount,
  status,
  stops,
  loading,
  nearbyLoading = false,
  error,
  selectedStop,
  onQueryChange,
  onModeFilterChange,
  onToggleOnlyReported,
  onNearby,
  onSelectStop,
  onSetAsOrigin,
  onSetAsDestination,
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
  const hasActiveFilter =
    query.trim().length > 0 || modeFilter !== 'all' || onlyReported;

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <TextField
          ref={searchInputRef}
          type="search"
          aria-label="Cari stasiun atau halte"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Cari stasiun atau halte..."
          className="flex-1"
        />
        <Button
          variant="primary"
          onClick={onNearby}
          disabled={nearbyLoading}
          loading={nearbyLoading}
          className="shrink-0 px-3.5 text-[12.5px]"
        >
          Terdekat
        </Button>
      </div>

      {/* Filter pills */}
      <div
        role="group"
        aria-label="Filter moda dan laporan"
        className="tc-scroll flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1"
      >
        {modeFilters.map((m) => (
          <Chip
            key={m.id}
            selected={modeFilter === m.id}
            onClick={() => onModeFilterChange(m.id)}
          >
            {m.label}
          </Chip>
        ))}
        <Chip selected={onlyReported} onClick={onToggleOnlyReported}>
          Laporan (<span className="font-mono tabular-nums">{reportedCount}</span>)
        </Chip>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" aria-live="polite" className="min-w-0 text-[11.5px] text-label">
          {status}
        </p>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[32px] shrink-0 rounded-pill border border-border-interactive bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-brand"
          >
            Reset filter
          </button>
        )}
      </div>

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
          <ul className="space-y-2" aria-label="Daftar stasiun dan halte">
            {visibleStops.map((stop) => {
              const isSelected = selectedStop?.id === stop.id;
              const statusMeta = getStatusMeta(stop.live_status);
              const regionLabel = resolveStopRegionLabel(stop.region_code, regions);
              const distanceLabel = formatStopDistance(stop.distance_m);
              const hasInterchange = hasStopInterchangeMetadata(stop);

              return (
                <li
                  key={stop.id}
                  className={`transition-colors ${
                    isSelected
                      ? 'rounded-card border-[1.5px] border-brand bg-card p-3.5 shadow-control'
                      : 'rounded-control border border-border bg-muted/70 hover:border-border-interactive hover:bg-subtle'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectStop(stop)}
                    className={`flex min-h-[44px] w-full items-start justify-between gap-2.5 text-left ${
                      isSelected ? '' : 'px-3.5 py-2.5'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-words text-[13.5px] font-semibold leading-snug tracking-tight text-foreground">
                          {stop.name}
                        </span>
                        {stop.code && (
                          <span className="shrink-0 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-muted-foreground">
                            {stop.code}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span className="min-w-0 truncate">{getStopLineLabel(stop)}</span>
                        {regionLabel && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="shrink-0">{regionLabel}</span>
                          </>
                        )}
                        {distanceLabel && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="shrink-0 font-mono font-semibold tabular-nums text-accent-selected">
                              {distanceLabel}
                            </span>
                          </>
                        )}
                        {hasInterchange && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="shrink-0 font-medium text-foreground">Transit</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className="whitespace-nowrap rounded-[5px] px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wide text-white"
                        style={{ backgroundColor: getStopColor(stop) }}
                      >
                        {getShortModeBadge(stop.mode)}
                      </span>
                      {statusMeta && <StatusBadge meta={statusMeta} />}
                    </div>
                  </button>

                  {isSelected && (
                    <div className="mt-3 space-y-2.5 border-t border-border pt-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                        <span>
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
                        {stop.metadata?.bus_transit && (
                          <span className="truncate text-[11px] text-muted-foreground">
                            Transit: {stop.metadata.bus_transit}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {onSetAsOrigin && (
                          <button
                            type="button"
                            onClick={() => onSetAsOrigin(stop)}
                            className="inline-flex min-h-[44px] items-center rounded-pill border border-border-interactive bg-card px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[34px]"
                          >
                            Jadikan asal
                          </button>
                        )}
                        {onSetAsDestination && (
                          <button
                            type="button"
                            onClick={() => onSetAsDestination(stop)}
                            className="inline-flex min-h-[44px] items-center rounded-pill border border-border-interactive bg-card px-3 text-[11.5px] font-semibold text-foreground transition-colors hover:border-brand lg:min-h-[34px]"
                          >
                            Jadikan tujuan
                          </button>
                        )}
                        <Link
                          href={`/stops/${stop.id}`}
                          className="ml-auto inline-flex min-h-[44px] items-center rounded-pill bg-brand px-3.5 py-1 text-[11.5px] font-semibold text-brand-ink transition-colors hover:bg-brand-hover lg:min-h-[34px]"
                        >
                          Detail &amp; Lapor
                        </Link>
                      </div>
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
              className="mt-3 min-h-[44px] w-full rounded-control border border-border-interactive bg-subtle px-3.5 text-[12.5px] font-semibold text-foreground transition-colors hover:border-primary lg:min-h-[38px]"
            >
              Muat lebih banyak ({stops.length - visibleCount} lagi)
            </button>
          )}
        </>
      )}
    </div>
  );
}
