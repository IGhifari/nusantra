import { pool } from '../config/db.js';

export const DEFAULT_REGION_CODE = 'jabodetabek';
export const SUPPORTED_ROUTING_TIMEZONE = 'Asia/Jakarta';
export const REGION_SLUG_RE = /^[a-z0-9_]+$/;

const MODE_ORDER = [
  'krl',
  'transjakarta',
  'mrt',
  'lrt',
  'bus_bodetabek',
  'ka_lokal',
  'mjt',
  'krl_diy',
  'ka_yia',
  'trans_jogja',
];

export function isValidRegionSlug(value) {
  return typeof value === 'string' && REGION_SLUG_RE.test(value);
}

/**
 * Validates optional ?region= query parameter.
 * - Omitted / empty -> defaults to 'jabodetabek' (backward-compatible).
 * - Non-empty -> must match strict slug format and exist in `regions` table, else 400.
 */
export async function resolveRegionParam(rawRegion) {
  if (rawRegion === undefined || rawRegion === null) {
    return { regionCode: DEFAULT_REGION_CODE };
  }
  const trimmed = String(rawRegion).trim();
  if (trimmed === '') {
    return { regionCode: DEFAULT_REGION_CODE };
  }
  if (!isValidRegionSlug(trimmed)) {
    return {
      status: 400,
      error:
        'Format parameter wilayah (region) tidak valid. Gunakan huruf kecil, angka, dan garis bawah.',
    };
  }

  const res = await pool.query(
    'SELECT code, name, island, timezone, status FROM regions WHERE code = $1',
    [trimmed]
  );
  if (res.rowCount === 0) {
    return {
      status: 400,
      error: `Wilayah "${trimmed}" tidak ditemukan.`,
    };
  }
  return { regionCode: res.rows[0].code, region: res.rows[0] };
}

/**
 * Lists all regions with active route/stop counts and available modes in deterministic order.
 */
export async function listRegions() {
  const { rows } = await pool.query(`
    WITH active_routes AS (
      SELECT
        region_code,
        COUNT(*)::int AS active_routes_count,
        ARRAY_AGG(DISTINCT mode) AS route_modes
      FROM routes
      WHERE is_active = TRUE
      GROUP BY region_code
    ),
    active_stops AS (
      SELECT
        region_code,
        COUNT(*)::int AS active_stops_count,
        ARRAY_AGG(DISTINCT mode) AS stop_modes
      FROM stops
      WHERE is_active = TRUE
      GROUP BY region_code
    )
    SELECT
      r.code,
      r.name,
      r.island,
      r.timezone,
      r.center_lat,
      r.center_lng,
      r.default_zoom,
      r.status,
      COALESCE(ar.active_routes_count, 0)::int AS active_routes_count,
      COALESCE(ast.active_stops_count, 0)::int AS active_stops_count,
      COALESCE(ar.route_modes, ARRAY[]::text[]) AS route_modes,
      COALESCE(ast.stop_modes, ARRAY[]::text[]) AS stop_modes
    FROM regions r
    LEFT JOIN active_routes ar ON ar.region_code = r.code
    LEFT JOIN active_stops ast ON ast.region_code = r.code
    ORDER BY
      CASE r.status
        WHEN 'active' THEN 1
        WHEN 'beta' THEN 2
        ELSE 3
      END,
      r.code ASC
  `);

  return rows.map((row) => {
    const modeSet = new Set([...(row.route_modes || []), ...(row.stop_modes || [])]);
    const availableModes = MODE_ORDER.filter((m) => modeSet.has(m));
    return {
      code: row.code,
      name: row.name,
      island: row.island,
      timezone: row.timezone,
      center: {
        lat: Number(row.center_lat),
        lng: Number(row.center_lng),
      },
      default_zoom: Number(row.default_zoom),
      status: row.status,
      active_routes_count: Number(row.active_routes_count),
      active_stops_count: Number(row.active_stops_count),
      available_modes: availableModes,
    };
  });
}
