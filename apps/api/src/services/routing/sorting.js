export const VALID_ROUTE_SORTS = new Set(['fastest', 'cheapest', 'fewest_transfers']);

export function compareRoutes(a, b, sort) {
  if (sort === 'cheapest') {
    return (
      a.total_est_fare_idr - b.total_est_fare_idr ||
      a.total_est_minutes - b.total_est_minutes ||
      a.transfer_count - b.transfer_count
    );
  }
  if (sort === 'fewest_transfers') {
    return (
      a.transfer_count - b.transfer_count ||
      a.total_est_minutes - b.total_est_minutes ||
      a.total_est_fare_idr - b.total_est_fare_idr
    );
  }
  return (
    a.total_est_minutes - b.total_est_minutes ||
    a.total_est_fare_idr - b.total_est_fare_idr ||
    a.transfer_count - b.transfer_count
  );
}
