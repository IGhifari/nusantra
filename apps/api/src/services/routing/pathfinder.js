import { DEFAULT_SERVICE_HOURS, env } from '../../config/env.js';
import { MinHeap } from '../../utils/minHeap.js';
import { evaluateRouteService } from '../../utils/wibTime.js';

function isWhooshMainRoute(route) {
  return route?.mode === 'whoosh' && String(route.code || '').trim().toUpperCase() === 'WH';
}

function isWhooshFeederRoute(route) {
  return route?.mode === 'whoosh' && String(route.code || '').trim().toUpperCase() === 'WF';
}

function evaluateBoardingStep(edge, edgeRoute, curr, serviceWindowsByRouteId, options) {
  const { transferPenalty, preferCheapModes, departInfo, enforceServiceHours } = options;
  const windows = serviceWindowsByRouteId?.get(edge.routeId) || [];
  const fallbackHw = Number(edgeRoute?.avg_headway_minutes || 10);

  let waitMin = 0;
  let serviceEval = null;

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
      return { blocked: true };
    }
    waitMin = Number((serviceEval.headwayMinutes / 2).toFixed(1));
  } else {
    waitMin = Number((fallbackHw / 2).toFixed(1));
  }

  let extraCost = waitMin;
  if (transferPenalty > 0 && curr.routeId !== null) {
    extraCost += transferPenalty;
  }
  if (preferCheapModes && edgeRoute) {
    // Bias graph exploration toward lower-fare commuter modes when searching cheapest candidates
    if (edgeRoute.mode === 'whoosh') extraCost += 450;
    else if (edgeRoute.mode === 'krl' && edgeRoute.code === 'A') extraCost += 90;
    else if (edgeRoute.mode === 'mrt' || edgeRoute.mode === 'lrt') extraCost += 25;
  }

  return { blocked: false, extraCost, waitMin, serviceEval };
}

function reconstructPath(prev, bestEndKey) {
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

/**
 * Time-aware Dijkstra over (stopId, currentRouteId) states so boarding wait time
 * (evaluated from route_service_windows at the exact WIB boarding minute) is charged
 * once per route boarding, and officially closed services are excluded.
 */
export function runDijkstra(
  fromStopId,
  toStopId,
  network,
  penaltyEdgeCounts = new Map(),
  options = {}
) {
  const { routesById, serviceWindowsByRouteId, adj } = network;
  const {
    allowedModes = null,
    transferPenalty = 0,
    preferCheapModes = false,
    departInfo = null,
    enforceServiceHours = true,
    stopPenalties = null,
  } = options;
  const boardingOpts = { transferPenalty, preferCheapModes, departInfo, enforceServiceHours };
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
    whooshState: 0, // 0 = neutral, 1 = rode WH (satisfied), 2 = rode WF before WH (must ride WH next)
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

    if (curr.stopId === toStopId && curr.whooshState !== 2) {
      bestEndKey = curr.key;
      bestEndCost = curr.cost;
      break;
    }

    const edges = adj.get(curr.stopId) || [];
    for (const edge of edges) {
      let edgeRoute = null;
      let nextWhooshState = curr.whooshState;
      if (edge.kind === 'ride') {
        edgeRoute = routesById.get(edge.routeId);
        if (allowedModes && (!edgeRoute || !allowedModes.has(edgeRoute.mode))) continue;

        if (isWhooshMainRoute(edgeRoute)) {
          nextWhooshState = 1;
        } else if (isWhooshFeederRoute(edgeRoute)) {
          nextWhooshState = curr.whooshState === 1 ? 1 : 2;
        } else if (curr.whooshState === 2) {
          // Once KA Feeder Whoosh (WF) is boarded prior to WH, passengers may only transfer to WH
          continue;
        }
      }

      const nextRouteId = edge.kind === 'ride' ? edge.routeId : null;
      const nextKey =
        nextWhooshState === 0
          ? `${edge.toStopId}:${nextRouteId ?? 'none'}`
          : `${edge.toStopId}:${nextRouteId ?? 'none'}:w${nextWhooshState}`;
      if (visited.has(nextKey)) continue;

      let stepCost = edge.minutes;
      let waitMin = 0;
      let serviceEval = null;

      if (edge.kind === 'ride' && curr.routeId !== edge.routeId) {
        const boarding = evaluateBoardingStep(
          edge,
          edgeRoute,
          curr,
          serviceWindowsByRouteId,
          boardingOpts
        );
        if (boarding.blocked) continue;
        waitMin = boarding.waitMin;
        serviceEval = boarding.serviceEval;
        stepCost += boarding.extraCost;
      } else if (edge.kind === 'transfer' && transferPenalty > 0) {
        stepCost += transferPenalty;
      }

      const edgeSig = `${curr.stopId}->${edge.toStopId}:${edge.routeId ?? 'walk'}`;
      const hitCount = penaltyEdgeCounts.get(edgeSig) || 0;
      if (hitCount > 0) {
        stepCost *= Math.pow(1.8, hitCount);
      }

      if (
        stopPenalties &&
        stopPenalties.size > 0 &&
        edge.toStopId !== fromStopId &&
        edge.toStopId !== toStopId
      ) {
        const stopPenalty = stopPenalties.get(edge.toStopId);
        if (stopPenalty && stopPenalty.penaltyMinutes > 0) {
          stepCost += stopPenalty.penaltyMinutes;
        }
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
          whooshState: nextWhooshState,
          cost: nextCost,
          elapsedMin: nextElapsedMin,
          seq: seq++,
        });
      }
    }
  }

  if (!bestEndKey || !Number.isFinite(bestEndCost)) return null;
  return reconstructPath(prev, bestEndKey);
}
