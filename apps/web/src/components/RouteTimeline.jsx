'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  buildModeChain,
  formatLegModeName,
  formatRupiah,
  getShortModeBadge,
  MODE_COLORS,
} from '../lib/transitMeta';

export default function RouteTimeline({
  route,
  index,
  origin,
  destination,
  sortBy = 'fastest',
  isSelected,
  onSelect,
  onReportStop,
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [expandedLegs, setExpandedLegs] = useState({});

  const firstStop = origin || route.legs?.[0]?.from_stop;
  const lastStop = destination || route.legs?.[route.legs.length - 1]?.to_stop;
  const routeTitle =
    firstStop && lastStop
      ? `${firstStop.name} → ${lastStop.name}`
      : `Alternatif ${index + 1}`;
  const modeChain = buildModeChain(route.legs);

  const topLabel =
    sortBy === 'cheapest'
      ? 'TERMURAH'
      : sortBy === 'fewest_transfers'
        ? route.transfer_count === 0
          ? 'LANGSUNG'
          : 'MINIM TRANSIT'
        : 'TERCEPAT';

  const badgeLabel =
    index === 0
      ? topLabel
      : route.transfer_count === 0
        ? 'LANGSUNG'
        : `${route.transfer_count} TRANSIT`;
  const badgeClass =
    index === 0 || route.transfer_count === 0
      ? 'bg-accent-lime text-on-accent-lime'
      : 'bg-accent-lavender text-on-accent-lavender';

  const totalRideMin = (route.legs || [])
    .filter((l) => l.type === 'ride')
    .reduce((acc, l) => acc + (Number(l.est_ride_minutes) || 0), 0);
  const ridePct =
    route.total_est_minutes > 0
      ? Math.min(92, Math.max(35, Math.round((totalRideMin / route.total_est_minutes) * 100)))
      : 65;

  function toggleLeg(legIdx, e) {
    e.stopPropagation();
    setExpandedLegs((prev) => ({ ...prev, [legIdx]: !prev[legIdx] }));
  }

  if (!isSelected) {
    const jkApplied = Boolean(route.jaklingko?.applied);
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={false}
        className="min-h-[44px] w-full rounded-control bg-muted px-3.5 py-3 text-left transition-colors hover:bg-subtle hover:ring-1 hover:ring-border"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold tracking-tight text-foreground">
              {routeTitle}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
              ~{route.total_est_minutes} mnt · {formatRupiah(route.total_est_fare_idr)} · {modeChain}
            </div>
            {jkApplied && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-pill bg-status-success-bg px-2 py-0.5 text-[10.5px] font-bold text-status-success-fg">
                  <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Tarif Integrasi JakLingko</span>
                </span>
                {route.jaklingko.savings_idr > 0 && (
                  <span className="text-[11px] font-semibold text-status-success-fg">
                    Hemat {formatRupiah(route.jaklingko.savings_idr)}
                  </span>
                )}
              </div>
            )}
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>
      </button>
    );
  }

  const jk = route.jaklingko;
  const jkApplied = Boolean(jk?.applied);

  return (
    <article
      aria-label={`Rute aktif: ${routeTitle}`}
      className="rounded-card border-[1.5px] border-primary bg-card p-4 shadow-control"
    >
      <div>
        <div className="truncate text-[14px] font-bold tracking-tight text-foreground">
          {routeTitle}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
          Alternatif #{index + 1} · {modeChain}
        </div>
      </div>

      {/* Centered pill badge + horizontal lime progress bar */}
      <div className="mt-3.5 flex flex-col items-center">
        <span
          className={`whitespace-nowrap rounded-pill px-3 py-0.5 text-[11px] font-bold tracking-wide ${badgeClass}`}
        >
          {badgeLabel}
        </span>
        <div
          aria-hidden="true"
          className="mt-2 h-1.5 w-full overflow-hidden rounded-pill bg-muted"
        >
          <div
            className="h-full rounded-pill bg-accent-lime transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${ridePct}%` }}
          />
        </div>
      </div>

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
              <span className="rounded-pill bg-card px-2 py-0.5 text-[11px] font-bold text-foreground">
                Hemat {formatRupiah(jk.savings_idr)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-snug">
            Berlaku dengan aplikasi JakLingko atau KUE teraktivasi di reader JakLingko (batas maks. {jk.max_duration_minutes || 180} menit).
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

      {/* 4-column metadata grid */}
      <div className="mt-3.5 grid grid-cols-4 gap-2 border-b border-border pb-3.5">
        <div>
          <div className="text-[11px] font-medium text-label">Durasi</div>
          <div className="mt-0.5 text-[12px] font-semibold text-foreground">
            ~{route.total_est_minutes} mnt
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Tarif</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] font-semibold text-foreground">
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
              <span className="whitespace-nowrap rounded bg-accent-lavender px-1.5 py-0.5 text-[11px] font-bold text-on-accent-lavender">
                perkiraan
              </span>
            )}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Jarak</div>
          <div className="mt-0.5 text-[12px] font-semibold text-foreground">
            {route.total_distance_km} km
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Transit</div>
          <div className="mt-0.5 text-[12px] font-semibold text-foreground">
            {route.transfer_count === 0 ? 'Langsung' : `${route.transfer_count} kali`}
          </div>
        </div>
      </div>

      {/* Station quick row */}
      {firstStop && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-[11px] font-bold text-on-primary">
              {firstStop.code || getShortModeBadge(firstStop.mode)}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-label">Keberangkatan</div>
              <div className="truncate text-[12.5px] font-semibold text-foreground">
                {firstStop.name}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={`/stops/${firstStop.id}`}
              title={`Detail & Lapor di ${firstStop.name}`}
              aria-label={`Detail & Lapor di ${firstStop.name}`}
              className="flex h-11 w-11 items-center justify-center rounded-pill border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-foreground lg:h-9 lg:w-9"
            >
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </Link>
            {lastStop && (
              <Link
                href={`/stops/${lastStop.id}`}
                title={`Detail & Lapor di ${lastStop.name}`}
                aria-label={`Detail & Lapor di ${lastStop.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-pill border border-border bg-card text-muted-foreground transition-colors hover:border-primary hover:text-foreground lg:h-9 lg:w-9"
              >
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Collapsible accordion footer */}
      <button
        type="button"
        aria-expanded={detailsOpen}
        onClick={() => setDetailsOpen((v) => !v)}
        className="mt-3 flex min-h-[44px] w-full items-center justify-between border-t border-border pt-2.5 text-left text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground lg:min-h-[36px]"
      >
        <span>Detail perjalanan &amp; perhentian</span>
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform duration-200 motion-reduce:transition-none ${
            detailsOpen ? 'rotate-180' : ''
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {detailsOpen && (
        <div className="mt-2.5 space-y-3 border-t border-border pt-3">
          {route.legs.map((leg, legIdx) => {
            const isWalk = leg.type === 'transfer';
            const isRail =
              !isWalk &&
              (leg.mode === 'krl' ||
                leg.mode === 'mrt' ||
                leg.mode === 'lrt' ||
                leg.mode === 'ka_lokal' ||
                leg.mode === 'whoosh' ||
                leg.mode === 'krl_diy' ||
                leg.mode === 'ka_yia');
            const legColor = isRail
              ? leg.color_hex || MODE_COLORS[leg.mode] || MODE_COLORS.krl
              : leg.mode === 'bus_bodetabek'
                ? MODE_COLORS.bus_bodetabek
                : leg.mode === 'mjt'
                  ? MODE_COLORS.mjt
                  : leg.mode === 'trans_cirebon'
                    ? MODE_COLORS.trans_cirebon
                    : leg.mode === 'damri'
                      ? MODE_COLORS.damri
                      : leg.mode === 'trans_jogja'
                        ? MODE_COLORS.trans_jogja
                        : MODE_COLORS.transjakarta;
            const intermediate = (leg.stops || []).slice(1, -1);
            const isExpanded = !!expandedLegs[legIdx];

            return (
              <div key={legIdx} className="relative pl-5">
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 left-[5px] top-2 w-0.5"
                  style={{
                    backgroundColor: isWalk ? 'transparent' : legColor,
                    borderLeft: isWalk ? '2px dashed var(--color-label)' : undefined,
                  }}
                />
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-1.5 h-3 w-3 rounded-pill border-2 border-card ${
                    isWalk ? 'bg-label' : ''
                  }`}
                  style={!isWalk ? { backgroundColor: legColor } : undefined}
                />

                {isWalk ? (
                  <div className="rounded-control bg-muted px-3 py-2 text-[12px] text-muted-foreground">
                    <div className="font-semibold text-foreground">
                      Jalan kaki ~{leg.est_minutes} mnt
                      {leg.walk_distance_m ? ` · ${leg.walk_distance_m} m` : ''}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
                      <span>
                        {leg.from_stop.name} &rarr; {leg.to_stop.name}
                      </span>
                      {onReportStop && (
                        <button
                          type="button"
                          onClick={() => onReportStop(leg.to_stop)}
                          className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary"
                        >
                          Lapor kondisi
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-foreground">{leg.from_stop.name}</span>
                      {onReportStop && (
                        <button
                          type="button"
                          onClick={() => onReportStop({ ...leg.from_stop, mode: leg.from_stop.mode || leg.mode })}
                          className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary"
                        >
                          Lapor kondisi
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                      <span
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: legColor }}
                      >
                        {formatLegModeName(leg)}
                      </span>
                      <span>tunggu ~{leg.est_wait_minutes} mnt</span>
                      <span>· jalan ~{leg.est_ride_minutes} mnt</span>
                      <span className="font-semibold text-foreground">
                        ·{' '}
                        {leg.est_fare_idr === null || leg.est_fare_idr === undefined
                          ? 'Tarif belum tersedia'
                          : leg.est_fare_idr === 0
                            ? leg.mode === 'krl'
                              ? 'Terintegrasi (transit KRL)'
                              : leg.mode === 'lrt'
                                ? 'Terintegrasi (transit LRT)'
                                : leg.mode === 'bus_bodetabek'
                                  ? 'Rp0 (gratis)'
                                  : leg.mode === 'whoosh'
                                    ? 'Rp0 (gratis pemegang tiket Whoosh)'
                                    : leg.mode === 'mjt'
                                      ? 'Rp0 (integrasi MJT 120 mnt)'
                                      : 'Gratis (transit BRT)'
                            : formatRupiah(leg.est_fare_idr)}
                      </span>
                      {leg.hours_assumed && (
                        <span className="rounded-pill bg-status-warning-bg px-1.5 py-0.5 text-[10.5px] font-bold text-status-warning-fg">
                          Jam perkiraan
                        </span>
                      )}
                    </div>
                    {leg.service_warning && (
                      <p className="mt-1 text-[11px] font-medium text-status-warning-fg">
                        {leg.service_warning}
                      </p>
                    )}

                    {intermediate.length > 0 && (
                      <div className="mt-1">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={(e) => toggleLeg(legIdx, e)}
                          className="min-h-[36px] text-[11px] font-medium text-muted-foreground underline decoration-label underline-offset-2 hover:text-foreground"
                        >
                          {isExpanded
                            ? 'Sembunyikan perhentian'
                            : `Lewati ${leg.stop_count} perhentian (${leg.distance_km} km)`}
                        </button>
                        {isExpanded && (
                          <ul className="mt-1 space-y-0.5 border-l border-border pl-2.5 text-[11px] text-muted-foreground">
                            {intermediate.map((st) => (
                              <li key={st.id}>{st.name}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-foreground">
                        Turun di {leg.to_stop.name}
                      </span>
                      {onReportStop && (
                        <button
                          type="button"
                          onClick={() => onReportStop({ ...leg.to_stop, mode: leg.to_stop.mode || leg.mode })}
                          className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary"
                        >
                          Lapor kondisi
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
