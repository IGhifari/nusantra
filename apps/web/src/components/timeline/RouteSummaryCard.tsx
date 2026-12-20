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
    <div aria-hidden="true" className="flex h-2 w-full items-center gap-1 overflow-hidden">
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

export interface UnselectedRouteCardProps {
  route: PlannedRoute;
  routeTitle: string;
  modeChain: string;
  badgeLabel: string;
  badgeClass: string;
  onSelect: () => void;
}

export function UnselectedRouteCard({
  route,
  routeTitle,
  modeChain,
  badgeLabel,
  badgeClass,
  onSelect,
}: UnselectedRouteCardProps) {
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
            {route.est_arrival_local && (
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                Tiba ~{route.est_arrival_local} {route.arrival_zone_label || 'WIB'}
              </span>
            )}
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
  routeTitle: string;
  modeChain: string;
  badgeLabel: string;
  badgeClass: string;
  legs: RouteLeg[];
}

export function RouteHeaderSummary({
  index,
  routeTitle,
  modeChain,
  badgeLabel,
  badgeClass,
  legs,
}: RouteHeaderSummaryProps) {
  return (
    <>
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
        <LineShieldStrip legs={legs} />
        <VisualJourneyBar legs={legs} />
      </div>
    </>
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
            className="flex h-11 w-11 items-center justify-center rounded-pill border border-border bg-card text-muted-foreground transition-colors hover:border-brand hover:text-foreground lg:h-9 lg:w-9"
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
