'use client';

import { lookup } from '@transit/shared';
import Link from 'next/link';
import type { LegStop, PlannedRoute, RideLeg, RouteLeg, Stop } from '../../types/transit';
import {
  formatLegModeName,
  formatRupiah,
  getModeAccent,
  getShortModeBadge,
  MODE_COLORS,
} from '../../lib/transitMeta';
import {
  classifyRouteFare,
  formatDurationCompact,
  summarizeWalking,
  type JourneyTimeWindow,
} from '../../lib/routePresentation';

const DIRECT_LOOKUP_MODES = new Set([
  'suroboyo_bus',
  'trans_jatim',
  'trans_metro_dewata',
  'trans_sarbagita',
  'kapal_feri',
  'bus_antarkota',
  'trans_metro_pekanbaru',
  'ka_bandara',
  'bacitra',
  'trans_banjarbakula',
  'trans_sulsel',
  'trans_manado',
  'trans_palu',
]);

export function resolveLegColor(leg: RideLeg): string | undefined {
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
  if (DIRECT_LOOKUP_MODES.has(leg.mode)) return lookup(MODE_COLORS, leg.mode);
  return MODE_COLORS.transjakarta;
}

function getLegWeightMinutes(leg: RouteLeg | null | undefined): number {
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
export function VisualJourneyBar({ legs }: { legs: RouteLeg[] }) {
  if (!Array.isArray(legs) || legs.length === 0) return null;
  return (
    <div aria-hidden="true" className="flex h-1.5 w-full items-center gap-1 overflow-hidden">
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
export function LineShieldStrip({ legs }: { legs: RouteLeg[] }) {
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
        <span key={idx} className="inline-flex max-w-full items-center gap-1">
          {idx > 0 && (
            <span aria-hidden="true" className="text-[11px] font-bold text-muted-foreground">
              &rsaquo;
            </span>
          )}
          <span
            className="inline-flex max-w-full items-center truncate rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-white"
            style={{ backgroundColor: resolveLegColor(leg) }}
          >
            {formatLegModeName(leg)}
          </span>
        </span>
      ))}
    </div>
  );
}

function TimeWindowRow({ timeWindow }: { timeWindow: JourneyTimeWindow }) {
  if (!timeWindow.departText && !timeWindow.arrivalText) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11.5px] tabular-nums text-muted-foreground">
      {timeWindow.departText && timeWindow.arrivalText ? (
        <span>
          {timeWindow.departText} &rarr; Tiba ~{timeWindow.arrivalText}
        </span>
      ) : timeWindow.arrivalText ? (
        <span>Tiba ~{timeWindow.arrivalText}</span>
      ) : (
        <span>{timeWindow.departText}</span>
      )}
      {timeWindow.isOvernight && (
        <span className="rounded-pill bg-info-bg px-1.5 py-0.5 font-sans text-[10px] font-bold text-info">
          +{timeWindow.dayOffset} hari
          {timeWindow.arrivalDateLabel ? ` · ${timeWindow.arrivalDateLabel}` : ''}
        </span>
      )}
      {timeWindow.isCrossTimezone && (
        <span className="rounded-pill bg-violet-bg px-1.5 py-0.5 font-sans text-[10px] font-bold text-violet">
          Lintas zona ({timeWindow.departZone}&rarr;{timeWindow.arrivalZone})
        </span>
      )}
    </div>
  );
}

export interface UnselectedRouteCardProps {
  route: PlannedRoute;
  routeTitle: string;
  modeChain: string;
  badgeLabel: string;
  badgeClass: string;
  timeWindow: JourneyTimeWindow;
  onSelect: () => void;
}

export function UnselectedRouteCard({
  route,
  routeTitle,
  badgeLabel,
  badgeClass,
  timeWindow,
  onSelect,
}: UnselectedRouteCardProps) {
  const jkApplied = Boolean(route.jaklingko?.applied);
  const routeDa = route.disruption_avoidance;
  const daAffected = routeDa?.affected_stops || [];
  const daAvoided = routeDa?.avoided_stops || [];
  const fare = classifyRouteFare(route);
  const walk = summarizeWalking(route.legs);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={false}
      className="min-h-[44px] w-full rounded-card border border-border-interactive bg-card px-3.5 py-3 text-left transition-colors duration-fast ease-transit hover:border-brand hover:bg-subtle/60"
    >
      {/* Primary tier: Duration + Time window + Fare */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-mono text-[16px] font-bold tracking-tight tabular-nums text-foreground">
              ~{formatDurationCompact(route.total_est_minutes)}
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-pill px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider tabular-nums ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          </div>
          <TimeWindowRow timeWindow={timeWindow} />
        </div>

        <div className="shrink-0 text-right">
          <div
            className={`font-mono text-[13px] font-bold tabular-nums ${
              fare.isUnavailable ? 'text-status-warning-fg' : 'text-foreground'
            }`}
          >
            {fare.displayText}
          </div>
          {fare.badgeLabel && (
            <div className="mt-0.5 text-[10px] font-semibold text-muted-foreground">
              {fare.badgeLabel}
            </div>
          )}
        </div>
      </div>

      {/* Mode sequence + proportional journey bar */}
      <div className="mt-2.5 space-y-1.5">
        <LineShieldStrip legs={route.legs} />
        <VisualJourneyBar legs={route.legs} />
      </div>

      {/* Secondary metrics */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        <span className="font-mono tabular-nums">{route.total_distance_km} km</span>
        <span aria-hidden="true">&middot;</span>
        <span>{route.transfer_count === 0 ? 'Langsung' : `${route.transfer_count} transit`}</span>
        {walk.walkLegs > 0 && (
          <>
            <span aria-hidden="true">&middot;</span>
            <span className="font-mono tabular-nums">
              Jalan kaki ~{walk.totalWalkMinutes} mnt
              {walk.totalWalkMeters > 0 ? ` (${walk.totalWalkMeters} m)` : ''}
            </span>
          </>
        )}
      </div>

      <span className="sr-only">{routeTitle}</span>

      {(jkApplied || daAffected.length > 0 || daAvoided.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {jkApplied && (
            <span className="inline-flex items-center gap-1 rounded-pill bg-status-success-bg px-2 py-0.5 text-[10.5px] font-bold text-status-success-fg">
              <svg
                aria-hidden="true"
                width="11"
                height="11"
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

export interface RouteHeaderSummaryProps {
  index: number;
  route: PlannedRoute;
  routeTitle: string;
  modeChain: string;
  badgeLabel: string;
  badgeClass: string;
  timeWindow: JourneyTimeWindow;
}

export function RouteHeaderSummary({
  index,
  route,
  routeTitle,
  modeChain,
  badgeLabel,
  badgeClass,
  timeWindow,
}: RouteHeaderSummaryProps) {
  const fare = classifyRouteFare(route);
  const walk = summarizeWalking(route.legs);
  const jkApplied = Boolean(route.jaklingko?.applied);

  return (
    <div className="space-y-2.5">
      {/* Top bar: Route rank + service chain, comparison badge & active indicator */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="min-w-0 truncate text-[11px] text-muted-foreground">
          <span className="font-mono font-bold tabular-nums text-label">#{index + 1}</span> · {modeChain}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`whitespace-nowrap rounded-pill px-2.5 py-0.5 font-mono text-[10.5px] font-bold tracking-wider tabular-nums ${badgeClass}`}
          >
            {badgeLabel}
          </span>
          <span className="rounded-pill bg-accent-selected-bg px-2 py-0.5 text-[10.5px] font-bold text-accent-selected">
            Dipilih
          </span>
        </div>
        <span className="sr-only">{routeTitle}</span>
      </div>

      {/* Primary Decision Hero: Duration, Departure -> Arrival, Fare */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-mono text-[22px] font-bold leading-none tracking-tight tabular-nums text-foreground">
            ~{formatDurationCompact(route.total_est_minutes)}
          </div>
          <TimeWindowRow timeWindow={timeWindow} />
        </div>

        <div className="shrink-0 text-right">
          <div
            className={`font-mono text-[15px] font-bold leading-tight tabular-nums ${
              fare.isUnavailable ? 'text-status-warning-fg' : 'text-foreground'
            }`}
          >
            {fare.displayText}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-end gap-1">
            {jkApplied &&
              route.normal_est_fare_idr != null &&
              route.total_est_fare_idr != null &&
              route.normal_est_fare_idr > route.total_est_fare_idr && (
                <span
                  className="font-mono text-[11px] font-normal tabular-nums text-label line-through"
                  aria-label={`Tarif normal ${formatRupiah(route.normal_est_fare_idr)}`}
                >
                  {formatRupiah(route.normal_est_fare_idr)}
                </span>
              )}
            {fare.badgeLabel && (
              <span className="whitespace-nowrap rounded border border-border bg-subtle px-1.5 py-0.5 text-[10px] font-bold text-foreground">
                {fare.badgeLabel}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Mode sequence + proportional journey bar */}
      <div className="space-y-2 rounded-control bg-subtle p-2.5">
        <LineShieldStrip legs={route.legs} />
        <VisualJourneyBar legs={route.legs} />
      </div>

      {/* Secondary decision metadata strip */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted-foreground">
        <span>
          <strong className="font-mono font-semibold tabular-nums text-foreground">
            {route.transfer_count === 0 ? 'Langsung' : `${route.transfer_count} transit`}
          </strong>
        </span>
        <span aria-hidden="true">&middot;</span>
        <span>
          <strong className="font-mono font-semibold tabular-nums text-foreground">
            {route.total_distance_km} km
          </strong>
        </span>
        {walk.walkLegs > 0 && (
          <>
            <span aria-hidden="true">&middot;</span>
            <span>
              Jalan kaki{' '}
              <strong className="font-mono font-semibold tabular-nums text-foreground">
                ~{walk.totalWalkMinutes} mnt
              </strong>
              {walk.totalWalkMeters > 0 ? (
                <span className="font-mono tabular-nums"> ({walk.totalWalkMeters} m)</span>
              ) : null}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export function DepartureStationSignage({
  firstStop,
  lastStop,
}: {
  firstStop?: Stop | LegStop;
  lastStop?: Stop | LegStop;
}) {
  if (!firstStop) return null;
  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 min-w-[36px] shrink-0 items-center justify-center rounded-control bg-brand px-1.5 font-mono text-[11px] font-bold tabular-nums text-brand-ink">
          {firstStop.code || getShortModeBadge(firstStop.mode)}
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-label">Keberangkatan</div>
          <div className="break-words text-[12.5px] font-semibold text-foreground">
            {firstStop.name}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href={`/stops/${firstStop.id}`}
          title={`Detail & Lapor di ${firstStop.name}`}
          aria-label={`Detail & Lapor di ${firstStop.name}`}
          className="flex h-11 w-11 items-center justify-center rounded-pill border border-border-interactive bg-card text-muted-foreground transition-colors hover:border-brand hover:text-foreground lg:h-9 lg:w-9"
        >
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
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </Link>
        {lastStop && (
          <Link
            href={`/stops/${lastStop.id}`}
            title={`Detail & Lapor di ${lastStop.name}`}
            aria-label={`Detail & Lapor di ${lastStop.name}`}
            className="flex h-11 w-11 items-center justify-center rounded-pill border border-border-interactive bg-card text-muted-foreground transition-colors hover:border-brand hover:text-foreground lg:h-9 lg:w-9"
          >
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
            >
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </Link>
        )}
      </div>
    </div>
  );
}
