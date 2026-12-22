const knownModes: ReadonlySet<string> = VALID_MODES;
import { pool } from '../config/db.js';
import { DEFAULT_MODERATION, env } from '../config/env.js';
import { VALID_MODES } from '@transit/shared';
import type { TransitMode } from '@transit/shared';
import { DEFAULT_REGION_CODE } from './region.service.js';
import type {
  PgTimestamp,
  StopDetailRow,
  StopListRow,
  StopNearbyRow,
  StopReportRow,
} from '../types/db.js';

const LIVE_STATUS_CTE = `
  WITH stop_live AS (
    SELECT
      stop_id,
      COUNT(*)::int AS report_count,
      MAX(created_at) AS latest_at,
      (
        SELECT json_build_object('category', r2.category, 'severity', r2.severity)
        FROM active_reports r2
        WHERE r2.stop_id = ar.stop_id
        GROUP BY r2.category, r2.severity
        ORDER BY SUM(1 + r2.upvote_count) DESC, MAX(r2.created_at) DESC
        LIMIT 1
      ) AS top_report
    FROM active_reports ar
    GROUP BY stop_id
  )
`;

const LIVE_STATUS_SELECT = `
  CASE
    WHEN sl.stop_id IS NULL THEN NULL
    ELSE json_build_object(
      'category', sl.top_report->>'category',
      'severity', sl.top_report->>'severity',
      'report_count', sl.report_count,
      'latest_at', sl.latest_at
    )
  END AS live_status
`;

export interface StopSummary {
  dominant_severity: string;
  recent_count: number;
  total_active_count: number;
  latest_at: PgTimestamp | null;
  window_minutes: number;
}

export interface StopDetail {
  stop: StopDetailRow;
  summary: StopSummary | null;
  reports: StopReportRow[];
  resolve_threshold: number;
}

export interface StopBbox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export interface StopCursor {
  hasReport: boolean;
  mode: string;
  name: string;
  id: number;
}

export interface ListStopsResult {
  stops: StopListRow[];
  totalCount: number;
  hasMore: boolean;
  truncated: boolean;
  nextCursor: string | null;
}

export interface ListStopsOptions {
  q?: unknown;
  mode?: unknown;
  hasReports?: boolean;
  limit: number;
  regionCode?: string;
  regionCodes?: string[] | null;
  allActiveRegions?: boolean;
  bbox?: StopBbox | null;
  cursor?: StopCursor | null;
}

export function parseBboxParam(raw: unknown): { bbox?: StopBbox; error?: string } {
  if (raw === undefined || raw === null) return {};
  const str = String(raw).trim();
  if (!str) return {};
  const parts = str.split(',');
  if (parts.length !== 4) {
    return { error: 'Invalid bbox parameter: expected minLng,minLat,maxLng,maxLat' };
  }
  const nums = parts.map((p) => Number(p.trim()));
  if (nums.some((n) => !Number.isFinite(n))) {
    return { error: 'Invalid bbox parameter: coordinates must be finite numbers' };
  }
  const [minLng, minLat, maxLng, maxLat] = nums;
  if (
    minLat < -90 ||
    minLat > 90 ||
    maxLat < -90 ||
    maxLat > 90 ||
    minLng < -180 ||
    minLng > 180 ||
    maxLng < -180 ||
    maxLng > 180
  ) {
    return { error: 'Invalid bbox parameter: coordinates out of WGS84 range' };
  }
  if (minLat >= maxLat || minLng === maxLng) {
    return { error: 'Invalid bbox parameter: minLat must be < maxLat and minLng != maxLng' };
  }
  return { bbox: { minLng, minLat, maxLng, maxLat } };
}

export function encodeStopCursor(cursor: StopCursor): string {
  return Buffer.from(JSON.stringify([cursor.hasReport ? 1 : 0, cursor.mode, cursor.name, cursor.id]), 'utf8').toString(
    'base64url'
  );
}

export function decodeStopCursor(raw: unknown): { cursor?: StopCursor; error?: string } {
  if (raw === undefined || raw === null) return {};
  const str = String(raw).trim();
  if (!str) return {};
  if (str.length > 512) {
    return { error: 'Invalid cursor parameter' };
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.from(str, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed) || parsed.length !== 4) {
      return { error: 'Invalid cursor parameter' };
    }
    const [hr, mode, name, id] = parsed;
    if ((hr !== 0 && hr !== 1) || typeof mode !== 'string' || typeof name !== 'string' || typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
      return { error: 'Invalid cursor parameter' };
    }
    return { cursor: { hasReport: hr === 1, mode, name, id } };
  } catch {
    return { error: 'Invalid cursor parameter' };
  }
}

export interface FindNearbyStopsOptions {
  lat: number;
  lng: number;
  radius: number;
  limit: number;
  regionCode?: string;
  regionCodes?: string[] | null;
  allActiveRegions?: boolean;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function isTransitMode(value: unknown): value is TransitMode {
  return typeof value === 'string' && knownModes.has(value);
}

export async function listStops({
  q,
  mode,
  hasReports,
  limit,
  regionCode = DEFAULT_REGION_CODE,
  regionCodes = null,
  allActiveRegions = false,
  bbox = null,
  cursor = null,
}: ListStopsOptions): Promise<ListStopsResult> {
  const effectiveRegions =
    Array.isArray(regionCodes) && regionCodes.length > 0 ? regionCodes : [regionCode];
  const params: Array<string | number | boolean | string[]> = allActiveRegions ? [] : [effectiveRegions];
  const fromJoin = allActiveRegions
    ? 'FROM stops s INNER JOIN regions rg ON rg.code = s.region_code LEFT JOIN stop_live sl ON sl.stop_id = s.id'
    : 'FROM stops s LEFT JOIN stop_live sl ON sl.stop_id = s.id';
  const where = allActiveRegions
    ? ['s.is_active = TRUE', "rg.status = 'active'"]
    : ['s.is_active = TRUE', 's.region_code = ANY($1::text[])'];

  if (isTransitMode(mode)) {
    params.push(mode);
    where.push(`s.mode = $${params.length}`);
  }
  if (hasReports) {
    where.push('sl.stop_id IS NOT NULL');
  }
  if (bbox) {
    if (bbox.minLng < bbox.maxLng) {
      params.push(bbox.minLng, bbox.minLat, bbox.maxLng, bbox.maxLat);
      const p1 = params.length - 3;
      const p2 = params.length - 2;
      const p3 = params.length - 1;
      const p4 = params.length;
      where.push(`ST_Intersects(s.geom, ST_MakeEnvelope($${p1}, $${p2}, $${p3}, $${p4}, 4326)::geography)`);
    } else {
      // Antimeridian split: [minLng..180] U [-180..maxLng]
      params.push(bbox.minLng, bbox.minLat, bbox.maxLng, bbox.maxLat);
      const p1 = params.length - 3;
      const p2 = params.length - 2;
      const p3 = params.length - 1;
      const p4 = params.length;
      where.push(
        `(ST_Intersects(s.geom, ST_MakeEnvelope($${p1}, $${p2}, 180, $${p4}, 4326)::geography) OR ST_Intersects(s.geom, ST_MakeEnvelope(-180, $${p2}, $${p3}, $${p4}, 4326)::geography))`
      );
    }
  }

  const trimmedQ = typeof q === 'string' ? q.trim() : '';
  let orderBy = '(sl.stop_id IS NOT NULL) DESC, s.mode, s.name, s.id';

  if (trimmedQ.length > 0) {
    const exactLower = trimmedQ.toLowerCase();
    const escaped = escapeLikePattern(trimmedQ);
    params.push(exactLower);
    const exactParam = `$${params.length}`;
    params.push(`${escaped}%`);
    const prefixParam = `$${params.length}`;
    params.push(`%${escaped}%`);
    const containsParam = `$${params.length}`;

    where.push(
      `(s.name ILIKE ${containsParam} ESCAPE '\\' OR COALESCE(s.code, '') ILIKE ${containsParam} ESCAPE '\\')`
    );
    orderBy = `
      CASE
        WHEN LOWER(COALESCE(s.code, '')) = ${exactParam} OR LOWER(s.name) = ${exactParam} THEN 0
        WHEN s.name ILIKE ${prefixParam} ESCAPE '\\' OR COALESCE(s.code, '') ILIKE ${prefixParam} ESCAPE '\\' THEN 1
        ELSE 2
      END ASC,
      ${allActiveRegions ? 's.region_code ASC' : 'array_position($1::text[], s.region_code) ASC'},
      LENGTH(s.name) ASC,
      (sl.stop_id IS NOT NULL) DESC,
      s.name ASC,
      s.id ASC
    `;
  }

  // Base WHERE without cursor for exact total_count across all pages
  const baseWhereSql = where.join(' AND ');
  const pageWhere = [...where];
  if (cursor && trimmedQ.length === 0) {
    params.push(cursor.hasReport, cursor.mode, cursor.name, cursor.id);
    const pHr = params.length - 3;
    const pMode = params.length - 2;
    const pName = params.length - 1;
    const pId = params.length;
    // Matches ORDER BY (sl.stop_id IS NOT NULL) DESC, s.mode ASC, s.name ASC, s.id ASC
    pageWhere.push(
      `(
        ((sl.stop_id IS NOT NULL) < $${pHr}::boolean)
        OR ((sl.stop_id IS NOT NULL) = $${pHr}::boolean AND (s.mode, s.name, s.id) > ($${pMode}::text, $${pName}::text, $${pId}::bigint))
      )`
    );
  }

  params.push(limit + 1);
  const limitParam = `$${params.length}`;
  const sql = `
    ${LIVE_STATUS_CTE}
    SELECT
      s.id, s.external_id, s.code, s.name, s.mode, s.region_code, s.latitude, s.longitude, s.metadata,
      ${LIVE_STATUS_SELECT},
      ${cursor ? 'NULL::int' : 'COUNT(*) OVER()::int'} AS _total_count
    ${fromJoin}
    WHERE ${pageWhere.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT ${limitParam}
  `;
  const { rows } = await pool.query<StopListRow & { _total_count: number | null }>(sql, params);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const stops: StopListRow[] = pageRows.map(({ _total_count: _ignored, ...rest }) => rest);

  let totalCount = 0;
  if (!cursor) {
    totalCount = rows.length > 0 && rows[0]._total_count !== null ? rows[0]._total_count : 0;
  } else {
    // Only when paginating with cursor: exact base count uses the same filter params (minus cursor + limit)
    const countParams = params.slice(0, params.length - 5);
    const countRes = await pool.query<{ total: number }>(
      `${LIVE_STATUS_CTE} SELECT COUNT(*)::int AS total ${fromJoin} WHERE ${baseWhereSql}`,
      countParams
    );
    totalCount = countRes.rows[0]?.total ?? 0;
  }

  let nextCursor: string | null = null;
  if (hasMore && trimmedQ.length === 0 && stops.length > 0) {
    const last = stops[stops.length - 1];
    nextCursor = encodeStopCursor({
      hasReport: last.live_status !== null,
      mode: last.mode,
      name: last.name,
      id: Number(last.id),
    });
  }

  return {
    stops,
    totalCount,
    hasMore,
    truncated: hasMore,
    nextCursor,
  };
}

export async function findNearbyStops({
  lat,
  lng,
  radius,
  limit,
  regionCode = DEFAULT_REGION_CODE,
  regionCodes = null,
  allActiveRegions = false,
}: FindNearbyStopsOptions): Promise<StopNearbyRow[]> {
  if (allActiveRegions) {
    const sql = `
      ${LIVE_STATUS_CTE}
      SELECT
        s.id, s.external_id, s.code, s.name, s.mode, s.region_code, s.latitude, s.longitude, s.metadata,
        ROUND(ST_Distance(s.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography))::int AS distance_m,
        ${LIVE_STATUS_SELECT}
      FROM stops s
      INNER JOIN regions rg ON rg.code = s.region_code
      LEFT JOIN stop_live sl ON sl.stop_id = s.id
      WHERE s.is_active = TRUE
        AND rg.status = 'active'
        AND ST_DWithin(s.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
      ORDER BY distance_m ASC, s.id ASC
      LIMIT $4
    `;
    const { rows } = await pool.query<StopNearbyRow>(sql, [lng, lat, radius, limit]);
    return rows;
  }
  const effectiveRegions =
    Array.isArray(regionCodes) && regionCodes.length > 0 ? regionCodes : [regionCode];
  const sql = `
    ${LIVE_STATUS_CTE}
    SELECT
      s.id, s.external_id, s.code, s.name, s.mode, s.region_code, s.latitude, s.longitude, s.metadata,
      ROUND(ST_Distance(s.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography))::int AS distance_m,
      ${LIVE_STATUS_SELECT}
    FROM stops s
    LEFT JOIN stop_live sl ON sl.stop_id = s.id
    WHERE s.is_active = TRUE
      AND s.region_code = ANY($5::text[])
      AND ST_DWithin(s.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
    ORDER BY distance_m ASC, s.id ASC
    LIMIT $4
  `;
  const { rows } = await pool.query<StopNearbyRow>(sql, [lng, lat, radius, limit, effectiveRegions]);
  return rows;
}

export async function getStopDetail(id: number): Promise<StopDetail | null> {
  const stopRes = await pool.query<StopDetailRow>(
    'SELECT id, external_id, code, name, mode, region_code, latitude, longitude, metadata FROM stops WHERE id = $1 AND is_active = TRUE',
    [id]
  );
  if (stopRes.rows.length === 0) {
    return null;
  }

  const reportsRes = await pool.query<StopReportRow>(
    `SELECT id, category, severity, note, upvote_count, abuse_flag_count, resolve_count, created_at, expires_at
     FROM active_reports
     WHERE stop_id = $1
     ORDER BY (upvote_count * 10 - EXTRACT(EPOCH FROM (NOW() - created_at)) / 60.0) DESC, created_at DESC
     LIMIT 30`,
    [id]
  );

  const recent30 = reportsRes.rows.filter(
    (r) => Date.now() - new Date(r.created_at).getTime() <= 30 * 60 * 1000
  );
  const latestAt =
    reportsRes.rows.length > 0
      ? reportsRes.rows.reduce(
          (max, r) => (new Date(r.created_at).getTime() > new Date(max).getTime() ? r.created_at : max),
          reportsRes.rows[0].created_at
        )
      : null;

  let summary: StopSummary | null = null;
  if (recent30.length > 0) {
    const freq = new Map<string, number>();
    for (const r of recent30) {
      freq.set(r.severity, (freq.get(r.severity) || 0) + 1 + r.upvote_count);
    }
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) {
      summary = {
        dominant_severity: top[0],
        recent_count: recent30.length,
        total_active_count: reportsRes.rows.length,
        latest_at: latestAt,
        window_minutes: 30,
      };
    }
  }

  return {
    stop: stopRes.rows[0],
    summary,
    reports: reportsRes.rows,
    resolve_threshold:
      env.moderation?.resolveThreshold ?? DEFAULT_MODERATION.resolveThreshold ?? 2,
  };
}
