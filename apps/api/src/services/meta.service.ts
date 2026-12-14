import { pool } from '../config/db.js';
import type {
  CountRow,
  DataSourceMetadataRow,
  ModeCountRow,
  ServiceHoursRow,
} from '../types/db.js';
import { DEFAULT_REGION_CODE, MODE_ORDER } from './region.service.js';

interface ModeCoverage {
  routes: number;
  stops: number;
}

export interface DataSourcesMetadata {
  sources: DataSourceMetadataRow[];
  coverage: {
    total_routes: number;
    total_stops: number;
    total_transfers: number;
    by_mode: Record<string, ModeCoverage>;
  };
  service_hours: {
    routes_with_windows: number;
    assumed_routes: number;
  };
  last_verified_at: string | null;
}

export async function getDataSourcesMetadata(
  regionCode: string | string[] = DEFAULT_REGION_CODE
): Promise<DataSourcesMetadata> {
  const regionCodes =
    Array.isArray(regionCode) && regionCode.length > 0
      ? regionCode
      : [regionCode || DEFAULT_REGION_CODE];

  const [sourcesRes, routesRes, stopsRes, transfersRes, windowsRes] = await Promise.all([
    pool.query<DataSourceMetadataRow>(
      `
      SELECT
        code,
        mode,
        region_code,
        service_label,
        source_name,
        source_url,
        license,
        TO_CHAR(verified_at, 'YYYY-MM-DD') AS verified_at,
        coverage_notes,
        doc_path,
        status
      FROM data_sources
      WHERE region_code = ANY($1::text[])
      ORDER BY
        COALESCE(array_position($2::text[], mode), 999),
        code
    `,
      [regionCodes, [...MODE_ORDER]]
    ),
    pool.query<ModeCountRow>(
      `
      SELECT mode, COUNT(*)::int AS count
      FROM routes
      WHERE is_active = TRUE AND region_code = ANY($1::text[])
      GROUP BY mode
    `,
      [regionCodes]
    ),
    pool.query<ModeCountRow>(
      `
      SELECT mode, COUNT(*)::int AS count
      FROM stops
      WHERE is_active = TRUE AND region_code = ANY($1::text[])
      GROUP BY mode
    `,
      [regionCodes]
    ),
    pool.query<CountRow>(
      `
      SELECT COUNT(*)::int AS count
      FROM transfers t
      JOIN stops s1 ON s1.id = t.from_stop_id
      JOIN stops s2 ON s2.id = t.to_stop_id
      WHERE s1.region_code = ANY($1::text[]) AND s2.region_code = ANY($1::text[])
    `,
      [regionCodes]
    ),
    pool.query<ServiceHoursRow>(
      `
      SELECT
        COUNT(DISTINCT rsw.route_id)::int AS routes_with_windows,
        COUNT(DISTINCT rsw.route_id) FILTER (WHERE rsw.is_assumed)::int AS assumed_routes
      FROM route_service_windows rsw
      JOIN routes r ON r.id = rsw.route_id
      WHERE r.region_code = ANY($1::text[])
    `,
      [regionCodes]
    ),
  ]);

  const byMode: Record<string, ModeCoverage> = Object.fromEntries(
    MODE_ORDER.map((mode) => [mode, { routes: 0, stops: 0 }])
  );

  let totalRoutes = 0;
  for (const row of routesRes.rows) {
    if (!byMode[row.mode]) byMode[row.mode] = { routes: 0, stops: 0 };
    byMode[row.mode].routes = row.count;
    totalRoutes += row.count;
  }

  let totalStops = 0;
  for (const row of stopsRes.rows) {
    if (!byMode[row.mode]) byMode[row.mode] = { routes: 0, stops: 0 };
    byMode[row.mode].stops = row.count;
    totalStops += row.count;
  }

  const sources = sourcesRes.rows;
  let lastVerifiedAt: string | null = null;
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
