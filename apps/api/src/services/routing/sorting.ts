import type { RouteSummary } from './types.js';
export const VALID_ROUTE_SORTS = new Set(['fastest', 'cheapest', 'fewest_transfers']);

/**
 * Treats unavailable (null) fares deterministically as the most expensive option
 * without producing NaN when comparing two null fares.
 */
function fareSortValue(route: RouteSummary) {
  return typeof route.total_est_fare_idr === 'number' && Number.isFinite(route.total_est_fare_idr)
    ? route.total_est_fare_idr
    : Number.MAX_SAFE_INTEGER;
}

function effectiveMinutes(route: RouteSummary) {
  const base = Number(route?.total_est_minutes) || 0;
  const virtualPenalty = Number(route?.disruption_avoidance?.virtual_penalty_minutes) || 0;
  return base + virtualPenalty;
}

export function compareRoutes(a: RouteSummary, b: RouteSummary, sort?: string) {
  if (sort === 'cheapest') {
    return (
      fareSortValue(a) - fareSortValue(b) ||
      effectiveMinutes(a) - effectiveMinutes(b) ||
      a.transfer_count - b.transfer_count
    );
  }
  if (sort === 'fewest_transfers') {
    return (
      a.transfer_count - b.transfer_count ||
      effectiveMinutes(a) - effectiveMinutes(b) ||
      fareSortValue(a) - fareSortValue(b)
    );
  }
  return (
    effectiveMinutes(a) - effectiveMinutes(b) ||
    fareSortValue(a) - fareSortValue(b) ||
    a.transfer_count - b.transfer_count
  );
}
