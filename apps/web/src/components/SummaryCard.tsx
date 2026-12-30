'use client';

import type { SummaryCardProps } from '../types/components';


import Link from 'next/link';
import { useRef } from 'react';
import { getStatusMeta } from '../lib/statusStyles';
import { formatStopDistance, resolveStopRegionLabel } from '../lib/mapPresentation';
import {
  formatRupiah,
  getStopColor,
  getStopLineLabel,
  getStopPopupModeLabel,
} from '../lib/transitMeta';
import StatusBadge from './StatusBadge';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useIsMobileViewport } from '../hooks/useResponsiveViewport';

export default function SummaryCard({
  activeRegion,
  regions,
  activeRoute,
  planResult,
  activeRouteModes,
  selectedStop,
  defaultReportStop = null,
  counts,
  wsLive,
  isCurrentFavorite = false,
  shareFeedback = '',
  onToggleFavorite,
  onShareRoute,
  onReportStop,
  onSetAsOrigin,
  onSetAsDestination,
  onClearSelectedStop,
  suspendMobileFocusTrap = false,
}: SummaryCardProps) {
  const selectedStopMeta = selectedStop ? getStatusMeta(selectedStop.live_status) : null;
  const selectedRegionLabel = selectedStop
    ? resolveStopRegionLabel(selectedStop.region_code, regions)
    : null;
  const selectedDistance = selectedStop ? formatStopDistance(selectedStop.distance_m) : null;
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);

  const corridorCount = Number(activeRegion?.active_routes_count) || 0;
  const stopCount = Number(counts?.total || activeRegion?.active_stops_count) || 0;
  const reportTarget = selectedStop || planResult?.origin || defaultReportStop;

  const isMobileViewport = useIsMobileViewport();
  const mobileDialogOpen = Boolean(selectedStop && isMobileViewport);

  // Mobile modal bottom sheet captures focus and closes with Escape when a stop is selected
  useFocusTrap(
    mobileSheetRef,
    Boolean(mobileDialogOpen && !suspendMobileFocusTrap),
    onClearSelectedStop
  );

  return (
    <>
      {/* Mobile selected-stop bottom sheet dialog (focus-trapped & Escape-dismissible) */}
      {mobileDialogOpen && selectedStop && (
        <div
          className="fixed inset-x-0 bottom-0 z-[500] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Ringkasan ${selectedStop.name}`}
        >
          <div
            ref={mobileSheetRef}
            tabIndex={-1}
            className="rounded-card border border-border-interactive bg-card p-4 shadow-float outline-none"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="rounded-[5px] px-2 py-0.5 text-[11px] font-bold tracking-wide text-white"
                    style={{ backgroundColor: getStopColor(selectedStop) }}
                  >
                    {getStopPopupModeLabel(selectedStop)}
                  </span>
                  {selectedStop.code && (
                    <span className="rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-foreground">
                      {selectedStop.code}
                    </span>
                  )}
                  {selectedDistance && (
                    <span className="rounded-pill bg-accent-selected-bg px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-accent-selected">
                      {selectedDistance}
                    </span>
                  )}
                  {selectedStopMeta && <StatusBadge meta={selectedStopMeta} />}
                </div>
                <h2 className="mt-1.5 break-words text-[16px] font-bold leading-snug tracking-tight text-foreground">
                  {selectedStop.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {getStopLineLabel(selectedStop)}
                  {selectedRegionLabel ? ` · ${selectedRegionLabel}` : ''}
                </p>
                {selectedStop.metadata?.bus_transit && (
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    Transit: {selectedStop.metadata.bus_transit}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClearSelectedStop}
                aria-label="Tutup ringkasan stasiun"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-border-interactive bg-muted text-foreground"
              >
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control bg-subtle px-3 py-2 text-xs">
              <span className="font-medium text-muted-foreground">
                {selectedStop.live_status?.report_count ? (
                  <>
                    <span className="font-mono font-bold tabular-nums text-foreground">
                      {selectedStop.live_status.report_count}
                    </span>{' '}
                    laporan aktif
                  </>
                ) : (
                  'Belum ada laporan aktif'
                )}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-label">
                {Number(selectedStop.latitude).toFixed(4)}, {Number(selectedStop.longitude).toFixed(4)}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {onSetAsOrigin && (
                <button
                  type="button"
                  onClick={() => onSetAsOrigin(selectedStop)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-interactive bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-brand"
                >
                  Jadikan asal
                </button>
              )}
              {onSetAsDestination && (
                <button
                  type="button"
                  onClick={() => onSetAsDestination(selectedStop)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-interactive bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-brand"
                >
                  Jadikan tujuan
                </button>
              )}
            </div>

            <div className="mt-2 flex items-center gap-2">
              {onReportStop && (
                <button
                  type="button"
                  onClick={() => onReportStop(selectedStop)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-pill bg-brand px-4 text-xs font-semibold text-brand-ink hover:bg-brand-hover"
                >
                  Laporkan kondisi
                </button>
              )}
              <Link
                href={`/stops/${selectedStop.id}`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-pill border border-border-interactive bg-card px-4 text-xs font-semibold text-foreground hover:border-brand"
              >
                Detail
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Desktop bottom-right floating status pill (idle) OR compact route/stop card (active) */}
      {activeRoute && planResult ? (
        <section
          aria-label="Ringkasan rute aktif"
          className="pointer-events-auto fixed bottom-4 left-[492px] right-4 z-[450] hidden rounded-card border border-border bg-card px-5 py-3.5 shadow-float lg:block xl:left-[512px]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-[14.5px] font-bold tracking-tight text-foreground">
                {planResult.origin?.name} &rarr; {planResult.destination?.name}
              </h2>
              <span className="shrink-0 rounded-pill bg-brand px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider tabular-nums text-brand-ink">
                ~{activeRoute.total_est_minutes} MNT
              </span>
              {activeRoute.jaklingko?.applied && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-status-success-bg px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-status-success-fg">
                  <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Tarif Integrasi JakLingko</span>
                </span>
              )}
              {activeRoute.fare_estimated &&
                !activeRoute.fare_unavailable &&
                activeRoute.total_est_fare_idr != null && (
                  <span className="shrink-0 rounded-pill border border-border bg-subtle px-2.5 py-0.5 text-[10.5px] font-bold tracking-wider text-foreground">
                    TARIF PERKIRAAN
                  </span>
                )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {shareFeedback && (
                <span role="status" className="text-[11px] font-semibold text-status-success-fg">
                  {shareFeedback}
                </span>
              )}
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-pressed={isCurrentFavorite}
                  className={`rounded-pill border px-3 py-1.5 text-[12px] font-semibold transition ${
                    isCurrentFavorite
                      ? 'border-brand bg-brand text-brand-ink'
                      : 'border-border bg-card text-foreground hover:border-brand'
                  }`}
                >
                  {isCurrentFavorite ? 'Tersimpan' : 'Favorit'}
                </button>
              )}
              {onShareRoute && (
                <button
                  type="button"
                  onClick={onShareRoute}
                  className="rounded-pill border border-border bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-brand"
                >
                  Bagikan
                </button>
              )}
              {planResult.origin && onReportStop && (
                <button
                  type="button"
                  onClick={() => onReportStop(planResult.origin)}
                  className="rounded-pill bg-brand px-3.5 py-1.5 text-[12px] font-semibold text-brand-ink transition hover:bg-brand-hover"
                >
                  Laporkan kondisi
                </button>
              )}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-4 gap-4 border-t border-border pt-2.5">
            <div className="min-w-0 col-span-2">
              <div className="text-[11px] font-medium text-label">Rangkaian Moda</div>
              <div className="mt-0.5 truncate text-[12.5px] font-semibold text-foreground">
                {activeRouteModes}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-label">Jarak</div>
              <div className="mt-0.5 font-mono text-[12.5px] font-bold tabular-nums text-foreground">
                {activeRoute.total_distance_km} km
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-label">Estimasi Tarif</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[12.5px] font-bold tabular-nums text-foreground">
                <span>{formatRupiah(activeRoute.total_est_fare_idr)}</span>
                {activeRoute.jaklingko?.applied && activeRoute.jaklingko.savings_idr > 0 && (
                  <span className="rounded-pill bg-status-success-bg px-1.5 py-0.5 text-[10.5px] font-bold text-status-success-fg">
                    Hemat {formatRupiah(activeRoute.jaklingko.savings_idr)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : selectedStop ? (
        <section
          aria-label="Ringkasan perhentian aktif"
          className="pointer-events-auto fixed bottom-4 left-[492px] right-4 z-[450] hidden rounded-card border border-border-interactive bg-card px-5 py-3.5 shadow-float lg:block xl:left-[512px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {selectedStop.code && (
                <span className="shrink-0 rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-foreground">
                  {selectedStop.code}
                </span>
              )}
              <h2 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                {selectedStop.name}
              </h2>
              <span
                className="shrink-0 rounded-[5px] px-2 py-0.5 text-[10.5px] font-bold tracking-wider text-white"
                style={{ backgroundColor: getStopColor(selectedStop) }}
              >
                {getStopPopupModeLabel(selectedStop)}
              </span>
              {selectedDistance && (
                <span className="shrink-0 rounded-pill bg-accent-selected-bg px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-accent-selected">
                  {selectedDistance}
                </span>
              )}
              {selectedStopMeta && <StatusBadge meta={selectedStopMeta} />}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {onSetAsOrigin && (
                <button
                  type="button"
                  onClick={() => onSetAsOrigin(selectedStop)}
                  className="rounded-pill border border-border-interactive bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-brand"
                >
                  Jadikan asal
                </button>
              )}
              {onSetAsDestination && (
                <button
                  type="button"
                  onClick={() => onSetAsDestination(selectedStop)}
                  className="rounded-pill border border-border-interactive bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-brand"
                >
                  Jadikan tujuan
                </button>
              )}
              {onReportStop && (
                <button
                  type="button"
                  onClick={() => onReportStop(selectedStop)}
                  className="rounded-pill bg-brand px-3.5 py-1.5 text-[12px] font-semibold text-brand-ink transition hover:bg-brand-hover"
                >
                  Laporkan kondisi
                </button>
              )}
              <Link
                href={`/stops/${selectedStop.id}`}
                className="rounded-pill border border-border-interactive bg-card px-3.5 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-brand"
              >
                Detail
              </Link>
              <button
                type="button"
                onClick={onClearSelectedStop}
                aria-label="Tutup ringkasan stasiun"
                className="rounded-pill border border-border-interactive bg-subtle px-3 py-1.5 text-[12px] font-medium text-muted-foreground transition hover:border-brand hover:text-foreground"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-4 gap-4 border-t border-border pt-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-label">Layanan &amp; Wilayah</div>
              <div className="mt-0.5 truncate text-[12.5px] font-semibold text-foreground">
                {getStopLineLabel(selectedStop)}
                {selectedRegionLabel ? ` · ${selectedRegionLabel}` : ''}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-label">Status Live</div>
              <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                {selectedStopMeta ? selectedStopMeta.label : 'Belum ada laporan aktif'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-label">Laporan Aktif</div>
              <div className="mt-0.5 font-mono text-[12.5px] font-bold tabular-nums text-foreground">
                {selectedStop.live_status?.report_count || 0} laporan
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-label">
                {selectedStop.metadata?.bus_transit ? 'Integrasi' : 'Koordinat'}
              </div>
              <div className="mt-0.5 truncate font-mono text-[12px] font-semibold tabular-nums text-foreground">
                {selectedStop.metadata?.bus_transit
                  ? selectedStop.metadata.bus_transit
                  : `${Number(selectedStop.latitude).toFixed(4)}, ${Number(selectedStop.longitude).toFixed(4)}`}
              </div>
            </div>
          </div>
        </section>
      ) : (
        /* Slim floating status pill (idle state) — frees up map canvas */
        <section
          aria-label="Status jaringan transit"
          className="pointer-events-auto fixed bottom-4 right-4 z-[450] hidden items-center gap-2.5 rounded-pill border border-border bg-card py-1.5 pl-3.5 pr-1.5 shadow-float lg:inline-flex"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-foreground">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-pill ${
                wsLive ? 'bg-status-success-fg' : 'bg-muted-foreground'
              }`}
            />
            {wsLive ? 'LIVE' : 'SIAP'}
          </span>
          <span aria-hidden="true" className="text-border">
            &middot;
          </span>
          <span className="text-[12px] font-medium text-muted-foreground">
            <strong className="font-mono font-bold tabular-nums text-foreground">
              {corridorCount}
            </strong>{' '}
            koridor
          </span>
          <span aria-hidden="true" className="text-border">
            &middot;
          </span>
          <span className="text-[12px] font-medium text-muted-foreground">
            <strong className="font-mono font-bold tabular-nums text-foreground">
              {stopCount}
            </strong>{' '}
            halte
          </span>
          {onReportStop && reportTarget && (
            <button
              type="button"
              onClick={() => onReportStop(reportTarget)}
              className="ml-1 inline-flex min-h-[34px] items-center gap-1 rounded-pill bg-brand px-3.5 text-[12px] font-semibold text-brand-ink transition-colors hover:bg-brand-hover"
            >
              <span>Laporkan</span>
            </button>
          )}
        </section>
      )}
    </>
  );
}
