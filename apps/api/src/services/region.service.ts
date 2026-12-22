import { MODE_ORDER } from '@transit/shared';
import type { Coordinates, CoverageClass, RegionCoverage } from '@transit/shared';
import { pool } from '../config/db.js';
import type { RegionCodeRow, RegionListRow, RegionLookupRow } from '../types/db.js';

export { MODE_ORDER };

export const DEFAULT_REGION_CODE = 'jabodetabek';
export const ALL_REGIONS_SENTINEL = 'all';
export const SUPPORTED_ROUTING_TIMEZONE = 'Asia/Jakarta';
export const REGION_SLUG_RE = /^[a-z0-9_]+$/;
export const MAX_REGIONS_PARAM = 30;

// Connected transit corridors where cross-region links exist in the DB graph.
// Java spine: Jabodetabek <-> Bandung Raya (CG/Whoosh/GJ) <-> Semarang Raya (KG/JM) <-> Yogyakarta�?"Solo (LD/FU/JM)
//              <-> Surabaya Raya (SC/AE/PN/PW/JG) <-> Bali (feri Ketapang�?"Gilimanuk).
// Sumatra bus bridge (049): Aceh <-> Sumut (Bus Banda Aceh�?"Medan) <-> Riau (Bus Medan�?"Pekanbaru).
// Kalimantan west-central bridge (051): Kalbar <-> Kalteng (DAMRI) <-> Kalsel (DAMRI KM6 transfer �%450 m).
// Any other unconnected region (e.g., sumbar, kaltim, dummy test regions such as semarang_fixture) remains strictly isolated (HTTP 400).
export const CONNECTED_REGION_GROUPS = Object.freeze([
  Object.freeze(['bandung_raya', 'diy_solo', 'jabodetabek', 'semarang_raya', 'surabaya_raya', 'madura', 'bali', 'lombok', 'sumbawa', 'sumbagsel', 'jambi']),
  Object.freeze(['aceh', 'sumut', 'riau']),
  Object.freeze(['kalbar', 'kalteng', 'kalsel', 'kaltim']),
]);

export interface RegionError {
  status: number;
  error: string;
  regionCode?: undefined;
  region?: undefined;
  regionCodes?: undefined;
  allActive?: undefined;
}

export interface RegionParamSuccess {
  regionCode: string;
  region?: RegionLookupRow;
  status?: undefined;
  error?: undefined;
}

export interface RegionsParamSuccess {
  regionCodes: string[];
  allActive?: boolean;
  status?: undefined;
  error?: undefined;
}

export interface RegionListItem {
  coverage: RegionCoverage;
  code: string;
  name: string;
  island: string;
  timezone: string;
  center: Coordinates;
  default_zoom: number;
  status: string;
  active_routes_count: number;
  active_stops_count: number;
  available_modes: string[];
}

export function areRegionsConnected(
  regionA: string | null | undefined,
  regionB: string | null | undefined
): boolean {
  if (!regionA || !regionB) return false;
  if (regionA === regionB) return true;
  return CONNECTED_REGION_GROUPS.some(
    (group) => group.includes(regionA) && group.includes(regionB)
  );
}

export function getConnectedRegionCodes(regionCode?: string | null): string[] {
  const code = String(regionCode || DEFAULT_REGION_CODE).trim();
  const group = CONNECTED_REGION_GROUPS.find((g) => g.includes(code));
  return group ? [...group] : [code];
}

// MODE_ORDER is imported and re-exported from @transit/shared.

// Regions that observe WITA (Asia/Makassar, UTC+8). Extend when a new
// WITA network region is activated �?" keep in sync with `regions.timezone`.
export const WITA_REGION_CODES: ReadonlySet<string> = Object.freeze(new Set(['bali', 'lombok', 'sumbawa', 'timor', 'kaltim', 'kalsel', 'kaltara', 'sulsel', 'sulut', 'sulteng', 'sultra']));
export const WIT_REGION_CODES: ReadonlySet<string> = Object.freeze(new Set(['malut', 'maluku', 'sorong', 'cenderawasih']));

export function isWitaRegion(regionCode: string): boolean {
  return WITA_REGION_CODES.has(regionCode);
}

export function isWitRegion(regionCode: string): boolean {
  return WIT_REGION_CODES.has(regionCode);
}

export function regionTimeZone(regionCode?: string): string {
  if (regionCode !== undefined && isWitRegion(regionCode)) return 'Asia/Jayapura';
  if (regionCode !== undefined && isWitaRegion(regionCode)) return 'Asia/Makassar';
  return SUPPORTED_ROUTING_TIMEZONE;
}

export function isValidRegionSlug(value: unknown): value is string {
  return typeof value === 'string' && REGION_SLUG_RE.test(value);
}

/**
 * Validates optional ?region= query parameter.
 * - Omitted / empty -> defaults to 'jabodetabek' (backward-compatible).
 * - Non-empty -> must match strict slug format and exist in `regions` table, else 400.
 */
export async function resolveRegionParam(rawRegion?: unknown): Promise<RegionParamSuccess | RegionError> {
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

  const res = await pool.query<RegionLookupRow>(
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
 * Validates comma-separated ?regions= query parameter (e.g., ?regions=jabodetabek,bandung_raya).
 * Returns { regionCodes } or { status: 400, error }.
 */
export async function resolveRegionsParam(
  rawRegions?: unknown,
  options?: { expandAll?: boolean }
): Promise<RegionsParamSuccess | RegionError> {
  const rawString = rawRegions === undefined || rawRegions === null ? '' : String(rawRegions);
  const trimmedRaw = rawString.trim();
  if (trimmedRaw === '') {
    return { regionCodes: [DEFAULT_REGION_CODE] };
  }

  const parts = trimmedRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return {
      status: 400,
      error:
        'Format parameter wilayah (regions) tidak valid. Gunakan huruf kecil, angka, dan garis bawah.',
    };
  }

  if (parts.includes(ALL_REGIONS_SENTINEL)) {
    if (parts.length > 1) {
      return {
        status: 400,
        error: 'Parameter wilayah (regions) tidak boleh mencampur "all" dengan kode wilayah lain.',
      };
    }
    if (options?.expandAll === false) {
      return { regionCodes: [], allActive: true };
    }
    const activeRes = await pool.query<RegionCodeRow>(
      "SELECT code FROM regions WHERE status = 'active' ORDER BY code"
    );
    return { regionCodes: activeRes.rows.map((r) => r.code), allActive: true };
  }

  if (parts.length > MAX_REGIONS_PARAM * 2) {
    return {
      status: 400,
      error: `Jumlah parameter wilayah (regions) melebihi batas maksimal (${MAX_REGIONS_PARAM}).`,
    };
  }

  const unique = [...new Set(parts)];
  if (unique.length > MAX_REGIONS_PARAM) {
    return {
      status: 400,
      error: `Jumlah parameter wilayah (regions) melebihi batas maksimal (${MAX_REGIONS_PARAM}).`,
    };
  }
  for (const slug of unique) {
    if (!isValidRegionSlug(slug)) {
      return {
        status: 400,
        error:
          'Format parameter wilayah (regions) tidak valid. Gunakan huruf kecil, angka, dan garis bawah.',
      };
    }
  }

  const res = await pool.query<RegionCodeRow>(
    'SELECT code FROM regions WHERE code = ANY($1::text[])',
    [unique]
  );
  const found = new Set(res.rows.map((r) => r.code));
  const missing = unique.find((slug) => !found.has(slug));
  if (missing) {
    return {
      status: 400,
      error: `Wilayah "${missing}" tidak ditemukan.`,
    };
  }
  return { regionCodes: unique };
}

export function classifyCoverage(routes: number, stops: number): CoverageClass {
  if (!routes) return 'unavailable';
  if (routes === 1) return 'limited_corridor';
  return routes >= 8 && stops >= 100 ? 'broader_network' : 'partial_network';
}

/**
 * Lists all regions with active route/stop counts and available modes in deterministic order.
 */
export async function listRegions(): Promise<RegionListItem[]> {
  const { rows } = await pool.query<RegionListRow>(`
    WITH membership AS (
      SELECT s.region_code, s.id AS stop_id, rs.route_id
      FROM route_stops rs
      JOIN stops s ON s.id = rs.stop_id AND s.is_active
      JOIN routes r ON r.id = rs.route_id AND r.is_active
    ), scheduled AS (
      SELECT route_id, bool_or(time_estimated) AS estimated
      FROM (
        SELECT route_id, time_estimated FROM route_trip_stops
        UNION ALL SELECT route_id, false FROM route_trip_calls
      ) trips GROUP BY route_id
    ), windows AS (
      SELECT route_id, bool_or(is_assumed) AS assumed, bool_or(NOT is_assumed) AS strict_hours
      FROM route_service_windows GROUP BY route_id
    ), served AS (
      SELECT m.region_code, count(DISTINCT m.stop_id)::int AS served_stops,
        count(DISTINCT m.route_id)::int AS served_active_routes,
        count(DISTINCT t.route_id)::int AS scheduled_routes,
        count(DISTINCT m.route_id) FILTER (WHERE t.estimated)::int AS estimated_time_routes,
        count(DISTINCT m.route_id) FILTER (WHERE w.strict_hours)::int AS strict_window_routes,
        count(DISTINCT m.route_id) FILTER (WHERE w.assumed)::int AS assumed_window_routes
      FROM membership m
      LEFT JOIN scheduled t USING (route_id)
      LEFT JOIN windows w USING (route_id)
      GROUP BY m.region_code
    ), fare_counts AS (
      SELECT region_code, count(*)::int AS active_fare_rules,
        count(*) FILTER (WHERE base_fare_idr = 0)::int AS zero_base_fare_rules
      FROM fares WHERE is_active GROUP BY region_code
    ), active_routes AS (
      SELECT
        region_code,
        COUNT(*) FILTER (WHERE is_active)::int AS active_routes_count,
        COUNT(*) FILTER (WHERE NOT is_active)::int AS inactive_owned_routes,
        ARRAY_AGG(DISTINCT mode) FILTER (WHERE is_active) AS route_modes
      FROM routes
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
      COALESCE(ar.inactive_owned_routes, 0) AS inactive_owned_routes,
      COALESCE(s.served_active_routes, 0) AS served_active_routes,
      COALESCE(s.served_stops, 0) AS served_stops,
      COALESCE(s.scheduled_routes, 0) AS scheduled_routes,
      COALESCE(s.estimated_time_routes, 0) AS estimated_time_routes,
      COALESCE(s.strict_window_routes, 0) AS strict_window_routes,
      COALESCE(s.assumed_window_routes, 0) AS assumed_window_routes,
      COALESCE(f.active_fare_rules, 0) AS active_fare_rules,
      COALESCE(f.zero_base_fare_rules, 0) AS zero_base_fare_rules,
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
    LEFT JOIN served s ON s.region_code = r.code
    LEFT JOIN fare_counts f ON f.region_code = r.code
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
      coverage: {
        classification: classifyCoverage(row.served_active_routes, row.served_stops),
        served_active_routes: row.served_active_routes,
        served_stops: row.served_stops,
        inactive_owned_routes: row.inactive_owned_routes,
        confidence: {
          scheduled_routes: row.scheduled_routes,
          estimated_time_routes: row.estimated_time_routes,
          strict_window_routes: row.strict_window_routes,
          assumed_window_routes: row.assumed_window_routes,
          active_fare_rules: row.active_fare_rules,
          zero_base_fare_rules: row.zero_base_fare_rules,
          headway_verification: 'unknown',
          fare_verification: 'unknown',
        },
      },
    };
  });
}
