import { lookup } from '@transit/shared';
import type { NetworkStop, StopPenalty, PathStep, RouteLeg, DisruptionContext } from './types.js';
import { pool } from '../../config/db.js';

/**
 * Virtual Dijkstra priority penalties (in minutes) per active report severity.
 * Applied ONLY to Dijkstra priority cost — never added to actual travel time.
 * 'lengang' is normal/uncrowded and receives 0 penalty (ignored).
 */
export const DISRUPTION_PENALTY_MINUTES = Object.freeze({
  jalur_terganggu: 35,
  keterlambatan: 20,
  lainnya: 15,
  penuh_sesak: 18,
  ramai: 6,
  lengang: 0,
});

export function getSeverityPenaltyMinutes(severity: unknown) {
  if (typeof severity !== 'string') return 0;
  return lookup(DISRUPTION_PENALTY_MINUTES, severity) ?? 0;
}

/**
 * Queries active_reports directly (never cached in the 5-min network graph)
 * for stops present in the active routing network and builds a penalty map.
 *
 * @param {Map<number, object>} stopsById
 * @returns {Promise<Map<number, {
 *   stopId: number,
 *   stopName: string,
 *   category: string,
 *   severity: string,
 *   reportCount: number,
 *   penaltyMinutes: number,
 * }>>}
 */
export async function loadActiveStopPenalties(stopsById: Map<number, NetworkStop>) {
  const penalties = new Map<number, StopPenalty>();
  if (!stopsById || stopsById.size === 0) return penalties;

  const stopIds = [...stopsById.keys()];
  const sql = `
    WITH stop_live AS (
      SELECT
        ar.stop_id,
        COUNT(*)::int AS report_count,
        (
          SELECT json_build_object('category', r2.category, 'severity', r2.severity)
          FROM active_reports r2
          WHERE r2.stop_id = ar.stop_id
          GROUP BY r2.category, r2.severity
          ORDER BY SUM(1 + r2.upvote_count) DESC, MAX(r2.created_at) DESC
          LIMIT 1
        ) AS top_report
      FROM active_reports ar
      WHERE ar.stop_id = ANY($1::bigint[])
      GROUP BY ar.stop_id
    )
    SELECT
      stop_id,
      report_count,
      top_report->>'category' AS category,
      top_report->>'severity' AS severity
    FROM stop_live
  `;

  const res = await pool.query<{ stop_id: string; report_count: number; category: string; severity: string }>(sql, [stopIds]);
  for (const row of res?.rows || []) {
    const stopId = Number(row.stop_id);
    const penaltyMinutes = getSeverityPenaltyMinutes(row.severity);
    if (penaltyMinutes <= 0) continue;

    const stop = stopsById.get(stopId);
    penalties.set(stopId, {
      stopId,
      stopName: stop?.name || `Stop #${stopId}`,
      category: row.category,
      severity: row.severity,
      reportCount: Number(row.report_count) || 1,
      penaltyMinutes,
    });
  }

  return penalties;
}

/**
 * Collects unique intermediate stop IDs along a raw Dijkstra path, excluding origin & destination.
 */
export function extractIntermediateStopIdsFromPath(pathEdges: PathStep[] | null, fromStopId?: number, toStopId?: number) {
  const seen = new Set<number>();
  if (!Array.isArray(pathEdges)) return [];
  for (const step of pathEdges) {
    const a = Number(step?.fromStopId);
    const b = Number(step?.edge?.toStopId);
    if (Number.isFinite(a) && a !== fromStopId && a !== toStopId) seen.add(a);
    if (Number.isFinite(b) && b !== fromStopId && b !== toStopId) seen.add(b);
  }
  return [...seen];
}

/**
 * Collects unique intermediate stop IDs along summarized route legs, excluding origin & destination.
 */
export function extractIntermediateStopIdsFromLegs(legs: RouteLeg[], fromStopId?: number, toStopId?: number) {
  const seen = new Set<number>();
  if (!Array.isArray(legs)) return [];
  for (const leg of legs) {
    const candidates = Array.isArray(leg?.stops) && leg.stops.length > 0
      ? leg.stops
      : [leg?.from_stop, leg?.to_stop].filter(Boolean);
    for (const st of candidates) {
      const id = Number(st?.id);
      if (Number.isFinite(id) && id !== fromStopId && id !== toStopId) {
        seen.add(id);
      }
    }
  }
  return [...seen];
}

export function toPublicDisruptedStop(entry: StopPenalty) {
  return {
    stop_id: entry.stopId,
    stop_name: entry.stopName,
    category: entry.category,
    severity: entry.severity,
    report_count: entry.reportCount,
    penalty_minutes: entry.penaltyMinutes,
  };
}

/**
 * Evaluates which disrupted intermediate stops a route still passes through vs. avoided
 * relative to the baseline (unpenalized) path.
 */
export function evaluateRouteDisruptions(legs: RouteLeg[], options: DisruptionContext = {}) {
  const { fromStopId, toStopId, stopPenalties, baselineAffectedIds = [] } = options;
  if (!stopPenalties || stopPenalties.size === 0) {
    return {
      avoided_stops: [],
      affected_stops: [],
      virtual_penalty_minutes: 0,
    };
  }

  const intermediateIds = extractIntermediateStopIdsFromLegs(legs, fromStopId, toStopId);
  const affectedEntries: StopPenalty[] = [];
  const affectedSet = new Set();

  for (const id of intermediateIds) {
    const penalty = stopPenalties.get(id);
    if (penalty && penalty.penaltyMinutes > 0 && !affectedSet.has(id)) {
      affectedSet.add(id);
      affectedEntries.push(penalty);
    }
  }

  const avoidedEntries: StopPenalty[] = [];
  const avoidedSet = new Set();
  for (const id of baselineAffectedIds) {
    if (affectedSet.has(id) || avoidedSet.has(id)) continue;
    const penalty = stopPenalties.get(id);
    if (penalty && penalty.penaltyMinutes > 0) {
      avoidedSet.add(id);
      avoidedEntries.push(penalty);
    }
  }

  const virtualPenaltyMinutes = affectedEntries.reduce(
    (sum, item) => sum + item.penaltyMinutes,
    0
  );

  return {
    avoided_stops: avoidedEntries.map(toPublicDisruptedStop),
    affected_stops: affectedEntries.map(toPublicDisruptedStop),
    virtual_penalty_minutes: virtualPenaltyMinutes,
  };
}
