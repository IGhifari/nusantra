import type { RouteAlert } from '../types/components';
import type { EntityId, Stop } from '../types/transit';

export const MAX_TRACKED_URGENT_REPORTS = 50;

export interface TrackedUrgentReport {
  id: number;
  stopId: number;
  stopName: string;
  category: string;
  severity: string;
  expiresAtMs: number | null;
}

export function isUrgentReportStatus(status: {
  category?: string | null;
  severity?: string | null;
} | null | undefined): boolean {
  if (!status) return false;
  return status.category === 'disruption' || status.severity === 'penuh_sesak';
}

export function upsertTrackedUrgentReport(
  current: readonly TrackedUrgentReport[],
  incoming: TrackedUrgentReport
): TrackedUrgentReport[] {
  const filtered = current.filter((item) => item.id !== incoming.id);
  const next = [...filtered, incoming];
  if (next.length > MAX_TRACKED_URGENT_REPORTS) {
    return next.slice(next.length - MAX_TRACKED_URGENT_REPORTS);
  }
  return next;
}

export function removeTrackedUrgentReport(
  current: readonly TrackedUrgentReport[],
  stopId: EntityId,
  reportId?: EntityId
): TrackedUrgentReport[] {
  const numStopId = Number(stopId);
  if (reportId != null) {
    const numReportId = Number(reportId);
    if (!Number.isFinite(numReportId)) return [...current];
    return current.filter((item) => item.id !== numReportId);
  }
  return current.filter((item) => item.stopId !== numStopId);
}

/**
 * Prunes expired urgent reports and drops entries for stops whose authoritative
 * live_status has cleared to null (or is non-urgent without a known future expiry).
 */
export function pruneTrackedUrgentReports(
  current: readonly TrackedUrgentReport[],
  allStops: readonly Stop[],
  nowMs = Date.now()
): TrackedUrgentReport[] {
  if (current.length === 0) return [];
  const stopById = new Map<number, Stop>();
  for (const s of allStops) {
    stopById.set(Number(s.id), s);
  }

  return current.filter((item) => {
    if (item.expiresAtMs !== null && item.expiresAtMs <= nowMs) {
      return false;
    }
    const authoritativeStop = stopById.get(item.stopId);
    if (authoritativeStop) {
      if (!authoritativeStop.live_status) {
        return false;
      }
      if (item.expiresAtMs === null && !isUrgentReportStatus(authoritativeStop.live_status)) {
        return false;
      }
    }
    return true;
  });
}

export function getNextUrgentExpiryDelayMs(
  current: readonly TrackedUrgentReport[],
  nowMs = Date.now()
): number | null {
  let soonest: number | null = null;
  for (const item of current) {
    if (item.expiresAtMs === null || !Number.isFinite(item.expiresAtMs)) continue;
    const delta = item.expiresAtMs - nowMs;
    if (soonest === null || delta < soonest) {
      soonest = delta;
    }
  }
  if (soonest === null) return null;
  return Math.max(50, soonest + 25);
}

/**
 * Derives the current RouteAlert from tracked active urgent reports and watched/active stop sets.
 * Prefers urgent reports affecting the active itinerary over favorite-only alerts.
 */
export function deriveRouteAlert(
  tracked: readonly TrackedUrgentReport[],
  activeRouteStopIds: ReadonlySet<number>,
  watchedStopIds: ReadonlySet<number>
): RouteAlert | null {
  const relevant = tracked.filter((item) => watchedStopIds.has(item.stopId));
  if (relevant.length === 0) return null;

  const activeRouteItems = relevant.filter((item) => activeRouteStopIds.has(item.stopId));
  const pool = activeRouteItems.length > 0 ? activeRouteItems : relevant;
  const latest = pool[pool.length - 1];
  const sameStopCount = pool.filter((item) => item.stopId === latest.stopId).length;

  return {
    stopId: latest.stopId,
    stopName: latest.stopName,
    severity: latest.severity,
    count: sameStopCount,
    affectsActiveRoute: activeRouteStopIds.has(latest.stopId),
  };
}
