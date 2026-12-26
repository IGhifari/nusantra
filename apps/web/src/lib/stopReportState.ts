import type { Report, StopDetail } from '../types/transit';

export const SUMMARY_WINDOW_MS = 30 * 60 * 1000;

export function isReportActiveAt(report: Pick<Report, 'expires_at'>, nowMs: number): boolean {
  if (!report.expires_at) return true;
  const expiresAtMs = Date.parse(report.expires_at);
  if (!Number.isFinite(expiresAtMs)) return true;
  return expiresAtMs > nowMs;
}

export function filterActiveReports(reports: readonly Report[], nowMs = Date.now()): Report[] {
  return reports.filter((r) => isReportActiveAt(r, nowMs));
}

export function buildSummaryFromReports(
  reports: readonly Report[],
  nowMs = Date.now()
): StopDetail['summary'] {
  const active = filterActiveReports(reports, nowMs);
  if (active.length === 0) return null;

  const recent30 = active.filter((r) => {
    const createdMs = Date.parse(r.created_at);
    return Number.isFinite(createdMs) && nowMs - createdMs <= SUMMARY_WINDOW_MS;
  });
  if (recent30.length === 0) return null;

  const latestAt = active.reduce((max, r) => {
    const curMs = Date.parse(r.created_at);
    const maxMs = Date.parse(max);
    return Number.isFinite(curMs) && (!Number.isFinite(maxMs) || curMs > maxMs) ? r.created_at : max;
  }, active[0].created_at);

  const freq = new Map<string, number>();
  for (const r of recent30) {
    freq.set(r.severity, (freq.get(r.severity) || 0) + 1 + (r.upvote_count || 0));
  }
  const [topSeverity] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    dominant_severity: topSeverity,
    recent_count: recent30.length,
    total_active_count: active.length,
    latest_at: latestAt,
    window_minutes: 30,
  };
}

/**
 * Returns milliseconds until the soonest report expiration or 30-minute summary window rollover,
 * or null if no future transition is pending.
 */
export function getNextReportTransitionMs(
  reports: readonly Report[],
  nowMs = Date.now()
): number | null {
  let soonestDelta: number | null = null;

  for (const r of reports) {
    const expiresMs = r.expires_at ? Date.parse(r.expires_at) : Number.NaN;
    if (Number.isFinite(expiresMs) && expiresMs > nowMs) {
      const delta = expiresMs - nowMs;
      if (soonestDelta === null || delta < soonestDelta) soonestDelta = delta;
    }

    const createdMs = Date.parse(r.created_at);
    if (Number.isFinite(createdMs)) {
      const windowEndMs = createdMs + SUMMARY_WINDOW_MS;
      if (windowEndMs > nowMs) {
        const delta = windowEndMs - nowMs;
        if (soonestDelta === null || delta < soonestDelta) soonestDelta = delta;
      }
    }
  }

  return soonestDelta === null ? null : Math.max(50, soonestDelta + 25);
}

/**
 * Merges an authoritative HTTP stop snapshot with WebSocket events that arrived while
 * the HTTP request was in flight, avoiding duplicates and honoring removals.
 */
export function reconcileStopReports(
  snapshotReports: readonly Report[],
  pendingAdded: readonly Report[],
  pendingRemovedIds: ReadonlySet<number>,
  nowMs = Date.now()
): Report[] {
  const byId = new Map<number, Report>();
  const ordered: Report[] = [];

  // Newer WS additions first (matching newest-first UI order)
  for (const rep of pendingAdded) {
    const numId = Number(rep.id);
    if (!Number.isFinite(numId) || pendingRemovedIds.has(numId) || byId.has(numId)) continue;
    if (!isReportActiveAt(rep, nowMs)) continue;
    byId.set(numId, rep);
    ordered.push(rep);
  }

  for (const rep of snapshotReports) {
    const numId = Number(rep.id);
    if (!Number.isFinite(numId) || pendingRemovedIds.has(numId) || byId.has(numId)) continue;
    if (!isReportActiveAt(rep, nowMs)) continue;
    byId.set(numId, rep);
    ordered.push(rep);
  }

  return ordered;
}
