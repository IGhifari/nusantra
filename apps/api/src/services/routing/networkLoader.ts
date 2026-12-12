import type { FareRow } from '../../types/db.js';
import type { NetworkData, NetworkCacheEntry, NetworkStop, NetworkStopRow, NetworkRoute, NetworkWindow, NetworkRouteStopRow, NetworkTransferRow, GraphEdge, AddEdge } from './types.js';
import { pool } from '../../config/db.js';
import { DEFAULT_REGION_CODE } from '../region.service.js';

const NETWORK_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
// Map<regionCode, { data: NetworkData | null, expiresAt: number, inFlight: Promise<NetworkData> | null }>
const networkCache = new Map<string, NetworkCacheEntry>();

/**
 * Clears cached transit network data.
 * - With `regionCode`: invalidates only that region's cache entry.
 * - Without arguments: invalidates all cached regions.
 */
export function invalidateNetworkCache(regionCode?: string | null) {
  if (regionCode !== undefined && regionCode !== null) {
    networkCache.delete(regionCode);
    for (const key of [...networkCache.keys()]) {
      if (key.includes('+') && key.split('+').includes(regionCode)) {
        networkCache.delete(key);
      }
    }
    return;
  }
  networkCache.clear();
}

export function hasCachedNetwork(regionCode = DEFAULT_REGION_CODE) {
  const entry = networkCache.get(regionCode);
  return Boolean(entry?.data && Date.now() < entry.expiresAt);
}

/**
 * Checks currently valid cached regional networks for a region that contains both stops.
 * Prioritizes single-region entries over combined multi-region graphs so intra-region
 * planning stays fast and isolated.
 */
export function findCachedRegionForStops(fromStopId: number, toStopId: number) {
  const now = Date.now();
  let combinedMatch: { regionCode: string; network: NetworkData } | null = null;
  for (const [regionCode, entry] of networkCache.entries()) {
    if (!entry?.data || now >= entry.expiresAt) continue;
    if (entry.data.stopsById.has(fromStopId) && entry.data.stopsById.has(toStopId)) {
      if (!regionCode.includes('+')) {
        return { regionCode, network: entry.data };
      }
      if (!combinedMatch) {
        combinedMatch = { regionCode, network: entry.data };
      }
    }
  }
  return combinedMatch;
}

/**
 * Builds ride edges grouped by (route_id, direction_id) while collapsing temporarily
 * inactive (is_active=FALSE) pass-through stops: trains/buses pass through inactive
 * stops with accumulated time & distance, but passengers never board/alight/transfer there.
 */
export function buildRideEdges(routeStopsRows: NetworkRouteStopRow[], stopsById: Map<number, NetworkStop>, routesById: Map<number, NetworkRoute>, addEdge: AddEdge) {
  const seqGroups = new Map<string, NetworkRouteStopRow[]>();
  for (const rs of routeStopsRows) {
    const key = `${rs.route_id}:${rs.direction_id}`;
    if (!seqGroups.has(key)) seqGroups.set(key, []);
    seqGroups.get(key)!.push(rs);
  }

  for (const list of seqGroups.values()) {
    let prevActiveStopId = null;
    let accMinutes = 0;
    let accDistanceKm = 0;

    for (let i = 0; i < list.length; i++) {
      const curr = list[i];
      const route = routesById.get(Number(curr.route_id));
      if (!route) continue;
      const currStopId = Number(curr.stop_id);
      const stepMinutes =
        curr.est_minutes_from_prev != null
          ? Number(curr.est_minutes_from_prev)
          : Number(route.avg_stop_minutes || 3);
      const stepDist = Number(curr.distance_from_prev_km || 0);

      if (prevActiveStopId !== null) {
        accMinutes += stepMinutes;
        accDistanceKm += stepDist;
      }

      if (!stopsById.has(currStopId)) {
        // Inactive stop: skip boarding/alighting/transferring, keep accumulating time & distance
        continue;
      }

      if (prevActiveStopId !== null && prevActiveStopId !== currStopId) {
        addEdge(prevActiveStopId, {
          kind: 'ride',
          toStopId: currStopId,
          routeId: Number(curr.route_id),
          directionId: curr.direction_id,
          minutes: Number(accMinutes.toFixed(2)),
          distanceKm: Number(accDistanceKm.toFixed(2)),
        });
      }

      prevActiveStopId = currStopId;
      accMinutes = 0;
      accDistanceKm = 0;
    }
  }
}

export function buildTransferEdges(transferRows: NetworkTransferRow[], stopsById: Map<number, NetworkStop>, addEdge: AddEdge) {
  for (const tr of transferRows) {
    const fromId = Number(tr.from_stop_id);
    const toId = Number(tr.to_stop_id);
    if (!stopsById.has(fromId) || !stopsById.has(toId)) continue;
    const base = {
      kind: 'transfer' as const,
      routeId: null,
      minutes: Number(tr.walk_minutes),
      walkDistanceM: tr.walk_distance_m,
      notes: tr.notes,
    };
    addEdge(fromId, { ...base, toStopId: toId });
    if (tr.is_bidirectional) {
      addEdge(toId, { ...base, toStopId: fromId });
    }
  }
}

function loadRouteStops(regionCodes: string[]) {
  return pool.query<NetworkRouteStopRow>(
    `SELECT rs.route_id, rs.direction_id, rs.stop_id, rs.distance_from_prev_km,
            rs.est_minutes_from_prev, COALESCE(ts.cumulative_km, rs.cumulative_distance_km) AS cumulative_distance_km,
            ts.trip_code, ts.valid_from::text, ts.arrival_minute, ts.departure_minute, ts.time_estimated,
            ts.call_sequence, ts.fare_km
     FROM route_stops rs
     JOIN routes r ON r.id = rs.route_id
     LEFT JOIN LATERAL (
       SELECT trip_code, valid_from, arrival_minute, departure_minute, time_estimated,
              NULL::smallint AS call_sequence, NULL::numeric AS cumulative_km, NULL::numeric AS fare_km
       FROM route_trip_stops t
       WHERE (t.route_id, t.direction_id, t.stop_id) = (rs.route_id, rs.direction_id, rs.stop_id)
       UNION ALL
       SELECT trip_code, valid_from, arrival_minute, departure_minute, FALSE,
              call_sequence, cumulative_km, fare_km
       FROM route_trip_calls c
       WHERE (c.route_id, c.direction_id, c.stop_id) = (rs.route_id, rs.direction_id, rs.stop_id)
     ) ts ON TRUE
     WHERE r.is_active AND r.region_code = ANY($1::text[])
     ORDER BY rs.route_id, rs.direction_id, ts.trip_code, ts.valid_from,
              COALESCE(ts.call_sequence, rs.stop_sequence)`,
    [regionCodes]
  );
}

function buildNetworkRideEdges(routeStops: NetworkRouteStopRow[], stopsById: Map<number, NetworkStop>, routesById: Map<number, NetworkRoute>, addEdge: AddEdge) {
  const tripStops = routeStops.filter((stop) => stop.trip_code != null);
  const timetabledRoutes = new Set(tripStops.map((stop) => stop.route_id));
  buildRideEdges(
    routeStops.filter((stop) => !timetabledRoutes.has(stop.route_id)),
    stopsById,
    routesById,
    addEdge
  );

  let prev: NetworkRouteStopRow | null = null;
  for (const stop of tripStops) {
    if (!stopsById.has(Number(stop.stop_id))) continue;
    if (
      prev && prev.route_id === stop.route_id && prev.direction_id === stop.direction_id &&
      prev.trip_code === stop.trip_code && prev.valid_from === stop.valid_from
    ) {
      const departure = Number(prev.departure_minute);
      const arrival = Number(stop.arrival_minute);
      addEdge(Number(prev.stop_id), {
        kind: 'ride',
        toStopId: Number(stop.stop_id),
        routeId: Number(stop.route_id),
        directionId: stop.direction_id,
        tripCode: stop.trip_code!,
        fromCall: prev.call_sequence,
        toCall: stop.call_sequence,
        validFrom: stop.valid_from!,
        departure,
        arrival,
        departureEstimated: prev.time_estimated,
        arrivalEstimated: stop.time_estimated,
        minutes: arrival - departure,
        fareDistanceKm: prev.fare_km != null && stop.fare_km != null
          ? Number(stop.fare_km) - Number(prev.fare_km)
          : null,
        distanceKm: Number(((stop.cumulative_distance_km as unknown as number) - (prev.cumulative_distance_km as unknown as number)).toFixed(2)),
      });
    }
    prev = stop;
  }
}

function loadNetworkStops(regionCodes: string[]) {
  return pool.query<NetworkStopRow>(
    `SELECT id, code, name, mode, region_code, latitude, longitude, metadata,
            EXISTS (SELECT 1 FROM route_trip_calls rc JOIN routes r ON r.id = rc.route_id
                    WHERE rc.stop_id = s.id AND r.is_active) AS has_intercity_timetable
     FROM stops s WHERE is_active AND region_code = ANY($1::text[])`,
    [regionCodes]
  );
}

function indexNetworkStops(rows: NetworkStopRow[]) {
  const stopsById = new Map<number, NetworkStop>();
  const intercityStopIds = new Set<number>();
  for (const { has_intercity_timetable: intercity, ...stop } of rows) {
    const id = Number(stop.id);
    stopsById.set(id, stop);
    if (intercity) intercityStopIds.add(id);
  }
  return { stopsById, intercityStopIds };
}

function freezeNetworkForTest(network: NetworkData) {
  for (const stop of network.stopsById.values()) {
    if (stop && typeof stop === 'object') {
      if (stop.metadata && typeof stop.metadata === 'object') {
        Object.freeze(stop.metadata);
      }
      Object.freeze(stop);
    }
  }
  for (const route of network.routesById.values()) {
    if (route && typeof route === 'object') Object.freeze(route);
  }
  for (const windows of network.serviceWindowsByRouteId.values()) {
    for (const w of windows) {
      if (w && typeof w === 'object') Object.freeze(w);
    }
    Object.freeze(windows);
  }
  for (const edges of network.adj.values()) {
    for (const edge of edges) {
      if (edge && typeof edge === 'object') Object.freeze(edge);
    }
    Object.freeze(edges);
  }
  for (const rule of network.fareRules) {
    if (rule && typeof rule === 'object') Object.freeze(rule);
  }
  Object.freeze(network.fareRules);
  return Object.freeze(network);
}

export async function fetchNetworkDataFromDb(regionCode = DEFAULT_REGION_CODE) {
  const [stopsRes, routesRes, routeStopsRes, transfersRes, faresRes, serviceWindowsRes] =
    await Promise.all([
      loadNetworkStops([regionCode]),
      pool.query<NetworkRoute>(
        'SELECT id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes FROM routes WHERE is_active = TRUE AND region_code = $1',
        [regionCode]
      ),
      loadRouteStops([regionCode]),
      pool.query<NetworkTransferRow>(
        `
        SELECT t.from_stop_id, t.to_stop_id, t.walk_distance_m, t.walk_minutes, t.is_bidirectional, t.notes
        FROM transfers t
        JOIN stops s1 ON s1.id = t.from_stop_id
        JOIN stops s2 ON s2.id = t.to_stop_id
        WHERE s1.region_code = $1 AND s2.region_code = $1
      `,
        [regionCode]
      ),
      pool.query<FareRow>('SELECT * FROM fares WHERE is_active = TRUE AND region_code = $1', [regionCode]),
      pool.query<NetworkWindow>(
        `
        SELECT rsw.route_id, rsw.day_type, rsw.start_minute, rsw.end_minute, rsw.headway_minutes, rsw.is_assumed, rsw.source_name, rsw.notes
        FROM route_service_windows rsw
        JOIN routes r ON r.id = rsw.route_id
        WHERE r.is_active = TRUE AND r.region_code = $1
        ORDER BY rsw.route_id, rsw.start_minute
      `,
        [regionCode]
      ),
    ]);

  const { stopsById, intercityStopIds } = indexNetworkStops(stopsRes.rows);
  const routesById = new Map(routesRes.rows.map((r) => [Number(r.id), r]));

  const serviceWindowsByRouteId = new Map<number, NetworkWindow[]>();
  for (const w of serviceWindowsRes?.rows || []) {
    const rid = Number(w.route_id);
    if (!serviceWindowsByRouteId.has(rid)) serviceWindowsByRouteId.set(rid, []);
    serviceWindowsByRouteId.get(rid)!.push(w);
  }

  const adj = new Map<number, GraphEdge[]>();
  const addEdge: AddEdge = (fromId, edge) => {
    if (!adj.has(fromId)) adj.set(fromId, []);
    adj.get(fromId)!.push(edge);
  };

  buildNetworkRideEdges(routeStopsRes.rows, stopsById, routesById, addEdge);
  buildTransferEdges(transfersRes.rows, stopsById, addEdge);

  const network = {
    regionCode,
    stopsById,
    intercityStopIds,
    routesById,
    serviceWindowsByRouteId,
    adj,
    fareRules: faresRes.rows,
  };

  return process.env.NODE_ENV === 'test' ? freezeNetworkForTest(network) : network;
}

/**
 * Single entry point for loading and caching the per-region transit network graph (5-min TTL + in-flight dedup).
 */
export async function getNetwork(regionCode = DEFAULT_REGION_CODE) {
  const now = Date.now();
  const existing = networkCache.get(regionCode);
  if (existing?.data && now < existing.expiresAt) {
    return existing.data;
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const loadPromise = fetchNetworkDataFromDb(regionCode)
    .then((data) => {
      if (networkCache.get(regionCode)?.inFlight === loadPromise) {
        networkCache.set(regionCode, {
          data,
          expiresAt: Date.now() + NETWORK_CACHE_TTL_MS,
          inFlight: null,
        });
      }
      return data;
    })
    .catch((err) => {
      if (networkCache.get(regionCode)?.inFlight === loadPromise) {
        networkCache.delete(regionCode);
      }
      throw err;
    });

  networkCache.set(regionCode, {
    data: null,
    expiresAt: 0,
    inFlight: loadPromise,
  });

  return loadPromise;
}

export async function fetchCombinedNetworkDataFromDb(regionCodes: string[]) {
  const normalized = [...new Set(regionCodes)].sort();
  const cacheKey = normalized.join('+');

  const [stopsRes, routesRes, routeStopsRes, transfersRes, faresRes, serviceWindowsRes] =
    await Promise.all([
      loadNetworkStops(normalized),
      pool.query<NetworkRoute>(
        'SELECT id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes FROM routes WHERE is_active = TRUE AND region_code = ANY($1::text[])',
        [normalized]
      ),
      loadRouteStops(normalized),
      pool.query<NetworkTransferRow>(
        `
        SELECT t.from_stop_id, t.to_stop_id, t.walk_distance_m, t.walk_minutes, t.is_bidirectional, t.notes
        FROM transfers t
        JOIN stops s1 ON s1.id = t.from_stop_id
        JOIN stops s2 ON s2.id = t.to_stop_id
        WHERE s1.region_code = ANY($1::text[]) AND s2.region_code = ANY($1::text[])
      `,
        [normalized]
      ),
      pool.query<FareRow>('SELECT * FROM fares WHERE is_active = TRUE AND region_code = ANY($1::text[])', [
        normalized,
      ]),
      pool.query<NetworkWindow>(
        `
        SELECT rsw.route_id, rsw.day_type, rsw.start_minute, rsw.end_minute, rsw.headway_minutes, rsw.is_assumed, rsw.source_name, rsw.notes
        FROM route_service_windows rsw
        JOIN routes r ON r.id = rsw.route_id
        WHERE r.is_active = TRUE AND r.region_code = ANY($1::text[])
        ORDER BY rsw.route_id, rsw.start_minute
      `,
        [normalized]
      ),
    ]);

  const { stopsById, intercityStopIds } = indexNetworkStops(stopsRes.rows);
  const routesById = new Map(routesRes.rows.map((r) => [Number(r.id), r]));

  const serviceWindowsByRouteId = new Map<number, NetworkWindow[]>();
  for (const w of serviceWindowsRes?.rows || []) {
    const rid = Number(w.route_id);
    if (!serviceWindowsByRouteId.has(rid)) serviceWindowsByRouteId.set(rid, []);
    serviceWindowsByRouteId.get(rid)!.push(w);
  }

  const adj = new Map<number, GraphEdge[]>();
  const addEdge: AddEdge = (fromId, edge) => {
    if (!adj.has(fromId)) adj.set(fromId, []);
    adj.get(fromId)!.push(edge);
  };

  buildNetworkRideEdges(routeStopsRes.rows, stopsById, routesById, addEdge);
  buildTransferEdges(transfersRes.rows, stopsById, addEdge);

  const network = {
    regionCode: cacheKey,
    regionCodes: normalized,
    stopsById,
    intercityStopIds,
    routesById,
    serviceWindowsByRouteId,
    adj,
    fareRules: faresRes.rows,
  };

  return process.env.NODE_ENV === 'test' ? freezeNetworkForTest(network) : network;
}

/**
 * Loads and caches a combined transit network graph for connected multi-region pairs
 * (e.g., 'bandung_raya+jabodetabek') with 5-min TTL and in-flight deduplication.
 */
export async function getCombinedNetwork(regionCodes: string[]) {
  const normalized = [...new Set(regionCodes)].sort();
  if (normalized.length === 1) {
    return getNetwork(normalized[0]);
  }
  const cacheKey = normalized.join('+');
  const now = Date.now();
  const existing = networkCache.get(cacheKey);
  if (existing?.data && now < existing.expiresAt) {
    return existing.data;
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const loadPromise = fetchCombinedNetworkDataFromDb(normalized)
    .then((data) => {
      if (networkCache.get(cacheKey)?.inFlight === loadPromise) {
        networkCache.set(cacheKey, {
          data,
          expiresAt: Date.now() + NETWORK_CACHE_TTL_MS,
          inFlight: null,
        });
      }
      return data;
    })
    .catch((err) => {
      if (networkCache.get(cacheKey)?.inFlight === loadPromise) {
        networkCache.delete(cacheKey);
      }
      throw err;
    });

  networkCache.set(cacheKey, {
    data: null,
    expiresAt: 0,
    inFlight: loadPromise,
  });

  return loadPromise;
}
