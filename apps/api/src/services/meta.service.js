import { pool } from '../config/db.js';

export async function getDataSourcesMetadata() {
  const [sourcesRes, routesRes, stopsRes, transfersRes, windowsRes] = await Promise.all([
    pool.query(`
      SELECT
        code,
        mode,
        service_label,
        source_name,
        source_url,
        license,
        TO_CHAR(verified_at, 'YYYY-MM-DD') AS verified_at,
        coverage_notes,
        doc_path,
        status
      FROM data_sources
      ORDER BY
        CASE mode
          WHEN 'krl' THEN 1
          WHEN 'transjakarta' THEN 2
          WHEN 'mrt' THEN 3
          WHEN 'lrt' THEN 4
          ELSE 5
        END,
        code
    `),
    pool.query(`
      SELECT mode, COUNT(*)::int AS count
      FROM routes
      WHERE is_active = TRUE
      GROUP BY mode
    `),
    pool.query(`
      SELECT mode, COUNT(*)::int AS count
      FROM stops
      WHERE is_active = TRUE
      GROUP BY mode
    `),
    pool.query('SELECT COUNT(*)::int AS count FROM transfers'),
    pool.query(`
      SELECT
        COUNT(DISTINCT route_id)::int AS routes_with_windows,
        COUNT(DISTINCT route_id) FILTER (WHERE is_assumed)::int AS assumed_routes
      FROM route_service_windows
    `),
  ]);

  const byMode = {
    krl: { routes: 0, stops: 0 },
    transjakarta: { routes: 0, stops: 0 },
    mrt: { routes: 0, stops: 0 },
    lrt: { routes: 0, stops: 0 },
  };

  let totalRoutes = 0;
  for (const row of routesRes.rows) {
    if (byMode[row.mode]) byMode[row.mode].routes = row.count;
    totalRoutes += row.count;
  }

  let totalStops = 0;
  for (const row of stopsRes.rows) {
    if (byMode[row.mode]) byMode[row.mode].stops = row.count;
    totalStops += row.count;
  }

  const sources = sourcesRes.rows;
  let lastVerifiedAt = null;
  for (const src of sources) {
    if (src.verified_at && (!lastVerifiedAt || src.verified_at > lastVerifiedAt)) {
      lastVerifiedAt = src.verified_at;
    }
  }

  return {
    sources,
    coverage: {
      total_routes: totalRoutes,
      total_stops: totalStops,
      total_transfers: transfersRes.rows[0]?.count ?? 0,
      by_mode: byMode,
    },
    service_hours: {
      routes_with_windows: windowsRes.rows[0]?.routes_with_windows ?? 0,
      assumed_routes: windowsRes.rows[0]?.assumed_routes ?? 0,
    },
    last_verified_at: lastVerifiedAt,
  };
}
