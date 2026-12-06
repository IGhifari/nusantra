export const VALID_ROUTE_SORTS = new Set(['fastest', 'cheapest', 'fewest_transfers']);

/**
 * Treats unavailable (null) fares deterministically as the most expensive option
 * without producing NaN when comparing two null fares.
 */
function fareSortValue(route) {
  return typeof route.total_est_fare_idr === 'number' && Number.isFinite(route.total_est_fare_idr)
    ? route.total_est_fare_idr
    : Number.MAX_SAFE_INTEGER;
}

export function compareRoutes(a, b, sort) {
  if (sort === 'cheapest') {
    return (
      fareSortValue(a) - fareSortValue(b) ||
      a.total_est_minutes - b.total_est_minutes ||
      a.transfer_count - b.transfer_count
    );
  }
  if (sort === 'fewest_transfers') {
    return (
      a.transfer_count - b.transfer_count ||
      a.total_est_minutes - b.total_est_minutes ||
      fareSortValue(a) - fareSortValue(b)
    );
  }
  return (
    a.total_est_minutes - b.total_est_minutes ||
    fareSortValue(a) - fareSortValue(b) ||
    a.transfer_count - b.transfer_count
  );
}
