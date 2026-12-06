'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { getStatusMeta } from '../lib/statusStyles';
import {
  formatRupiah,
  getStopColor,
  getStopLineLabel,
  getStopPopupModeLabel,
} from '../lib/transitMeta';
import StatusBadge from './StatusBadge';
import { useFocusTrap } from '../hooks/useFocusTrap';

export default function SummaryCard({
  activeRegion,
  activeRoute,
  planResult,
  activeRouteModes,
  selectedStop,
  counts,
  wsLive,
  firstPreset,
  isCurrentFavorite = false,
  shareFeedback = '',
  onToggleFavorite,
  onShareRoute,
  onReportStop,
  onTryFirstPreset,
  onClearSelectedStop,
}) {
  const regionCode = activeRegion?.code || 'jabodetabek';
  const regionName = activeRegion?.name || 'Jabodetabek';
  const selectedStopMeta = selectedStop ? getStatusMeta(selectedStop.live_status) : null;
  const mobileSheetRef = useRef(null);

  // Mobile modal bottom sheet captures focus and closes with Escape when a stop is selected
  useFocusTrap(
    mobileSheetRef,
    Boolean(selectedStop && typeof window !== 'undefined' && window.innerWidth < 1024),
    onClearSelectedStop
  );

  return (
    <>
      {/* Mobile selected-stop bottom sheet dialog (focus-trapped & Escape-dismissible) */}
      {selectedStop && (
        <div
          className="fixed inset-x-0 bottom-0 z-[500] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Ringkasan ${selectedStop.name}`}
        >
          <div
            ref={mobileSheetRef}
            tabIndex={-1}
            className="rounded-card border border-border bg-card p-4 shadow-float outline-none"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="rounded-pill px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white"
                    style={{ backgroundColor: getStopColor(selectedStop) }}
                  >
                    {getStopPopupModeLabel(selectedStop)}
                  </span>
                  {selectedStopMeta && <StatusBadge meta={selectedStopMeta} />}
                </div>
                <h2 className="mt-1.5 truncate text-[15px] font-bold tracking-tight text-foreground">
                  {selectedStop.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {getStopLineLabel(selectedStop)}
                  {selectedStop.code ? ` · ${selectedStop.code}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClearSelectedStop}
                aria-label="Tutup ringkasan stasiun"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-border bg-muted text-foreground"
              >
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
                {selectedStop.live_status?.report_count
                  ? `${selectedStop.live_status.report_count} laporan aktif`
                  : 'Kondisi normal · 0 laporan'}
              </span>
              <div className="flex items-center gap-2">
                {onReportStop && (
                  <button
                    type="button"
                    onClick={() => onReportStop(selectedStop)}
                    className="inline-flex min-h-[44px] items-center rounded-pill bg-primary px-4 text-xs font-semibold text-on-primary"
                  >
                    Laporkan kondisi
                  </button>
                )}
                <Link
                  href={`/stops/${selectedStop.id}`}
                  className="inline-flex min-h-[44px] items-center rounded-pill border border-border bg-card px-3.5 text-xs font-semibold text-foreground"
                >
                  Detail
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Desktop floating bottom-right summary card over the map */}
      <section
        aria-label="Ringkasan rute atau perhentian aktif"
        className="pointer-events-auto fixed bottom-4 left-[468px] right-4 z-[450] hidden rounded-card border border-border bg-card px-5 py-4 shadow-float lg:block"
      >
        {activeRoute && planResult ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                  {planResult.origin?.name} &rarr; {planResult.destination?.name}
                </h2>
                <span className="shrink-0 rounded-pill bg-primary px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-on-primary">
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
                    <span className="shrink-0 rounded-pill bg-accent-lavender px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-on-accent-lavender">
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
                        ? 'border-primary bg-accent-lime text-on-accent-lime'
                        : 'border-border bg-card text-foreground hover:border-primary'
                    }`}
                  >
                    {isCurrentFavorite ? 'Tersimpan' : 'Favorit'}
                  </button>
                )}
                {onShareRoute && (
                  <button
                    type="button"
                    onClick={onShareRoute}
                    className="rounded-pill border border-border bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-primary"
                  >
                    Bagikan
                  </button>
                )}
                {planResult.origin && onReportStop && (
                  <button
                    type="button"
                    onClick={() => onReportStop(planResult.origin)}
                    className="rounded-pill bg-primary px-3.5 py-1.5 text-[12px] font-semibold text-on-primary transition hover:opacity-90"
                  >
                    Laporkan kondisi
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-4 border-t border-border pt-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-label">Asal</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-foreground">
                  {planResult.origin?.name}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-label">Tujuan</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-foreground">
                  {planResult.destination?.name}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-label">Rangkaian Moda</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-foreground">
                  {activeRouteModes}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Jarak</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {activeRoute.total_distance_km} km
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Estimasi Tarif</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                  <span>{formatRupiah(activeRoute.total_est_fare_idr)}</span>
                  {activeRoute.jaklingko?.applied && activeRoute.jaklingko.savings_idr > 0 && (
                    <span className="rounded-pill bg-status-success-bg px-1.5 py-0.5 text-[10.5px] font-bold text-status-success-fg">
                      Hemat {formatRupiah(activeRoute.jaklingko.savings_idr)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : selectedStop ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                  {selectedStop.name}
                </h2>
                <span
                  className="shrink-0 rounded-pill px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white"
                  style={{ backgroundColor: getStopColor(selectedStop) }}
                >
                  {getStopPopupModeLabel(selectedStop)}
                </span>
                {selectedStopMeta && <StatusBadge meta={selectedStopMeta} />}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={onClearSelectedStop}
                  aria-label="Tutup ringkasan stasiun"
                  className="rounded-pill border border-border bg-card px-3 py-1.5 text-[12px] font-medium text-muted-foreground transition hover:border-primary hover:text-foreground"
                >
                  Tutup
                </button>
                {onReportStop && (
                  <button
                    type="button"
                    onClick={() => onReportStop(selectedStop)}
                    className="rounded-pill bg-primary px-3.5 py-1.5 text-[12px] font-semibold text-on-primary transition hover:opacity-90"
                  >
                    Laporkan kondisi
                  </button>
                )}
                <Link
                  href={`/stops/${selectedStop.id}`}
                  className="rounded-pill border border-border bg-card px-3.5 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-primary"
                >
                  Detail
                </Link>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-4 border-t border-border pt-3">
              <div>
                <div className="text-[11px] font-medium text-label">Kode</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {selectedStop.code || '-'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Moda</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {getStopLineLabel(selectedStop)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Status Live</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {selectedStopMeta ? selectedStopMeta.label : 'Normal'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Laporan Aktif</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {selectedStop.live_status?.report_count || 0} laporan
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Koordinat</div>
                <div className="mt-0.5 truncate text-[12px] font-semibold text-foreground">
                  {Number(selectedStop.latitude).toFixed(4)}, {Number(selectedStop.longitude).toFixed(4)}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-foreground">
                  Jaringan Transit {regionName}
                </h2>
                <span className="shrink-0 rounded-pill bg-primary px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-on-primary">
                  {wsLive ? 'LIVE FEED' : 'SIAP'}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href="/tentang"
                  className="rounded-pill border border-border bg-card px-3.5 py-1.5 text-[12px] font-semibold text-muted-foreground transition hover:border-primary hover:text-foreground"
                >
                  Tentang &amp; Data
                </Link>
                {firstPreset && (
                  <button
                    type="button"
                    onClick={() => onTryFirstPreset(firstPreset)}
                    className="rounded-pill border border-border bg-card px-3.5 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-primary"
                  >
                    Coba Rute Populer
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-4 border-t border-border pt-3">
              {regionCode === 'jabodetabek' ? (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-label">KRL &amp; KA Lokal</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.krl} KRL · {counts.ka_lokal || 0} KA Lokal
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-label">MRT &amp; LRT</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.mrt} MRT · {counts.lrt} LRT
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-label">TJ, Bus &amp; MJT</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.tj} TJ · {counts.bus_bodetabek || 0} Bus · {counts.mjt || 0} MJT
                    </div>
                  </div>
                </>
              ) : regionCode === 'diy_solo' ? (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-label">KRL Jogja–Palur</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.krl_diy || 0} stasiun
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-label">KA Bandara YIA</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.ka_yia || 0} stasiun
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-label">Halte Trans Jogja</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.trans_jogja || 0} halte
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <div className="text-[11px] font-medium text-label">Commuter Line</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.ka_lokal || 0} stasiun
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-label">Metro Jabar Trans</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.mjt || 0} halte
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-label">Total Perhentian</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                      {counts.total || 0} titik
                    </div>
                  </div>
                </>
              )}
              <div>
                <div className="text-[11px] font-medium text-label">Titik Dilaporkan</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {counts.reported} titik aktif
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-label">Status Feed</div>
                <div className="mt-0.5 text-[12.5px] font-semibold text-foreground">
                  {wsLive ? 'WebSocket Aktif' : 'Polling'}
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}
