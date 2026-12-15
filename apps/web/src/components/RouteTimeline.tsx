'use client';
import { lookup } from '@transit/shared';

import type { MouseEvent as ReactMouseEvent } from 'react';


import type { Stop, RouteLeg, RideLeg, LegStop, PlannedRoute } from '../types/transit';


import Link from 'next/link';
import { useState } from 'react';
import {
  buildModeChain,
  formatLegModeName,
  formatRupiah,
  getModeAccent,
  getShortModeBadge,
  MODE_COLORS,
} from '../lib/transitMeta';

function resolveLegColor(leg: RideLeg) {
  const code = String(leg.route_code || '').trim().toUpperCase();
  if (leg.mode === 'krl') {
    if (code === 'A') return MODE_COLORS.krl_basoetta;
    if (code === 'TP') return MODE_COLORS.krl_tanjung_priok;
    if (code === 'T') return MODE_COLORS.krl_tangerang;
    if (code === 'R') return MODE_COLORS.krl_rangkasbitung;
    if (code === 'C') return MODE_COLORS.krl_cikarang;
    return MODE_COLORS.krl_bogor;
  }
  if (leg.mode === 'mrt') return MODE_COLORS.mrt;
  if (leg.mode === 'lrt') {
    if (code === 'LJ') return MODE_COLORS.lrt_jakarta;
    if (code === 'BK') return MODE_COLORS.lrt_bekasi;
    return MODE_COLORS.lrt_cibubur;
  }
  if (leg.mode === 'ka_lokal') return MODE_COLORS.ka_lokal;
  if (leg.mode === 'whoosh') return MODE_COLORS.whoosh;
  if (leg.mode === 'krl_diy') return MODE_COLORS.krl_diy;
  if (leg.mode === 'ka_yia') return MODE_COLORS.ka_yia;
  if (leg.mode === 'bus_bodetabek') return MODE_COLORS.bus_bodetabek;
  if (leg.mode === 'mjt') return MODE_COLORS.mjt;
  if (leg.mode === 'tmb') return MODE_COLORS.tmb;
  if (leg.mode === 'trans_cirebon') return MODE_COLORS.trans_cirebon;
  if (leg.mode === 'damri') return MODE_COLORS.damri;
  if (leg.mode === 'trans_jogja') return MODE_COLORS.trans_jogja;
  if (leg.mode === 'trans_semarang') return MODE_COLORS.trans_semarang;
  if (leg.mode === 'trans_jateng') return MODE_COLORS.trans_jateng;
  if (leg.mode === 'batik_solo_trans') return MODE_COLORS.batik_solo_trans;
  if (leg.mode === 'trans_banyumas') return MODE_COLORS.trans_banyumas;
  if (['suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'ka_bandara', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'].includes(leg.mode)) return lookup(MODE_COLORS, leg.mode);
  return MODE_COLORS.transjakarta;
}

function getLegWeightMinutes(leg: RouteLeg | null | undefined) {
  if (!leg) return 2;
  if (leg.type === 'transfer') {
    return Math.max(2, Number(leg.est_minutes) || 2);
  }
  const wait = Number(leg.est_wait_minutes) || 0;
  const ride = Number(leg.est_ride_minutes) || 0;
  return Math.max(3, wait + ride);
}

/**
 * Proportional horizontal Visual Journey Bar (solid mode colors for ride legs, dashed track for walk legs)
 */
function VisualJourneyBar({ legs }: { legs: RouteLeg[] }) {
  if (!Array.isArray(legs) || legs.length === 0) return null;
  return (
    <div
      aria-hidden="true"
      className="flex h-2 w-full items-center gap-1 overflow-hidden"
    >
      {legs.map((leg, i) => {
        const weight = getLegWeightMinutes(leg);
        if (leg.type === 'transfer') {
          return (
            <div
              key={i}
              style={{ flexGrow: weight, flexBasis: 0, minWidth: '14px' }}
              className="flex h-full items-center"
            >
              <div className="w-full border-t-2 border-dashed border-muted-foreground/75" />
            </div>
          );
        }
        return (
          <div
            key={i}
            style={{
              flexGrow: weight,
              flexBasis: 0,
              minWidth: '18px',
              backgroundColor: getModeAccent(leg.mode) || resolveLegColor(leg),
            }}
            className="h-full rounded-[4px]"
          />
        );
      })}
    </div>
  );
}

/**
 * Wayfinding Line Shields strip (high-contrast mode shields with monospace codes)
 */
function LineShieldStrip({ legs }: { legs: RouteLeg[] }) {
  const rides = (legs || []).filter((l) => l.type === 'ride');
  if (rides.length === 0) {
    return (
      <span className="inline-flex items-center rounded-[5px] border border-border bg-subtle px-1.5 py-0.5 text-[10.5px] font-bold text-foreground">
        Jalan kaki
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      {rides.map((leg, idx) => (
        <span key={idx} className="inline-flex items-center gap-1">
          {idx > 0 && (
            <span aria-hidden="true" className="text-[11px] font-bold text-muted-foreground">
              &rsaquo;
            </span>
          )}
          <span
            className="inline-flex items-center rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-white"
            style={{ backgroundColor: resolveLegColor(leg) }}
          >
            {formatLegModeName(leg)}
          </span>
        </span>
      ))}
    </div>
  );
}

export default function RouteTimeline({
  route,
  index,
  origin,
  destination,
  sortBy = 'fastest',
  isSelected,
  onSelect,
  onReportStop,
}: { route: PlannedRoute; index: number; origin: Stop; destination: Stop; sortBy?: string; isSelected: boolean; onSelect: () => void; onReportStop: (stop: LegStop) => void }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});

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
    index === 0
      ? 'bg-brand text-brand-ink'
      : 'border border-border bg-card text-foreground';

  function toggleLeg(legIdx: number, e: ReactMouseEvent) {
    e.stopPropagation();
    setExpandedLegs((prev) => ({ ...prev, [legIdx]: !prev[legIdx] }));
  }

  if (!isSelected) {
    const jkApplied = Boolean(route.jaklingko?.applied);
    const routeDa = route.disruption_avoidance;
    const daAffected = routeDa?.affected_stops || [];
    const daAvoided = routeDa?.avoided_stops || [];
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={false}
        className="min-h-[44px] w-full rounded-control border border-border bg-card px-3.5 py-3 text-left transition-colors hover:border-brand/50 hover:bg-subtle"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-mono text-[13.5px] font-bold tabular-nums text-foreground">
                ~{route.total_est_minutes} mnt
              </span>
              {route.est_arrival_local && <span className="font-mono text-[11px] tabular-nums text-muted-foreground">Tiba ~{route.est_arrival_local} {route.arrival_zone_label || 'WIB'}</span>}
              <span className="font-mono text-[12px] font-semibold tabular-nums text-muted-foreground">
                · {formatRupiah(route.total_est_fare_idr)}
              </span>
            </div>
            <div className="mt-1.5">
              <LineShieldStrip legs={route.legs} />
            </div>
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-pill px-2.5 py-0.5 font-mono text-[10.5px] font-bold tracking-wider tabular-nums ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>

        <div className="mt-2.5">
          <VisualJourneyBar legs={route.legs} />
        </div>

        <div className="mt-1.5 truncate text-[11px] text-muted-foreground">
          {routeTitle} · {modeChain}
        </div>

        {(jkApplied || daAffected.length > 0 || daAvoided.length > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {jkApplied && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-status-success-bg px-2 py-0.5 text-[10.5px] font-bold text-status-success-fg">
                <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Tarif Integrasi JakLingko</span>
              </span>
            )}
            {jkApplied && route.jaklingko.savings_idr > 0 && (
              <span className="font-mono text-[11px] font-semibold tabular-nums text-status-success-fg">
                Hemat {formatRupiah(route.jaklingko.savings_idr)}
              </span>
            )}
            {daAffected.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-status-warning-bg px-2 py-0.5 text-[10.5px] font-bold text-status-warning-fg">
                Melewati gangguan ({daAffected.map((s) => s.stop_name).join(', ')})
              </span>
            )}
            {daAffected.length === 0 && daAvoided.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-status-success-bg px-2 py-0.5 text-[10.5px] font-bold text-status-success-fg">
                Menghindari gangguan
              </span>
            )}
          </div>
        )}
      </button>
    );
  }

  const jk = route.jaklingko;
  const jkApplied = Boolean(jk?.applied);

  return (
    <article
      aria-label={`Rute aktif: ${routeTitle}`}
      className="rounded-card border-[1.5px] border-brand bg-card p-4 shadow-control"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[14px] font-bold tracking-tight text-foreground">
            {routeTitle}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
            <span className="font-mono tabular-nums">#{index + 1}</span> · {modeChain}
          </div>
        </div>
        <span
          className={`shrink-0 whitespace-nowrap rounded-pill px-2.5 py-0.5 font-mono text-[10.5px] font-bold tracking-wider tabular-nums ${badgeClass}`}
        >
          {badgeLabel}
        </span>
      </div>

      {/* Line Shields + Proportional Visual Journey Bar */}
      <div className="mt-3 space-y-2 rounded-control bg-subtle p-2.5">
        <LineShieldStrip legs={route.legs} />
        <VisualJourneyBar legs={route.legs} />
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

      {/* 4-column wayfinding metrics grid with tabular numerals */}
      <div className="mt-3.5 grid grid-cols-4 gap-2 border-b border-border pb-3.5">
        <div>
          <div className="text-[11px] font-medium text-label">Durasi</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold tabular-nums text-foreground">
            ~{route.total_est_minutes} mnt
          </div>
          {route.est_arrival_local && <div className="text-[10px] text-label">Tiba ~{route.est_arrival_local} {route.arrival_zone_label || 'WIB'}</div>}
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Tarif</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[12px] font-bold tabular-nums text-foreground">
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
              <span className="whitespace-nowrap rounded border border-border bg-subtle px-1.5 py-0.5 font-sans text-[10.5px] font-bold text-foreground">
                perkiraan
              </span>
            )}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Jarak</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold tabular-nums text-foreground">
            {route.total_distance_km} km
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-label">Transit</div>
          <div className="mt-0.5 font-mono text-[12px] font-bold tabular-nums text-foreground">
            {route.transfer_count === 0 ? 'Langsung' : `${route.transfer_count} kali`}
          </div>
        </div>
      </div>

      {/* Departure station signage row */}
      {firstStop && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 min-w-[36px] shrink-0 items-center justify-center rounded-control bg-brand px-1.5 font-mono text-[11px] font-bold tabular-nums text-brand-ink">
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
              className="flex h-11 w-11 items-center justify-center rounded-pill border border-border bg-card text-muted-foreground transition-colors hover:border-brand hover:text-foreground lg:h-9 lg:w-9"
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
                className="flex h-11 w-11 items-center justify-center rounded-pill border border-border bg-card text-muted-foreground transition-colors hover:border-brand hover:text-foreground lg:h-9 lg:w-9"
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

      {/* Collapsible vertical wayfinding timeline toggle */}
      <button
        type="button"
        aria-expanded={detailsOpen}
        onClick={() => setDetailsOpen((v) => !v)}
        className="mt-3 flex min-h-[44px] w-full items-center justify-between border-t border-border pt-2.5 text-left text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground lg:min-h-[36px]"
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

      {/* Vertical Wayfinding Timeline */}
      {detailsOpen && (
        <div className="mt-2.5 space-y-3.5 border-t border-border pt-3.5">
          {route.legs.map((leg, legIdx) => {
            const isWalk = leg.type === 'transfer';
            const legColor = isWalk ? undefined : resolveLegColor(leg);
            const legAccent = getModeAccent(leg.mode) || legColor;
            const intermediate = (leg.stops || []).slice(1, -1);
            const isExpanded = !!expandedLegs[legIdx];

            return (
              <div key={legIdx} className="relative pl-6">
                {/* Vertical wayfinding spine */}
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-[6px] top-2.5 w-[3px] rounded-full"
                  style={{
                    backgroundColor: isWalk ? 'transparent' : legAccent,
                    borderLeft: isWalk ? '2px dashed var(--ink-muted)' : undefined,
                  }}
                />
                {/* Boarding / walk node ring */}
                <span
                  aria-hidden="true"
                  className={`absolute left-[1px] top-1.5 h-3.5 w-3.5 rounded-pill border-[2.5px] bg-card ${
                    isWalk ? 'border-muted-foreground' : ''
                  }`}
                  style={!isWalk ? { borderColor: legAccent } : undefined}
                />

                {isWalk ? (
                  <div className="rounded-control border border-dashed border-border bg-subtle px-3 py-2 text-[12px] text-muted-foreground">
                    <div className="font-semibold text-foreground">
                      Jalan kaki{' '}
                      <span className="font-mono tabular-nums">~{leg.est_minutes} mnt</span>
                      {leg.walk_distance_m ? (
                        <span className="font-mono tabular-nums"> · {leg.walk_distance_m} m</span>
                      ) : (
                        ''
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
                      <span>
                        {leg.from_stop.name} &rarr; {leg.to_stop.name}
                      </span>
                      {onReportStop && (
                        <button
                          type="button"
                          onClick={() => onReportStop(leg.to_stop)}
                          className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-brand"
                        >
                          Lapor kondisi
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {leg.from_stop.code && (
                          <span className="rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-foreground">
                            {leg.from_stop.code}
                          </span>
                        )}
                        <span className="font-semibold text-foreground">{leg.from_stop.name}</span>
                      </div>
                      {onReportStop && (
                        <button
                          type="button"
                          onClick={() =>
                            onReportStop({
                              ...leg.from_stop,
                              mode: leg.from_stop.mode || leg.mode,
                            })
                          }
                          className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-brand"
                        >
                          Lapor kondisi
                        </button>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground">
                      <span
                        className="rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-white"
                        style={{ backgroundColor: legColor }}
                      >
                        {formatLegModeName(leg)}
                      </span>
                      <span className="font-mono tabular-nums">tunggu ~{leg.est_wait_minutes} mnt</span>
                      <span className="font-mono tabular-nums">· jalan ~{leg.est_ride_minutes} mnt</span>
                      <span className="font-mono font-semibold tabular-nums text-foreground">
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
                                      : leg.mode === 'trans_metro_dewata'
                                        ? 'Rp0 (integrasi Bali 180 mnt)'
                                        : leg.mode === 'trans_sarbagita'
                                          ? 'Rp0 (TS1 gratis / integrasi Bali)'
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
                          {isExpanded ? (
                            'Sembunyikan perhentian'
                          ) : (
                            <span>
                              Lewati <span className="font-mono tabular-nums">{leg.stop_count}</span>{' '}
                              perhentian (<span className="font-mono tabular-nums">{leg.distance_km}</span>{' '}
                              km)
                            </span>
                          )}
                        </button>
                        {isExpanded && (
                          <ul className="mt-1 space-y-0.5 border-l border-border pl-2.5 text-[11px] text-muted-foreground">
                            {intermediate.map((st) => (
                              <li key={st.id} className="flex items-center gap-1.5">
                                {st.code && (
                                  <span className="font-mono text-[10px] font-semibold tabular-nums text-label">
                                    {st.code}
                                  </span>
                                )}
                                <span>{st.name}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    <div className="relative mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[23px] top-1.5 h-3.5 w-3.5 rounded-pill border-[2.5px] bg-card"
                        style={{ borderColor: legAccent }}
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {leg.to_stop.code && (
                          <span className="rounded border border-border bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-foreground">
                            {leg.to_stop.code}
                          </span>
                        )}
                        <span className="font-semibold text-foreground">
                          Turun di {leg.to_stop.name}
                        </span>
                      </div>
                      {onReportStop && (
                        <button
                          type="button"
                          onClick={() =>
                            onReportStop({
                              ...leg.to_stop,
                              mode: leg.to_stop.mode || leg.mode,
                            })
                          }
                          className="min-h-[32px] rounded-pill border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-brand"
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
