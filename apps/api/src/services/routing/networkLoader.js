import { pool } from '../../config/db.js';

const NETWORK_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let networkCache = null; // { data, expiresAt }
let inFlightNetworkLoad = null;

export function invalidateNetworkCache() {
  networkCache = null;
  inFlightNetworkLoad = null;
}

/**
 * Builds ride edges grouped by (route_id, direction_id) while collapsing temporarily
 * inactive (is_active=FALSE) pass-through stops: trains/buses pass through inactive
 * stops with accumulated time & distance, but passengers never board/alight/transfer there.
 */
export function buildRideEdges(routeStopsRows, stopsById, routesById, addEdge) {
  const seqGroups = new Map();
  for (const rs of routeStopsRows) {
    const key = `${rs.route_id}:${rs.direction_id}`;
    if (!seqGroups.has(key)) seqGroups.set(key, []);
    seqGroups.get(key).push(rs);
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

export function buildTransferEdges(transferRows, stopsById, addEdge) {
  for (const tr of transferRows) {
    const fromId = Number(tr.from_stop_id);
    const toId = Number(tr.to_stop_id);
    if (!stopsById.has(fromId) || !stopsById.has(toId)) continue;
    const base = {
      kind: 'transfer',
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

function freezeNetworkForTest(network) {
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

export async function fetchNetworkDataFromDb() {
  const [stopsRes, routesRes, routeStopsRes, transfersRes, faresRes, serviceWindowsRes] =
    await Promise.all([
      pool.query(
        'SELECT id, code, name, mode, latitude, longitude, metadata FROM stops WHERE is_active = TRUE'
      ),
      pool.query(
        'SELECT id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes FROM routes WHERE is_active = TRUE'
      ),
      pool.query(`
        SELECT route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, est_minutes_from_prev
        FROM route_stops
        ORDER BY route_id, direction_id, stop_sequence
      `),
      pool.query(
        'SELECT from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes FROM transfers'
      ),
      pool.query('SELECT * FROM fares WHERE is_active = TRUE'),
      pool.query(`
        SELECT route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, source_name, notes
        FROM route_service_windows
        ORDER BY route_id, start_minute
      `),
    ]);

  const stopsById = new Map(stopsRes.rows.map((s) => [Number(s.id), s]));
  const routesById = new Map(routesRes.rows.map((r) => [Number(r.id), r]));

  const serviceWindowsByRouteId = new Map();
  for (const w of serviceWindowsRes?.rows || []) {
    const rid = Number(w.route_id);
    if (!serviceWindowsByRouteId.has(rid)) serviceWindowsByRouteId.set(rid, []);
    serviceWindowsByRouteId.get(rid).push(w);
  }

  const adj = new Map();
  const addEdge = (fromId, edge) => {
    if (!adj.has(fromId)) adj.set(fromId, []);
    adj.get(fromId).push(edge);
  };

  buildRideEdges(routeStopsRes.rows, stopsById, routesById, addEdge);
  buildTransferEdges(transfersRes.rows, stopsById, addEdge);

  const network = {
    stopsById,
    routesById,
    serviceWindowsByRouteId,
    adj,
    fareRules: faresRes.rows,
  };

  return process.env.NODE_ENV === 'test' ? freezeNetworkForTest(network) : network;
}

/**
 * Single entry point for loading and caching the transit network graph (5-min TTL + in-flight dedup).
 */
export async function getNetwork() {
  const now = Date.now();
  if (networkCache && now < networkCache.expiresAt) {
    return networkCache.data;
  }
  if (inFlightNetworkLoad) {
    return inFlightNetworkLoad;
  }

  inFlightNetworkLoad = fetchNetworkDataFromDb()
    .then((data) => {
      networkCache = { data, expiresAt: Date.now() + NETWORK_CACHE_TTL_MS };
      return data;
    })
    .finally(() => {
      inFlightNetworkLoad = null;
    });

  return inFlightNetworkLoad;
}
