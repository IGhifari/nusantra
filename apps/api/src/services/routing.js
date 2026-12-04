import { pool } from '../config/db.js';
import { computeFare } from './fare.service.js';
import { MinHeap } from '../utils/minHeap.js';

const NETWORK_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let networkCache = null; // { data, expiresAt }
let inFlightNetworkLoad = null;

export function invalidateNetworkCache() {
  networkCache = null;
  inFlightNetworkLoad = null;
}

async function fetchNetworkDataFromDb() {
  const [stopsRes, routesRes, routeStopsRes, transfersRes, faresRes] = await Promise.all([
    pool.query('SELECT id, code, name, mode, latitude, longitude, metadata FROM stops WHERE is_active = TRUE'),
    pool.query('SELECT id, code, name, mode, color_hex, avg_headway_minutes, avg_stop_minutes FROM routes WHERE is_active = TRUE'),
    pool.query(`
      SELECT route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, est_minutes_from_prev
      FROM route_stops
      ORDER BY route_id, direction_id, stop_sequence
    `),
    pool.query('SELECT from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes FROM transfers'),
    pool.query('SELECT * FROM fares WHERE is_active = TRUE'),
  ]);

  const stopsById = new Map(stopsRes.rows.map((s) => [Number(s.id), s]));
  const routesById = new Map(routesRes.rows.map((r) => [Number(r.id), r]));

  // Adjacency list: stopId -> Edge[]
  const adj = new Map();
  const addEdge = (fromId, edge) => {
    if (!adj.has(fromId)) adj.set(fromId, []);
    adj.get(fromId).push(edge);
  };

  // Group route_stops by (route_id, direction_id)
  const seqGroups = new Map();
  for (const rs of routeStopsRes.rows) {
    const key = `${rs.route_id}:${rs.direction_id}`;
    if (!seqGroups.has(key)) seqGroups.set(key, []);
    seqGroups.get(key).push(rs);
  }

  for (const list of seqGroups.values()) {
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1];
      const curr = list[i];
      const route = routesById.get(Number(curr.route_id));
      if (!route) continue;
      const minutes = curr.est_minutes_from_prev != null
        ? Number(curr.est_minutes_from_prev)
        : Number(route.avg_stop_minutes || 3);
      addEdge(Number(prev.stop_id), {
        kind: 'ride',
        toStopId: Number(curr.stop_id),
        routeId: Number(curr.route_id),
        directionId: curr.direction_id,
        minutes,
        distanceKm: Number(curr.distance_from_prev_km || 0),
      });
    }
  }

  // Add manual intermodal transfer edges
  for (const tr of transfersRes.rows) {
    const fromId = Number(tr.from_stop_id);
    const toId = Number(tr.to_stop_id);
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

  return { stopsById, routesById, adj, fareRules: faresRes.rows };
}

async function loadNetworkData() {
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

export const VALID_ROUTE_SORTS = new Set(['fastest', 'cheapest', 'fewest_transfers']);

/**
 * Dijkstra over (stopId, currentRouteId) states so boarding wait time
 * (avg_headway_minutes / 2) is charged once per route boarding.
 */
function runDijkstra(fromStopId, toStopId, network, penaltyEdgeCounts = new Map(), options = {}) {
  const { routesById, adj } = network;
  const { allowedModes = null, transferPenalty = 0, preferCheapModes = false } = options;
  const startKey = `${fromStopId}:none`;

  const dist = new Map([[startKey, 0]]);
  const prev = new Map(); // stateKey -> { prevKey, edge, fromStopId }
  const visited = new Set();

  let seq = 0;
  const queue = new MinHeap((a, b) => a.cost - b.cost || a.seq - b.seq);
  queue.push({ key: startKey, stopId: fromStopId, routeId: null, cost: 0, seq: seq++ });

  let bestEndKey = null;
  let bestEndCost = Infinity;

  while (queue.size > 0) {
    const curr = queue.pop();
    if (visited.has(curr.key)) continue;
    visited.add(curr.key);

    if (curr.stopId === toStopId) {
      bestEndKey = curr.key;
      bestEndCost = curr.cost;
      break;
    }

    const edges = adj.get(curr.stopId) || [];
    for (const edge of edges) {
      let edgeRoute = null;
      if (edge.kind === 'ride') {
        edgeRoute = routesById.get(edge.routeId);
        if (allowedModes && (!edgeRoute || !allowedModes.has(edgeRoute.mode))) continue;
      }

      const nextRouteId = edge.kind === 'ride' ? edge.routeId : null;
      const nextKey = `${edge.toStopId}:${nextRouteId ?? 'none'}`;
      if (visited.has(nextKey)) continue;

      let stepCost = edge.minutes;
      // Add average wait time (headway / 2) when boarding a new route
      if (edge.kind === 'ride' && curr.routeId !== edge.routeId) {
        stepCost += Number(edgeRoute?.avg_headway_minutes || 10) / 2;
        if (transferPenalty > 0 && curr.routeId !== null) {
          stepCost += transferPenalty;
        }
        if (preferCheapModes && edgeRoute) {
          // Bias graph exploration toward lower-fare commuter modes when searching cheapest candidates
          if (edgeRoute.mode === 'krl' && edgeRoute.code === 'A') stepCost += 90;
          else if (edgeRoute.mode === 'mrt' || edgeRoute.mode === 'lrt') stepCost += 25;
        }
      } else if (edge.kind === 'transfer' && transferPenalty > 0) {
        stepCost += transferPenalty;
      }

      const edgeSig = `${curr.stopId}->${edge.toStopId}:${edge.routeId ?? 'walk'}`;
      const hitCount = penaltyEdgeCounts.get(edgeSig) || 0;
      if (hitCount > 0) {
        stepCost *= Math.pow(1.8, hitCount);
      }

      const nextCost = curr.cost + stepCost;
      if (nextCost < (dist.get(nextKey) ?? Infinity)) {
        dist.set(nextKey, nextCost);
        prev.set(nextKey, { prevKey: curr.key, edge, fromStopId: curr.stopId, edgeSig });
        queue.push({ key: nextKey, stopId: edge.toStopId, routeId: nextRouteId, cost: nextCost, seq: seq++ });
      }
    }
  }

  if (!bestEndKey || !Number.isFinite(bestEndCost)) return null;

  const pathEdges = [];
  let cursor = bestEndKey;
  while (prev.has(cursor)) {
    const step = prev.get(cursor);
    pathEdges.push(step);
    cursor = step.prevKey;
  }
  pathEdges.reverse();
  return pathEdges;
}

const AIRPORT_CITY_CODES = new Set(['B09', 'C11', 'C09']);
const AIRPORT_OUTER_CODES = new Set(['T06', 'T09']);

/**
 * Computes separate non-subsidized KA Bandara Soekarno-Hatta (Basoetta, route code 'A') partial fare.
 * Airport rail uses separate ticket gates and is never merged into KRL-REG distance integration.
 */
function computeBasoettaFareIdr(leg) {
  const fromCode = String(leg.from_stop?.code || '').toUpperCase();
  const toCode = String(leg.to_stop?.code || '').toUpperCase();
  const touchesAirport = fromCode === 'A05' || toCode === 'A05';
  if (touchesAirport) {
    const other = fromCode === 'A05' ? toCode : fromCode;
    return AIRPORT_OUTER_CODES.has(other) ? 35000 : 70000;
  }
  if (AIRPORT_CITY_CODES.has(fromCode) && AIRPORT_CITY_CODES.has(toCode)) {
    return 10000;
  }
  return 35000;
}

function summarizePath(pathEdges, network) {
  const { stopsById, routesById, fareRules } = network;
  const legs = [];

  for (const step of pathEdges) {
    const { edge, fromStopId } = step;
    const fromStop = stopsById.get(fromStopId);
    const toStop = stopsById.get(edge.toStopId);

    if (edge.kind === 'transfer') {
      const lastLeg = legs[legs.length - 1];
      if (lastLeg && lastLeg.type === 'transfer') {
        lastLeg.to_stop = { id: toStop.id, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude };
        lastLeg.walk_distance_m = (lastLeg.walk_distance_m || 0) + (edge.walkDistanceM || 0);
        lastLeg.est_minutes = Math.round(lastLeg.est_minutes + edge.minutes);
        lastLeg.stops.push({ id: toStop.id, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude });
      } else {
        legs.push({
          type: 'transfer',
          mode: 'walk',
          from_stop: { id: fromStop.id, name: fromStop.name, latitude: fromStop.latitude, longitude: fromStop.longitude },
          to_stop: { id: toStop.id, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude },
          walk_distance_m: edge.walkDistanceM,
          est_minutes: Math.round(edge.minutes),
          notes: edge.notes || null,
          stops: [
            { id: fromStop.id, name: fromStop.name, latitude: fromStop.latitude, longitude: fromStop.longitude },
            { id: toStop.id, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude },
          ],
        });
      }
      continue;
    }

    const lastLeg = legs[legs.length - 1];
    if (lastLeg && lastLeg.type === 'ride' && lastLeg.route_id === edge.routeId) {
      lastLeg.to_stop = { id: toStop.id, code: toStop.code, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude };
      lastLeg.stop_count += 1;
      lastLeg.distance_km = Number((lastLeg.distance_km + edge.distanceKm).toFixed(2));
      lastLeg.est_ride_minutes = Number((lastLeg.est_ride_minutes + edge.minutes).toFixed(1));
      lastLeg.stops.push({ id: toStop.id, code: toStop.code, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude });
    } else {
      const route = routesById.get(edge.routeId);
      const waitMin = Number((Number(route.avg_headway_minutes || 10) / 2).toFixed(1));
      legs.push({
        type: 'ride',
        mode: route.mode,
        route_id: Number(route.id),
        route_code: route.code,
        route_name: route.name,
        color_hex: route.color_hex,
        from_stop: { id: fromStop.id, code: fromStop.code, name: fromStop.name, latitude: fromStop.latitude, longitude: fromStop.longitude },
        to_stop: { id: toStop.id, code: toStop.code, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude },
        stop_count: 1,
        distance_km: Number(edge.distanceKm.toFixed(2)),
        est_wait_minutes: waitMin,
        est_ride_minutes: Number(edge.minutes.toFixed(1)),
        stops: [
          { id: fromStop.id, code: fromStop.code, name: fromStop.name, latitude: fromStop.latitude, longitude: fromStop.longitude },
          { id: toStop.id, code: toStop.code, name: toStop.name, latitude: toStop.latitude, longitude: toStop.longitude },
        ],
      });
    }
  }

  let totalMinutes = 0;
  let totalFareIdr = 0;
  let totalDistanceKm = 0;
  let prevOperator = null;
  let krlGroupDistanceKm = 0;
  let krlGroupPaidSoFar = 0;
  let lrtJbGroupDistanceKm = 0;
  let lrtJbGroupPaidSoFar = 0;
  let fareEstimated = false;
  let sameStopTransfers = 0;

  const resetRailGroups = () => {
    krlGroupDistanceKm = 0;
    krlGroupPaidSoFar = 0;
    lrtJbGroupDistanceKm = 0;
    lrtJbGroupPaidSoFar = 0;
  };

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (leg.type === 'ride') {
      if (i > 0 && legs[i - 1].type === 'ride') {
        sameStopTransfers += 1;
      }

      if (leg.mode === 'krl' && leg.route_code === 'A') {
        // KA Bandara Soekarno-Hatta uses separate non-integrated tickets/gates (not KRL-REG)
        resetRailGroups();
        leg.est_fare_idr = computeBasoettaFareIdr(leg);
        fareEstimated = true;
        totalFareIdr += leg.est_fare_idr;
        totalMinutes += leg.est_wait_minutes + leg.est_ride_minutes;
        totalDistanceKm += leg.distance_km;
        prevOperator = 'basoetta';
        continue;
      }

      if (leg.mode === 'krl') {
        lrtJbGroupDistanceKm = 0;
        lrtJbGroupPaidSoFar = 0;
        // Flag fare_estimated if any stop on this KRL leg uses PostGIS-estimated station distances
        const usesEstimatedDist = (leg.stops || []).some((st) => {
          const fullStop = stopsById.get(Number(st.id));
          return fullStop?.metadata?.distance_source === 'postgis_estimated';
        });
        if (usesEstimatedDist) {
          fareEstimated = true;
        }

        // Consecutive KRL legs inside the paid rail system share one integrated distance fare
        if (prevOperator === 'krl') {
          krlGroupDistanceKm = Number((krlGroupDistanceKm + leg.distance_km).toFixed(2));
          const fareResult = computeFare('krl', krlGroupDistanceKm, fareRules);
          const incrementalFare = Math.max(0, fareResult.fareIdr - krlGroupPaidSoFar);
          leg.est_fare_idr = incrementalFare;
          krlGroupPaidSoFar = fareResult.fareIdr;
          if (fareResult.estimated) {
            fareEstimated = true;
          }
        } else {
          krlGroupDistanceKm = leg.distance_km;
          const fareResult = computeFare('krl', krlGroupDistanceKm, fareRules);
          leg.est_fare_idr = fareResult.fareIdr;
          krlGroupPaidSoFar = fareResult.fareIdr;
          if (fareResult.estimated) {
            fareEstimated = true;
          }
        }
        prevOperator = 'krl';
      } else if (leg.mode === 'lrt' && leg.route_code === 'LJ') {
        // LRT Jakarta uses flat Rp5.000 per trip, separate from LRT Jabodebek
        resetRailGroups();
        const fareResult = computeFare('lrt', leg.distance_km, fareRules, {
          routeCode: 'LJ',
          service: 'lrt_jakarta',
        });
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) {
          fareEstimated = true;
        }
        prevOperator = 'lrt_jakarta';
      } else if (leg.mode === 'lrt') {
        // LRT Jabodebek (Cibubur & Bekasi) integrates distance fare across transfers at Cawang
        krlGroupDistanceKm = 0;
        krlGroupPaidSoFar = 0;
        const usesEstimatedDist = (leg.stops || []).some((st) => {
          const fullStop = stopsById.get(Number(st.id));
          return fullStop?.metadata?.distance_source === 'postgis_estimated';
        });
        if (usesEstimatedDist) {
          fareEstimated = true;
        }

        if (prevOperator === 'lrt_jabodebek') {
          lrtJbGroupDistanceKm = Number((lrtJbGroupDistanceKm + leg.distance_km).toFixed(2));
          const fareResult = computeFare('lrt', lrtJbGroupDistanceKm, fareRules, {
            routeCode: leg.route_code,
            service: 'lrt_jabodebek',
          });
          const incrementalFare = Math.max(0, fareResult.fareIdr - lrtJbGroupPaidSoFar);
          leg.est_fare_idr = incrementalFare;
          lrtJbGroupPaidSoFar = fareResult.fareIdr;
          if (fareResult.estimated) {
            fareEstimated = true;
          }
        } else {
          lrtJbGroupDistanceKm = leg.distance_km;
          const fareResult = computeFare('lrt', lrtJbGroupDistanceKm, fareRules, {
            routeCode: leg.route_code,
            service: 'lrt_jabodebek',
          });
          leg.est_fare_idr = fareResult.fareIdr;
          lrtJbGroupPaidSoFar = fareResult.fareIdr;
          if (fareResult.estimated) {
            fareEstimated = true;
          }
        }
        prevOperator = 'lrt_jabodebek';
      } else if (leg.mode === 'mrt') {
        resetRailGroups();
        const fareResult = computeFare('mrt', leg.distance_km, fareRules, {
          fromCode: leg.from_stop?.code,
          toCode: leg.to_stop?.code,
        });
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) {
          fareEstimated = true;
        }
        prevOperator = 'mrt';
      } else if (leg.mode === 'transjakarta' && prevOperator === 'transjakarta') {
        // TransJakarta BRT corridor-to-corridor transfers inside a halte/hub share one flat fare
        leg.est_fare_idr = 0;
        prevOperator = 'transjakarta';
      } else {
        resetRailGroups();
        const fareResult = computeFare(leg.mode, leg.distance_km, fareRules);
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) {
          fareEstimated = true;
        }
        prevOperator = leg.mode;
      }

      totalFareIdr += leg.est_fare_idr;
      totalMinutes += leg.est_wait_minutes + leg.est_ride_minutes;
      totalDistanceKm += leg.distance_km;
    } else {
      totalMinutes += leg.est_minutes;
      // Keep prevOperator='transjakarta' across short internal BRT hub/platform walks (<= 150 m)
      const isInternalBrtTransfer =
        prevOperator === 'transjakarta' &&
        typeof leg.walk_distance_m === 'number' &&
        leg.walk_distance_m <= 150 &&
        String(leg.notes || '').includes('TransJakarta');
      if (!isInternalBrtTransfer) {
        prevOperator = null;
        resetRailGroups();
      }
    }
  }

  return {
    label: 'estimasi',
    total_est_minutes: Math.round(totalMinutes),
    total_est_fare_idr: totalFareIdr,
    fare_estimated: fareEstimated,
    total_distance_km: Number(totalDistanceKm.toFixed(1)),
    transfer_count: legs.filter((l) => l.type === 'transfer').length + sameStopTransfers,
    legs,
  };
}

function compareRoutes(a, b, sort) {
  if (sort === 'cheapest') {
    return (
      a.total_est_fare_idr - b.total_est_fare_idr ||
      a.total_est_minutes - b.total_est_minutes ||
      a.transfer_count - b.transfer_count
    );
  }
  if (sort === 'fewest_transfers') {
    return (
      a.transfer_count - b.transfer_count ||
      a.total_est_minutes - b.total_est_minutes ||
      a.total_est_fare_idr - b.total_est_fare_idr
    );
  }
  return (
    a.total_est_minutes - b.total_est_minutes ||
    a.total_est_fare_idr - b.total_est_fare_idr ||
    a.transfer_count - b.transfer_count
  );
}

/**
 * Plans up to 3 distinct routes between fromStopId and toStopId (FR-5..FR-8).
 * Optional options: { modes?: string[] | null, sort?: 'fastest' | 'cheapest' | 'fewest_transfers' }
 */
export async function planRoutes(fromStopId, toStopId, options = {}) {
  const network = await loadNetworkData();

  if (!network.stopsById.has(fromStopId) || !network.stopsById.has(toStopId)) {
    return { error: 'Stop not found', status: 404 };
  }
  if (fromStopId === toStopId) {
    return { error: 'Origin and destination must be different', status: 400 };
  }

  const allowedModes =
    Array.isArray(options?.modes) && options.modes.length > 0
      ? new Set(options.modes)
      : null;
  const sort = VALID_ROUTE_SORTS.has(options?.sort) ? options.sort : 'fastest';

  const results = [];
  const seenSignatures = new Set();
  const penaltyEdgeCounts = new Map();

  const tryPush = (pathEdges, penalize = true) => {
    if (!pathEdges) return false;
    const sig = pathEdges.map((p) => p.edgeSig).join('|');
    if (!seenSignatures.has(sig)) {
      seenSignatures.add(sig);
      results.push(summarizePath(pathEdges, network));
    }
    if (penalize) {
      for (const p of pathEdges) {
        penaltyEdgeCounts.set(p.edgeSig, (penaltyEdgeCounts.get(p.edgeSig) || 0) + 1);
      }
    }
    return true;
  };

  // Extra specialized candidate passes for fewest_transfers / cheapest
  if (sort === 'fewest_transfers') {
    const directCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      transferPenalty: 25,
    });
    tryPush(directCandidate, false);
  } else if (sort === 'cheapest') {
    const cheapCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      preferCheapModes: true,
    });
    tryPush(cheapCandidate, false);
  }

  const maxAttempts = sort === 'fastest' ? 3 : 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pathEdges = runDijkstra(fromStopId, toStopId, network, penaltyEdgeCounts, { allowedModes });
    if (!tryPush(pathEdges, true)) break;
  }

  results.sort((a, b) => compareRoutes(a, b, sort));

  return {
    origin: network.stopsById.get(fromStopId),
    destination: network.stopsById.get(toStopId),
    assumptions: 'Waktu tempuh dan tarif bersifat estimasi berdasarkan rata-rata waktu antar perhentian, headway rata-rata, dan aturan tarif statis.',
    routes: results.slice(0, 3),
  };
}
