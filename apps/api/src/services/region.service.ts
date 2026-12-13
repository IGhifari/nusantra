import type { Coordinates } from '@transit/shared';
import { pool } from '../config/db.js';
import type { RegionCodeRow, RegionListRow, RegionLookupRow } from '../types/db.js';

export const DEFAULT_REGION_CODE = 'jabodetabek';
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
  Object.freeze(['bandung_raya', 'diy_solo', 'jabodetabek', 'semarang_raya', 'surabaya_raya', 'bali', 'sumbagsel']),
  Object.freeze(['aceh', 'sumut', 'riau']),
  Object.freeze(['kalbar', 'kalteng', 'kalsel']),
]);

export interface RegionError {
  status: number;
  error: string;
  regionCode?: undefined;
  region?: undefined;
  regionCodes?: undefined;
}

export interface RegionParamSuccess {
  regionCode: string;
  region?: RegionLookupRow;
  status?: undefined;
  error?: undefined;
}

export interface RegionsParamSuccess {
  regionCodes: string[];
  status?: undefined;
  error?: undefined;
}

export interface RegionListItem {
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

export const MODE_ORDER: string[] = [
  'krl',
  'transjakarta',
  'mrt',
  'lrt',
  'bus_bodetabek',
  'ka_lokal',
  'ka_bandara',
  'mjt',
  'tmb',
  'whoosh',
  'trans_cirebon',
  'damri',
  'krl_diy',
  'ka_yia',
  'trans_jogja',
  'trans_semarang',
  'trans_jateng',
  'batik_solo_trans',
  'trans_banyumas',
  'suroboyo_bus',
  'trans_jatim',
  'trans_metro_dewata',
  'trans_sarbagita',
  'kapal_feri',
  'bus_antarkota',
  'trans_metro_pekanbaru',
  'bacitra',
  'trans_banjarbakula',
];

// Regions that observe WITA (Asia/Makassar, UTC+8). Extend when a new
// WITA network region is activated �?" keep in sync with `regions.timezone`.
export const WITA_REGION_CODES: ReadonlySet<string> = Object.freeze(new Set(['bali', 'kaltim', 'kalsel']));

export function isWitaRegion(regionCode: string): boolean {
  return WITA_REGION_CODES.has(regionCode);
}

export function regionTimeZone(regionCode?: string): string {
  return (regionCode !== undefined && isWitaRegion(regionCode)) ? 'Asia/Makassar' : SUPPORTED_ROUTING_TIMEZONE;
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
export async function resolveRegionsParam(rawRegions?: unknown): Promise<RegionsParamSuccess | RegionError> {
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

/**
 * Lists all regions with active route/stop counts and available modes in deterministic order.
 */
export async function listRegions(): Promise<RegionListItem[]> {
  const { rows } = await pool.query<RegionListRow>(`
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
