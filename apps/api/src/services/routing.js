import { pool } from '../config/db.js';
import { DEFAULT_SERVICE_HOURS, env } from '../config/env.js';
import { calculateJakLingkoIntegration, computeFare } from './fare.service.js';
import { MinHeap } from '../utils/minHeap.js';
import {
  evaluateRouteService,
  formatMinuteOfDayWib,
  parseDepartAt,
} from '../utils/wibTime.js';

const NETWORK_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let networkCache = null; // { data, expiresAt }
let inFlightNetworkLoad = null;

export function invalidateNetworkCache() {
  networkCache = null;
  inFlightNetworkLoad = null;
}

async function fetchNetworkDataFromDb() {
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

  // Build ride edges while collapsing temporarily inactive (is_active=FALSE) pass-through stops:
  // trains/buses pass through inactive stops with full accumulated time & distance,
  // but passengers can never board, alight, or transfer at an inactive stop.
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

  // Add manual intermodal transfer edges (only between active stops)
  for (const tr of transfersRes.rows) {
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

  return {
    stopsById,
    routesById,
    serviceWindowsByRouteId,
    adj,
    fareRules: faresRes.rows,
  };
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
 * Time-aware Dijkstra over (stopId, currentRouteId) states so boarding wait time
 * (evaluated from route_service_windows at the exact WIB boarding minute) is charged
 * once per route boarding, and officially closed services are excluded.
 */
function runDijkstra(fromStopId, toStopId, network, penaltyEdgeCounts = new Map(), options = {}) {
  const { routesById, serviceWindowsByRouteId, adj } = network;
  const {
    allowedModes = null,
    transferPenalty = 0,
    preferCheapModes = false,
    departInfo = null,
    enforceServiceHours = true,
  } = options;
  const startKey = `${fromStopId}:none`;

  const dist = new Map([[startKey, 0]]);
  const prev = new Map(); // stateKey -> { prevKey, edge, fromStopId, edgeSig, waitMin, serviceEval }
  const visited = new Set();

  let seq = 0;
  const queue = new MinHeap((a, b) => a.cost - b.cost || a.seq - b.seq);
  queue.push({
    key: startKey,
    stopId: fromStopId,
    routeId: null,
    cost: 0,
    elapsedMin: 0,
    seq: seq++,
  });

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
      let waitMin = 0;
      let serviceEval = null;

      // Evaluate service hours & wait time (headway / 2) when boarding a new route
      if (edge.kind === 'ride' && curr.routeId !== edge.routeId) {
        const windows = serviceWindowsByRouteId?.get(edge.routeId) || [];
        const fallbackHw = Number(edgeRoute?.avg_headway_minutes || 10);

        if (departInfo && windows.length > 0) {
          const krlTol =
            env.serviceHours?.krlToleranceMin ?? DEFAULT_SERVICE_HOURS.krlToleranceMin;
          const toleranceMinutes = edgeRoute?.mode === 'krl' ? krlTol : 0;
          serviceEval = evaluateRouteService(
            windows,
            {
              dayOfWeek: departInfo.dayOfWeek,
              minuteOfDay: departInfo.minuteOfDay + curr.elapsedMin,
            },
            fallbackHw,
            { toleranceMinutes }
          );
          if (enforceServiceHours && !serviceEval.operating) {
            continue;
          }
          waitMin = Number((serviceEval.headwayMinutes / 2).toFixed(1));
        } else {
          waitMin = Number((fallbackHw / 2).toFixed(1));
        }

        stepCost += waitMin;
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
      const nextElapsedMin = curr.elapsedMin + waitMin + edge.minutes;
      if (nextCost < (dist.get(nextKey) ?? Infinity)) {
        dist.set(nextKey, nextCost);
        prev.set(nextKey, {
          prevKey: curr.key,
          edge,
          fromStopId: curr.stopId,
          edgeSig,
          waitMin,
          serviceEval,
        });
        queue.push({
          key: nextKey,
          stopId: edge.toStopId,
          routeId: nextRouteId,
          cost: nextCost,
          elapsedMin: nextElapsedMin,
          seq: seq++,
        });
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

function summarizePath(pathEdges, network, departInfo) {
  const { stopsById, routesById, fareRules } = network;
  const legs = [];
  const fareOptsBase = departInfo?.date ? { now: departInfo.date } : {};

  for (const step of pathEdges) {
    const { edge, fromStopId, waitMin, serviceEval } = step;
    const fromStop = stopsById.get(fromStopId);
    const toStop = stopsById.get(edge.toStopId);

    if (edge.kind === 'transfer') {
      const lastLeg = legs[legs.length - 1];
      if (lastLeg && lastLeg.type === 'transfer') {
        lastLeg.to_stop = {
          id: toStop.id,
          name: toStop.name,
          latitude: toStop.latitude,
          longitude: toStop.longitude,
        };
        lastLeg.walk_distance_m = (lastLeg.walk_distance_m || 0) + (edge.walkDistanceM || 0);
        lastLeg.est_minutes = Math.round(lastLeg.est_minutes + edge.minutes);
        lastLeg.stops.push({
          id: toStop.id,
          name: toStop.name,
          latitude: toStop.latitude,
          longitude: toStop.longitude,
        });
      } else {
        legs.push({
          type: 'transfer',
          mode: 'walk',
          from_stop: {
            id: fromStop.id,
            name: fromStop.name,
            latitude: fromStop.latitude,
            longitude: fromStop.longitude,
          },
          to_stop: {
            id: toStop.id,
            name: toStop.name,
            latitude: toStop.latitude,
            longitude: toStop.longitude,
          },
          walk_distance_m: edge.walkDistanceM,
          est_minutes: Math.round(edge.minutes),
          notes: edge.notes || null,
          stops: [
            {
              id: fromStop.id,
              name: fromStop.name,
              latitude: fromStop.latitude,
              longitude: fromStop.longitude,
            },
            {
              id: toStop.id,
              name: toStop.name,
              latitude: toStop.latitude,
              longitude: toStop.longitude,
            },
          ],
        });
      }
      continue;
    }

    const lastLeg = legs[legs.length - 1];
    if (lastLeg && lastLeg.type === 'ride' && lastLeg.route_id === edge.routeId) {
      lastLeg.to_stop = {
        id: toStop.id,
        code: toStop.code,
        name: toStop.name,
        latitude: toStop.latitude,
        longitude: toStop.longitude,
      };
      lastLeg.stop_count += 1;
      lastLeg.distance_km = Number((lastLeg.distance_km + edge.distanceKm).toFixed(2));
      lastLeg.est_ride_minutes = Number((lastLeg.est_ride_minutes + edge.minutes).toFixed(1));
      lastLeg.stops.push({
        id: toStop.id,
        code: toStop.code,
        name: toStop.name,
        latitude: toStop.latitude,
        longitude: toStop.longitude,
      });
    } else {
      const route = routesById.get(edge.routeId);
      const effectiveWait =
        typeof waitMin === 'number' && waitMin > 0
          ? waitMin
          : Number((Number(route.avg_headway_minutes || 10) / 2).toFixed(1));
      legs.push({
        type: 'ride',
        mode: route.mode,
        route_id: Number(route.id),
        route_code: route.code,
        route_name: route.name,
        color_hex: route.color_hex,
        from_stop: {
          id: fromStop.id,
          code: fromStop.code,
          name: fromStop.name,
          latitude: fromStop.latitude,
          longitude: fromStop.longitude,
        },
        to_stop: {
          id: toStop.id,
          code: toStop.code,
          name: toStop.name,
          latitude: toStop.latitude,
          longitude: toStop.longitude,
        },
        stop_count: 1,
        distance_km: Number(edge.distanceKm.toFixed(2)),
        est_wait_minutes: effectiveWait,
        est_ride_minutes: Number(edge.minutes.toFixed(1)),
        hours_assumed: Boolean(serviceEval?.isAssumed),
        service_warning: serviceEval?.lastServiceWarning || null,
        stops: [
          {
            id: fromStop.id,
            code: fromStop.code,
            name: fromStop.name,
            latitude: fromStop.latitude,
            longitude: fromStop.longitude,
          },
          {
            id: toStop.id,
            code: toStop.code,
            name: toStop.name,
            latitude: toStop.latitude,
            longitude: toStop.longitude,
          },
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
        const usesEstimatedDist = (leg.stops || []).some((st) => {
          const fullStop = stopsById.get(Number(st.id));
          return fullStop?.metadata?.distance_source === 'postgis_estimated';
        });
        if (usesEstimatedDist) {
          fareEstimated = true;
        }

        if (prevOperator === 'krl') {
          krlGroupDistanceKm = Number((krlGroupDistanceKm + leg.distance_km).toFixed(2));
          const fareResult = computeFare('krl', krlGroupDistanceKm, fareRules, fareOptsBase);
          const incrementalFare = Math.max(0, fareResult.fareIdr - krlGroupPaidSoFar);
          leg.est_fare_idr = incrementalFare;
          krlGroupPaidSoFar = fareResult.fareIdr;
          if (fareResult.estimated) {
            fareEstimated = true;
          }
        } else {
          krlGroupDistanceKm = leg.distance_km;
          const fareResult = computeFare('krl', krlGroupDistanceKm, fareRules, fareOptsBase);
          leg.est_fare_idr = fareResult.fareIdr;
          krlGroupPaidSoFar = fareResult.fareIdr;
          if (fareResult.estimated) {
            fareEstimated = true;
          }
        }
        prevOperator = 'krl';
      } else if (leg.mode === 'lrt' && leg.route_code === 'LJ') {
        resetRailGroups();
        const fareResult = computeFare('lrt', leg.distance_km, fareRules, {
          ...fareOptsBase,
          routeCode: 'LJ',
          service: 'lrt_jakarta',
        });
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) {
          fareEstimated = true;
        }
        prevOperator = 'lrt_jakarta';
      } else if (leg.mode === 'lrt') {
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
            ...fareOptsBase,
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
            ...fareOptsBase,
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
          ...fareOptsBase,
          fromCode: leg.from_stop?.code,
          toCode: leg.to_stop?.code,
        });
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) {
          fareEstimated = true;
        }
        prevOperator = 'mrt';
      } else if (leg.mode === 'transjakarta' && prevOperator === 'transjakarta') {
        leg.est_fare_idr = 0;
        prevOperator = 'transjakarta';
      } else {
        resetRailGroups();
        const fareResult = computeFare(leg.mode, leg.distance_km, fareRules, fareOptsBase);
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

  const warnings = [];
  const seenWarnings = new Set();
  const pushWarning = (msg) => {
    if (msg && !seenWarnings.has(msg)) {
      seenWarnings.add(msg);
      warnings.push(msg);
    }
  };

  let hasAssumedHours = false;
  for (const leg of legs) {
    if (leg.type !== 'ride') continue;
    if (leg.service_warning) {
      pushWarning(`${leg.route_name}: ${leg.service_warning}`);
    }
    if (leg.hours_assumed) {
      hasAssumedHours = true;
    }
  }
  if (hasAssumedHours) {
    pushWarning('Sebagian layanan memakai jam perkiraan — cek aplikasi operator sebelum berangkat.');
  }

  const normalFareIdr = totalFareIdr;
  const jaklingko = calculateJakLingkoIntegration(legs);
  const effectiveFareIdr = jaklingko.applied
    ? Math.max(0, normalFareIdr - jaklingko.savings_idr)
    : normalFareIdr;

  const roundedMinutes = Math.round(totalMinutes);
  const estArrivalWib = departInfo
    ? formatMinuteOfDayWib(departInfo.minuteOfDay + roundedMinutes)
    : null;

  return {
    label: 'estimasi',
    total_est_minutes: roundedMinutes,
    total_est_fare_idr: effectiveFareIdr,
    normal_est_fare_idr: normalFareIdr,
    jaklingko,
    fare_estimated: fareEstimated,
    has_assumed_hours: hasAssumedHours,
    warnings,
    est_arrival_wib: estArrivalWib,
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
 * When no routes operate at `departInfo`, compute the earliest WIB time the
 * physical route becomes available (based on official route_service_windows).
 */
function findNextServiceInfo(fromStopId, toStopId, network, allowedModes, departInfo) {
  const unconstrained = runDijkstra(fromStopId, toStopId, network, new Map(), {
    allowedModes,
    departInfo,
    enforceServiceHours: false,
  });
  if (!unconstrained) {
    return { service_notice: null, next_service_at: null };
  }

  const routeIds = [...new Set(unconstrained.filter((s) => s.edge.kind === 'ride').map((s) => s.edge.routeId))];
  let latestOpeningMinute = null;

  for (const rid of routeIds) {
    const windows = network.serviceWindowsByRouteId?.get(rid) || [];
    if (windows.length === 0) continue;
    const route = network.routesById.get(rid);
    const krlTol =
      env.serviceHours?.krlToleranceMin ?? DEFAULT_SERVICE_HOURS.krlToleranceMin;
    const toleranceMinutes = route?.mode === 'krl' ? krlTol : 0;
    const evalRes = evaluateRouteService(
      windows,
      { dayOfWeek: departInfo.dayOfWeek, minuteOfDay: departInfo.minuteOfDay },
      route?.avg_headway_minutes || 10,
      { toleranceMinutes }
    );
    if (!evalRes.operating && evalRes.nextServiceMinute !== null) {
      if (latestOpeningMinute === null || evalRes.nextServiceMinute > latestOpeningMinute) {
        latestOpeningMinute = evalRes.nextServiceMinute;
      }
    }
  }

  if (latestOpeningMinute === null) {
    return {
      service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} WIB untuk rute ini. Coba pilih jam keberangkatan lain.`,
      next_service_at: null,
    };
  }

  const nextHhmm = formatMinuteOfDayWib(latestOpeningMinute);
  const isNextDay = latestOpeningMinute >= 1440;
  const dayHint = isNextDay ? ' besok' : '';
  return {
    service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} WIB. Layanan pertama untuk rute ini tersedia sekitar ${nextHhmm} WIB${dayHint} (perkiraan, cek aplikasi operator).`,
    next_service_at: nextHhmm,
  };
}

/**
 * Plans up to 3 distinct routes between fromStopId and toStopId (FR-5..FR-8).
 * Optional options:
 * - modes?: string[] | null
 * - sort?: 'fastest' | 'cheapest' | 'fewest_transfers'
 * - departAt?: string | Date | parsed departInfo (defaults to now WIB)
 */
export async function planRoutes(fromStopId, toStopId, options = {}) {
  const network = await loadNetworkData();

  if (!network.stopsById.has(fromStopId) || !network.stopsById.has(toStopId)) {
    return { error: 'Stop not found', status: 404 };
  }
  if (fromStopId === toStopId) {
    return { error: 'Origin and destination must be different', status: 400 };
  }

  let departInfo;
  if (options?.departAt && typeof options.departAt === 'object' && options.departAt.date instanceof Date) {
    departInfo = options.departAt;
  } else if (options?.departAt instanceof Date) {
    departInfo = parseDepartAt(options.departAt.toISOString());
  } else {
    departInfo = parseDepartAt(options?.departAt);
  }
  if (departInfo?.error) {
    return { error: departInfo.error, status: 400 };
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
      results.push(summarizePath(pathEdges, network, departInfo));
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
      departInfo,
      enforceServiceHours: true,
    });
    tryPush(directCandidate, false);
  } else if (sort === 'cheapest') {
    const cheapCandidate = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      preferCheapModes: true,
      departInfo,
      enforceServiceHours: true,
    });
    tryPush(cheapCandidate, false);
  }

  const maxAttempts = sort === 'fastest' ? 3 : 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pathEdges = runDijkstra(fromStopId, toStopId, network, penaltyEdgeCounts, {
      allowedModes,
      departInfo,
      enforceServiceHours: true,
    });
    if (!tryPush(pathEdges, true)) break;
  }

  results.sort((a, b) => compareRoutes(a, b, sort));

  let serviceNotice = null;
  let nextServiceAt = null;
  if (results.length === 0) {
    const nextInfo = findNextServiceInfo(fromStopId, toStopId, network, allowedModes, departInfo);
    serviceNotice = nextInfo.service_notice;
    nextServiceAt = nextInfo.next_service_at;
  }

  return {
    origin: network.stopsById.get(fromStopId),
    destination: network.stopsById.get(toStopId),
    depart_at: departInfo.isoWib,
    depart_time_wib: departInfo.hhmm,
    day_type: departInfo.dayType,
    service_notice: serviceNotice,
    next_service_at: nextServiceAt,
    assumptions:
      'Waktu tempuh, jam operasional, dan tarif bersifat estimasi berdasarkan rata-rata waktu antar perhentian, headway per periode, dan aturan tarif statis. Hari libur nasional mengikuti pola akhir pekan.',
    routes: results.slice(0, 3),
  };
}
