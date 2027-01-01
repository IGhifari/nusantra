import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { isInteger } from '@transit/shared';
import { pool } from '../config/db.js';
import type {
  GeoJsonGeometry,
  RouteBasicRow,
  RouteShapeListRow,
} from '../types/db.js';
import { sliceLineStringForLegStops, type GeoStopPoint } from './routing/geometrySlice.js';

interface ShapeStopRef {
  id: number | string;
  latitude?: number;
  longitude?: number;
}

interface ShapeLeg {
  type: string;
  route_id?: number;
  direction_id?: number;
  from_stop?: ShapeStopRef;
  to_stop?: ShapeStopRef;
  stops?: ShapeStopRef[];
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

export interface RouteShapesHttpPayload {
  shapes: RouteShapeListRow[];
  jsonBuffer: Buffer;
  gzipBuffer: Buffer;
  etag: string;
}

export const ROUTE_SHAPES_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_ROUTE_SHAPES_CACHE_ENTRIES = 64;

interface RouteShapesCacheEntry {
  data: RouteShapeListRow[] | null;
  payload: RouteShapesHttpPayload | null;
  expiresAt: number;
  inFlight: Promise<RouteShapeListRow[]> | null;
}

// Process-local bounded TTL cache keyed by 'all', 'region:<code>', or 'route:<id>'.
// Safe for static route geometry; cleared via invalidateRouteShapesCache() or after 5m TTL.
const routeShapesCache = new Map<string, RouteShapesCacheEntry>();

function routeShapesCacheKey(routeId: number | null, regionCode: string | null = null): string {
  if (routeId !== null) return `route:${routeId}`;
  if (regionCode !== null) return `region:${regionCode}`;
  return 'all';
}

export function invalidateRouteShapesCache(routeId?: number | null): void {
  if (routeId !== undefined && routeId !== null) {
    routeShapesCache.delete(routeShapesCacheKey(routeId));
    routeShapesCache.delete('all');
    for (const key of routeShapesCache.keys()) {
      if (key.startsWith('region:')) routeShapesCache.delete(key);
    }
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

function buildHttpPayload(shapes: RouteShapeListRow[]): RouteShapesHttpPayload {
  const jsonBuffer = Buffer.from(JSON.stringify({ shapes }), 'utf8');
  const hash = createHash('sha256').update(jsonBuffer).digest('hex').slice(0, 16);
  const etag = `W/"${hash}"`;
  const gzipBuffer = gzipSync(jsonBuffer, { level: 6 });
  return { shapes, jsonBuffer, gzipBuffer, etag };
}

export async function listRouteShapes(
  routeId: number | null = null,
  options: { now?: () => number; regionCode?: string | null } = {}
): Promise<RouteShapeListRow[]> {
  const nowFn = options.now ?? Date.now;
  const regionCode = routeId === null && options.regionCode ? options.regionCode : null;
  const key = routeShapesCacheKey(routeId, regionCode);
  const now = nowFn();
  const existing = routeShapesCache.get(key);

  if (existing?.data && now < existing.expiresAt) {
    return existing.data;
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const sql = regionCode
    ? `
    SELECT r.id AS route_id, r.code AS route_code, r.mode, r.color_hex, sh.direction_id,
           sh.source_type, sh.source_ref, ST_AsGeoJSON(sh.geom)::jsonb AS geometry,
           COALESCE((
             SELECT jsonb_agg(jsonb_build_array(s.latitude, s.longitude) ORDER BY rs.stop_sequence)
             FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
             WHERE rs.route_id = r.id AND rs.direction_id = sh.direction_id AND s.is_active
           ), '[]'::jsonb) AS stop_points
    FROM route_shapes sh JOIN routes r ON r.id = sh.route_id
    WHERE r.is_active AND (
      r.region_code = $1 OR EXISTS (
        SELECT 1 FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
        WHERE rs.route_id = r.id AND s.region_code = $1 AND s.is_active
      )
    )
    ORDER BY r.id, sh.direction_id
  `
    : `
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
  `;

  const params = regionCode ? [regionCode] : [routeId];
  const fetchPromise = pool
    .query<RouteShapeListRow>(sql, params)
    .then(({ rows }) => {
      if (routeShapesCache.get(key)?.inFlight === fetchPromise) {
        // Do not retain empty region:* entries so arbitrary nonexistent region queries
        // cannot evict active cached geometry payloads.
        if (regionCode !== null && rows.length === 0) {
          routeShapesCache.delete(key);
        } else {
          routeShapesCache.set(key, {
            data: rows,
            payload: null,
            expiresAt: nowFn() + ROUTE_SHAPES_CACHE_TTL_MS,
            inFlight: null,
          });
        }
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
    payload: existing?.payload ?? null,
    expiresAt: existing?.expiresAt ?? 0,
    inFlight: fetchPromise,
  });

  return fetchPromise;
}

export async function getRouteShapesPayload(
  options: { now?: () => number; regionCode?: string | null } = {}
): Promise<RouteShapesHttpPayload> {
  const nowFn = options.now ?? Date.now;
  const regionCode = options.regionCode ?? null;
  const key = routeShapesCacheKey(null, regionCode);
  const shapes = await listRouteShapes(null, { now: nowFn, regionCode });
  const entry = routeShapesCache.get(key);
  if (entry && entry.data === shapes) {
    if (!entry.payload) {
      entry.payload = buildHttpPayload(shapes);
    }
    return entry.payload;
  }
  return buildHttpPayload(shapes);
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

function extractOrderedLegStopPoints(leg: ShapeLeg): GeoStopPoint[] | null {
  const rawList =
    Array.isArray(leg.stops) && leg.stops.length >= 2
      ? leg.stops
      : leg.from_stop && leg.to_stop
        ? [leg.from_stop, leg.to_stop]
        : null;
  if (!rawList) return null;
  const points: GeoStopPoint[] = [];
  for (const s of rawList) {
    const lat = Number(s.latitude);
    const lon = Number(s.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    points.push({ latitude: lat, longitude: lon });
  }
  return points.length >= 2 ? points : null;
}

/**
 * Clips each planned ride to its ordered stop sequence using occurrence-aware,
 * loop-safe geometry projection. Any projection farther than 250 m from the
 * OSM path, reversed projection, or ambiguous loop match is rejected and the
 * web map falls back cleanly to the stop sequence.
 */
export async function attachLegShapes<T extends ShapePlan>(plan: T): Promise<T> {
  const pairsMap = new Map<string, { route_id: number; direction_id: number }>();
  const targets: Array<{ leg: ShapeLeg; key: string; stops: GeoStopPoint[] }> = [];

  for (const route of plan.routes || []) {
    for (const leg of route.legs || []) {
      if (leg.type !== 'ride' || !isInteger(leg.route_id) || !isInteger(leg.direction_id)) {
        continue;
      }
      const stopPoints = extractOrderedLegStopPoints(leg);
      if (!stopPoints) continue;
      const key = `${leg.route_id}:${leg.direction_id}`;
      if (!pairsMap.has(key)) {
        pairsMap.set(key, { route_id: leg.route_id, direction_id: leg.direction_id });
      }
      targets.push({ leg, key, stops: stopPoints });
    }
  }
  if (targets.length === 0) return plan;

  const { rows } = await pool.query<{
    route_id: string | number;
    direction_id: number;
    source_type: string;
    geometry: GeoJsonGeometry;
  }>(
    `
    WITH req AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(route_id bigint, direction_id smallint)
    )
    SELECT sh.route_id, sh.direction_id, sh.source_type, ST_AsGeoJSON(sh.geom)::jsonb AS geometry
    FROM req
    JOIN route_shapes sh
      ON sh.route_id = req.route_id AND sh.direction_id = req.direction_id
    `,
    [JSON.stringify([...pairsMap.values()])]
  );

  const shapeByKey = new Map<string, { source_type: string; coordinates: [number, number][] }>();
  for (const row of rows) {
    if (row.geometry?.type === 'LineString' && Array.isArray(row.geometry.coordinates)) {
      shapeByKey.set(`${row.route_id}:${row.direction_id}`, {
        source_type: row.source_type,
        coordinates: row.geometry.coordinates,
      });
    }
  }

  for (const { leg, key, stops } of targets) {
    const shape = shapeByKey.get(key);
    if (!shape) continue;
    const sliced = sliceLineStringForLegStops(shape.coordinates, stops, 250);
    if (sliced) {
      leg.geometry = sliced;
      leg.geometry_source = shape.source_type;
    }
  }
  return plan;
}
