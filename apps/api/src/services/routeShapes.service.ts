import { isInteger } from '@transit/shared';
import { pool } from '../config/db.js';
import type {
  GeoJsonGeometry,
  RouteBasicRow,
  RouteShapeLegRow,
  RouteShapeListRow,
} from '../types/db.js';

interface ShapeStopRef {
  id: number | string;
}

interface ShapeLeg {
  type: string;
  route_id?: number;
  direction_id?: number;
  from_stop?: ShapeStopRef;
  to_stop?: ShapeStopRef;
  geometry?: GeoJsonGeometry;
  geometry_source?: string;
}

interface ShapeRoute {
  legs?: ShapeLeg[];
}

interface ShapePlan {
  routes?: ShapeRoute[];
  [key: string]: unknown;
}

interface LegShapeRequest {
  route_index: number;
  leg_index: number;
  route_id: number;
  direction_id: number;
  from_stop_id: number | string;
  to_stop_id: number | string;
}

export const ROUTE_SHAPES_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_ROUTE_SHAPES_CACHE_ENTRIES = 64;

interface RouteShapesCacheEntry {
  data: RouteShapeListRow[] | null;
  expiresAt: number;
  inFlight: Promise<RouteShapeListRow[]> | null;
}

// Process-local bounded TTL cache keyed by 'all' or 'route:<id>'.
// Safe for static route geometry; cleared via invalidateRouteShapesCache() or after 5m TTL.
const routeShapesCache = new Map<string, RouteShapesCacheEntry>();

function routeShapesCacheKey(routeId: number | null): string {
  return routeId === null ? 'all' : `route:${routeId}`;
}

export function invalidateRouteShapesCache(routeId?: number | null): void {
  if (routeId !== undefined && routeId !== null) {
    routeShapesCache.delete(routeShapesCacheKey(routeId));
    routeShapesCache.delete('all');
    return;
  }
  routeShapesCache.clear();
}

export function getRouteShapesCacheStats(): { entries: number; maxEntries: number; ttlMs: number } {
  return {
    entries: routeShapesCache.size,
    maxEntries: MAX_ROUTE_SHAPES_CACHE_ENTRIES,
    ttlMs: ROUTE_SHAPES_CACHE_TTL_MS,
  };
}

export async function listRouteShapes(
  routeId: number | null = null,
  options: { now?: () => number } = {}
): Promise<RouteShapeListRow[]> {
  const nowFn = options.now ?? Date.now;
  const key = routeShapesCacheKey(routeId);
  const now = nowFn();
  const existing = routeShapesCache.get(key);

  if (existing?.data && now < existing.expiresAt) {
    return existing.data;
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const fetchPromise = pool
    .query<RouteShapeListRow>(
      `
    SELECT r.id AS route_id, r.code AS route_code, r.mode, r.color_hex, sh.direction_id,
           sh.source_type, sh.source_ref, ST_AsGeoJSON(sh.geom)::jsonb AS geometry,
           COALESCE((
             SELECT jsonb_agg(jsonb_build_array(s.latitude, s.longitude) ORDER BY rs.stop_sequence)
             FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
             WHERE rs.route_id = r.id AND rs.direction_id = sh.direction_id AND s.is_active
           ), '[]'::jsonb) AS stop_points
    FROM route_shapes sh JOIN routes r ON r.id = sh.route_id
    WHERE r.is_active AND ($1::bigint IS NULL OR r.id = $1)
    ORDER BY r.id, sh.direction_id
  `,
      [routeId]
    )
    .then(({ rows }) => {
      if (routeShapesCache.get(key)?.inFlight === fetchPromise) {
        routeShapesCache.set(key, {
          data: rows,
          expiresAt: nowFn() + ROUTE_SHAPES_CACHE_TTL_MS,
          inFlight: null,
        });
      }
      return rows;
    })
    .catch((err) => {
      const current = routeShapesCache.get(key);
      if (current && current.inFlight === fetchPromise) {
        if (current.data && nowFn() < current.expiresAt) {
          routeShapesCache.set(key, { ...current, inFlight: null });
        } else {
          routeShapesCache.delete(key);
        }
      }
      throw err;
    });

  if (!routeShapesCache.has(key) && routeShapesCache.size >= MAX_ROUTE_SHAPES_CACHE_ENTRIES) {
    const oldestKey = routeShapesCache.keys().next().value;
    if (oldestKey !== undefined) {
      routeShapesCache.delete(oldestKey);
    }
  }
  routeShapesCache.set(key, {
    data: existing?.data ?? null,
    expiresAt: existing?.expiresAt ?? 0,
    inFlight: fetchPromise,
  });

  return fetchPromise;
}

export async function getRouteWithShapes(
  routeId: number
): Promise<(RouteBasicRow & { shapes: RouteShapeListRow[] }) | null> {
  const { rows: [route] } = await pool.query<RouteBasicRow>(
    'SELECT id, code, name, mode, region_code, color_hex FROM routes WHERE id = $1 AND is_active',
    [routeId]
  );
  if (!route) return null;
  return { ...route, shapes: await listRouteShapes(routeId) };
}

/**
 * Clips each planned ride to its boarding and alighting points. A projection
 * farther than 250 m from the OSM path, or a reversed projection, is rejected
 * and the web map falls back to the stop sequence.
 */
export async function attachLegShapes<T extends ShapePlan>(plan: T): Promise<T> {
  const requests: LegShapeRequest[] = [];
  for (const [routeIndex, route] of (plan.routes || []).entries()) {
    for (const [legIndex, leg] of (route.legs || []).entries()) {
      if (leg.type !== 'ride' || !isInteger(leg.route_id) ||
          !isInteger(leg.direction_id)) continue;
      if (!leg.from_stop || !leg.to_stop) continue;
      requests.push({
        route_index: routeIndex, leg_index: legIndex, route_id: leg.route_id,
        direction_id: leg.direction_id, from_stop_id: leg.from_stop.id,
        to_stop_id: leg.to_stop.id,
      });
    }
  }
  if (requests.length === 0) return plan;

  const { rows } = await pool.query<RouteShapeLegRow>(`
    WITH legs AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(
        route_index int, leg_index int, route_id bigint, direction_id smallint,
        from_stop_id bigint, to_stop_id bigint
      )
    ), located AS (
      SELECT l.route_index, l.leg_index, sh.geom, sh.source_type,
             ST_LineLocatePoint(sh.geom, a.geom) AS start_fraction,
             ST_LineLocatePoint(sh.geom, b.geom) AS end_fraction,
             ST_Distance(sh.geom::geography, a.geom::geography) AS start_distance_m,
             ST_Distance(sh.geom::geography, b.geom::geography) AS end_distance_m
      FROM legs l JOIN route_shapes sh
        ON sh.route_id = l.route_id AND sh.direction_id = l.direction_id
      JOIN stops a ON a.id = l.from_stop_id
      JOIN stops b ON b.id = l.to_stop_id
    )
    SELECT route_index, leg_index, source_type,
           ST_AsGeoJSON(ST_LineSubstring(geom, start_fraction, end_fraction))::jsonb AS geometry
    FROM located
    WHERE start_distance_m <= 250 AND end_distance_m <= 250
      AND end_fraction - start_fraction > 0.000001
  `, [JSON.stringify(requests)]);
  for (const row of rows) {
    const leg = plan.routes?.[row.route_index]?.legs?.[row.leg_index];
    if (leg && row.geometry?.type === 'LineString') {
      leg.geometry = row.geometry;
      leg.geometry_source = row.source_type;
    }
  }
  return plan;
}
