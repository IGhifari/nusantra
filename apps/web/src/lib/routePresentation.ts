import type { PlannedRoute, RouteLeg } from '../types/transit';
import { extractDepartIsoDate } from './routePlanHelpers';
import { formatRupiah } from './transitMeta';

export type FareClassificationKind =
  | 'unavailable'
  | 'zero_confirmed'
  | 'partial'
  | 'estimated'
  | 'confirmed';

export interface RouteFareClassification {
  readonly kind: FareClassificationKind;
  readonly displayText: string;
  readonly badgeLabel: string | null;
  readonly isUnavailable: boolean;
  readonly isEstimated: boolean;
  readonly isConfirmedZero: boolean;
}

export function classifyRouteFare(route: PlannedRoute): RouteFareClassification {
  if (
    route.fare_unavailable ||
    route.total_est_fare_idr === null ||
    route.total_est_fare_idr === undefined
  ) {
    return {
      kind: 'unavailable',
      displayText: 'Tarif belum tersedia',
      badgeLabel: null,
      isUnavailable: true,
      isEstimated: false,
      isConfirmedZero: false,
    };
  }

  const hasUnknownRideLeg = (route.legs || []).some(
    (leg) =>
      leg.type === 'ride' &&
      (leg.est_fare_idr === null || leg.est_fare_idr === undefined),
  );

  if (hasUnknownRideLeg) {
    return {
      kind: 'partial',
      displayText: `${formatRupiah(route.total_est_fare_idr)}+`,
      badgeLabel: 'Sebagian belum tersedia',
      isUnavailable: false,
      isEstimated: Boolean(route.fare_estimated),
      isConfirmedZero: false,
    };
  }

  if (route.total_est_fare_idr === 0) {
    return {
      kind: 'zero_confirmed',
      displayText: 'Rp0',
      badgeLabel: route.fare_estimated ? 'perkiraan' : 'Gratis',
      isUnavailable: false,
      isEstimated: Boolean(route.fare_estimated),
      isConfirmedZero: true,
    };
  }

  if (route.fare_estimated) {
    return {
      kind: 'estimated',
      displayText: formatRupiah(route.total_est_fare_idr),
      badgeLabel: 'perkiraan',
      isUnavailable: false,
      isEstimated: true,
      isConfirmedZero: false,
    };
  }

  return {
    kind: 'confirmed',
    displayText: formatRupiah(route.total_est_fare_idr),
    badgeLabel: null,
    isUnavailable: false,
    isEstimated: false,
    isConfirmedZero: false,
  };
}

export interface AlternativeBadgeInfo {
  readonly label: string;
  readonly emphasized: boolean;
}

export function resolveAlternativeBadge(
  routes: readonly PlannedRoute[],
  index: number,
  sortBy: string,
): AlternativeBadgeInfo {
  const route = routes[index];
  if (!route) return { label: `OPSI ${index + 1}`, emphasized: false };

  const minMinutes = Math.min(...routes.map((r) => r.total_est_minutes));
  const knownFares: number[] = [];
  for (const r of routes) {
    if (!r.fare_unavailable && typeof r.total_est_fare_idr === 'number') {
      knownFares.push(r.total_est_fare_idr);
    }
  }
  const minFare = knownFares.length > 0 ? Math.min(...knownFares) : null;
  const minTransfers = Math.min(...routes.map((r) => r.transfer_count));

  const isCheapest =
    minFare !== null &&
    !route.fare_unavailable &&
    route.total_est_fare_idr !== null &&
    route.total_est_fare_idr === minFare;
  const isFastest = route.total_est_minutes === minMinutes;
  const isFewestTransfers = route.transfer_count === minTransfers;

  if (index === 0) {
    if (sortBy === 'cheapest') {
      if (isCheapest) return { label: 'TERMURAH', emphasized: true };
      return {
        label: route.transfer_count === 0 ? 'LANGSUNG' : `${route.transfer_count} TRANSIT`,
        emphasized: false,
      };
    }
    if (sortBy === 'fewest_transfers') {
      if (route.transfer_count === 0) return { label: 'LANGSUNG', emphasized: true };
      if (isFewestTransfers) return { label: 'MINIM TRANSIT', emphasized: true };
    }
    if (isFastest) {
      return { label: 'TERCEPAT', emphasized: true };
    }
  }

  // Secondary alternatives earn comparison tags only when strictly better on that metric
  const first = routes[0];
  if (
    sortBy !== 'cheapest' &&
    isCheapest &&
    first &&
    (first.fare_unavailable ||
      first.total_est_fare_idr === null ||
      first.total_est_fare_idr > (route.total_est_fare_idr ?? Infinity))
  ) {
    return { label: 'TERMURAH', emphasized: false };
  }
  if (sortBy !== 'fastest' && isFastest && first && first.total_est_minutes > route.total_est_minutes) {
    return { label: 'TERCEPAT', emphasized: false };
  }
  if (route.transfer_count === 0) {
    return { label: 'LANGSUNG', emphasized: false };
  }
  return { label: `${route.transfer_count} TRANSIT`, emphasized: false };
}

export interface WalkingSummary {
  readonly walkLegs: number;
  readonly totalWalkMinutes: number;
  readonly totalWalkMeters: number;
  readonly hasUncertainWalk: boolean;
}

export function summarizeWalking(legs: readonly RouteLeg[]): WalkingSummary {
  let walkLegs = 0;
  let totalWalkMinutes = 0;
  let totalWalkMeters = 0;
  let hasUncertainWalk = false;

  for (const leg of legs || []) {
    if (leg.type !== 'transfer') continue;
    walkLegs += 1;
    totalWalkMinutes += Math.max(0, Number(leg.est_minutes) || 0);
    if (typeof leg.walk_distance_m === 'number' && Number.isFinite(leg.walk_distance_m)) {
      totalWalkMeters += Math.max(0, Math.round(leg.walk_distance_m));
    }
    if (leg.transfer_uncertain) hasUncertainWalk = true;
  }

  return { walkLegs, totalWalkMinutes, totalWalkMeters, hasUncertainWalk };
}

function parseHHMMToMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function zoneLabelToOffsetMinutes(zone?: string | null): number | null {
  if (zone === 'WIB') return 7 * 60;
  if (zone === 'WITA') return 8 * 60;
  if (zone === 'WIT') return 9 * 60;
  return null;
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatDayMonthUtc(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export interface JourneyTimeWindow {
  readonly departText: string | null;
  readonly arrivalText: string | null;
  readonly departZone: string | null;
  readonly arrivalZone: string | null;
  readonly isCrossTimezone: boolean;
  readonly dayOffset: number;
  readonly isOvernight: boolean;
  readonly departDateLabel: string | null;
  readonly arrivalDateLabel: string | null;
}

export function formatJourneyTimeWindow({
  departAt,
  departTimeLocal,
  departZoneLabel,
  arrivalLocal,
  arrivalZoneLabel,
  totalEstMinutes,
}: {
  departAt?: string | null;
  departTimeLocal?: string | null;
  departZoneLabel?: string | null;
  arrivalLocal?: string | null;
  arrivalZoneLabel?: string | null;
  totalEstMinutes: number;
}): JourneyTimeWindow {
  const depZone = departZoneLabel || null;
  const arrZone = arrivalZoneLabel || depZone;
  const isCrossTimezone = Boolean(depZone && arrZone && depZone !== arrZone);

  const depMin = parseHHMMToMinutes(departTimeLocal);
  const arrMin = parseHHMMToMinutes(arrivalLocal);

  let dayOffset = 0;
  if (depMin !== null && Number.isFinite(totalEstMinutes) && totalEstMinutes >= 0) {
    const depOff = zoneLabelToOffsetMinutes(depZone);
    const arrOff = zoneLabelToOffsetMinutes(arrZone);
    const zoneDelta = depOff !== null && arrOff !== null ? arrOff - depOff : 0;
    const rawDayShift = Math.floor((depMin + totalEstMinutes + zoneDelta) / 1440);
    if (rawDayShift > 0) {
      dayOffset = rawDayShift;
    } else if (arrMin !== null && !isCrossTimezone && arrMin < depMin && totalEstMinutes > 0) {
      dayOffset = 1;
    }
  }

  const baseYmd = extractDepartIsoDate(departAt);
  const departDateLabel = baseYmd ? formatDayMonthUtc(baseYmd) : null;
  const arrivalDateLabel =
    baseYmd && dayOffset > 0 ? formatDayMonthUtc(addDaysYmd(baseYmd, dayOffset)) : null;

  return {
    departText: departTimeLocal ? `${departTimeLocal}${depZone ? ` ${depZone}` : ''}` : null,
    arrivalText: arrivalLocal ? `${arrivalLocal}${arrZone ? ` ${arrZone}` : ''}` : null,
    departZone: depZone,
    arrivalZone: arrZone,
    isCrossTimezone,
    dayOffset,
    isOvernight: dayOffset > 0,
    departDateLabel,
    arrivalDateLabel,
  };
}

export function formatDurationCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} mnt`;
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${hrs} jam` : `${hrs} j ${rem} mnt`;
}
