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

export interface ListStopsOptions {
  q?: unknown;
  mode?: unknown;
  hasReports?: boolean;
  limit: number;
  regionCode?: string;
  regionCodes?: string[] | null;
}

export interface FindNearbyStopsOptions {
  lat: number;
  lng: number;
  radius: number;
  limit: number;
  regionCode?: string;
  regionCodes?: string[] | null;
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
}: ListStopsOptions): Promise<StopListRow[]> {
  const effectiveRegions =
    Array.isArray(regionCodes) && regionCodes.length > 0 ? regionCodes : [regionCode];
  const params: Array<string | number | string[]> = [effectiveRegions];
  const where = ['s.is_active = TRUE', 's.region_code = ANY($1::text[])'];

  if (isTransitMode(mode)) {
    params.push(mode);
    where.push(`s.mode = $${params.length}`);
  }
  if (hasReports) {
    where.push('sl.stop_id IS NOT NULL');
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
      array_position($1::text[], s.region_code) ASC,
      LENGTH(s.name) ASC,
      (sl.stop_id IS NOT NULL) DESC,
      s.name ASC,
      s.id ASC
    `;
  }

  params.push(limit);
  const sql = `
    ${LIVE_STATUS_CTE}
    SELECT
      s.id, s.external_id, s.code, s.name, s.mode, s.region_code, s.latitude, s.longitude, s.metadata,
      ${LIVE_STATUS_SELECT}
    FROM stops s
    LEFT JOIN stop_live sl ON sl.stop_id = s.id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${params.length}
  `;
  const { rows } = await pool.query<StopListRow>(sql, params);
  return rows;
}

export async function findNearbyStops({
  lat,
  lng,
  radius,
  limit,
  regionCode = DEFAULT_REGION_CODE,
  regionCodes = null,
}: FindNearbyStopsOptions): Promise<StopNearbyRow[]> {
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
