import type { Report, Stop } from '../types/transit';

export const HOME_LIVE_SYNC_INTERVAL_MS = 60_000;
export const HOME_LIVE_SYNC_MIN_DELAY_MS = 250;
export const MAX_TRACKED_HOME_EXPIRIES = 200;

export type PendingHomeLiveEvent =
  | { type: 'add'; report: Report }
  | { type: 'remove'; stopId: number; reportId?: number };

/**
 * Computes the next bounded delay (ms) for authoritative home live_status refresh.
 * Returns null when no stops have active live_status (zero idle polling).
 */
export function getNextHomeLiveSyncDelayMs(
  hasActiveLiveStatus: boolean,
  knownExpiryTimestampsMs: Iterable<number>,
  nowMs = Date.now(),
  intervalMs = HOME_LIVE_SYNC_INTERVAL_MS
): number | null {
  if (!hasActiveLiveStatus) return null;
  let soonest = intervalMs;
  for (const expMs of knownExpiryTimestampsMs) {
    if (!Number.isFinite(expMs)) continue;
    const delta = expMs - nowMs + 50;
    if (delta < soonest) {
      soonest = delta;
    }
  }
  return Math.max(HOME_LIVE_SYNC_MIN_DELAY_MS, Math.min(intervalMs, soonest));
}

/**
 * Reconciles an authoritative `has_reports=true` stop snapshot onto an existing stop list
 * without discarding unrelated stops or double-counting events already included in the snapshot.
 */
export function mergeAuthoritativeLiveStatuses(
  currentStops: readonly Stop[],
  authoritativeReportedStops: readonly Stop[],
  pendingEvents: readonly PendingHomeLiveEvent[] = [],
  options: { onlyReported?: boolean } = {}
): Stop[] {
  const reportedById = new Map<number, Stop['live_status']>();
  for (const s of authoritativeReportedStops) {
    reportedById.set(Number(s.id), s.live_status ?? null);
  }

  let next = currentStops.map((s) => {
    const nextStatus = reportedById.get(Number(s.id)) ?? null;
    if (s.live_status === nextStatus) return s;
    if (
      s.live_status &&
      nextStatus &&
      s.live_status.category === nextStatus.category &&
      s.live_status.severity === nextStatus.severity &&
      s.live_status.report_count === nextStatus.report_count &&
      s.live_status.latest_at === nextStatus.latest_at
    ) {
      return s;
    }
    return { ...s, live_status: nextStatus };
  });

  if (pendingEvents.length > 0) {
    const replayedAdds = new Set<number>();
    const replayedRemoves = new Set<number>();
    for (const ev of pendingEvents) {
      if (ev.type === 'add') {
        const rep = ev.report;
        const repNumId = Number(rep.id);
        if (!Number.isFinite(repNumId) || replayedAdds.has(repNumId)) continue;
        replayedAdds.add(repNumId);
        const repCreatedMs = Date.parse(rep.created_at);
        next = next.map((s) => {
          if (Number(s.id) !== Number(rep.stop_id)) return s;
          const existingLatestMs = s.live_status?.latest_at ? Date.parse(s.live_status.latest_at) : Number.NaN;
          if (
            Number.isFinite(existingLatestMs) &&
            Number.isFinite(repCreatedMs) &&
            existingLatestMs >= repCreatedMs
          ) {
            return s;
          }
          return {
            ...s,
            live_status: {
              category: rep.category,
              severity: rep.severity,
              report_count: (s.live_status?.report_count || 0) + 1,
              latest_at: rep.created_at,
            },
          };
        });
      } else if (ev.type === 'remove') {
        if (ev.reportId != null) {
          if (replayedRemoves.has(ev.reportId)) continue;
          replayedRemoves.add(ev.reportId);
        }
        next = next.map((s) => {
          if (Number(s.id) !== ev.stopId || !s.live_status) return s;
          const nextCount = Math.max(0, (s.live_status.report_count || 1) - 1);
          return {
            ...s,
            live_status: nextCount <= 0 ? null : { ...s.live_status, report_count: nextCount },
          };
        });
      }
    }
  }

  return options.onlyReported ? next.filter((s) => Boolean(s.live_status)) : next;
}
