import type { ServiceEvaluationResult } from '../../utils/wibTime.js';
import type { NetworkRoute, RideEdge, RoutingState, CostLabel, PathStep, NetworkData, PathfindingOptions } from './types.js';
import { DEFAULT_SERVICE_HOURS, env } from '../../config/env.js';
import { MinHeap } from '../../utils/minHeap.js';
import { evaluateRouteService, getZoneParts, isServiceDayActive } from '../../utils/wibTime.js';
import { regionTimeZone } from '../region.service.js';

const MINUTES_PER_DAY = 1440;
const MINUTE_EPSILON = 1e-8;
// A fresh leg after returning with a WH ticket must actually use it on WF.
const NEEDS_FEEDER = 3;

function baseStateKey(stop: number, route: number | null, direction: number | null) {
  return `${stop}:${route ?? 'none'}:${direction ?? 'none'}`;
}

function isWhooshMainRoute(route: NetworkRoute | null | undefined) {
  return route?.mode === 'whoosh' && String(route.code || '').trim().toUpperCase() === 'WH';
}

function isWhooshFeederRoute(route: NetworkRoute | null | undefined) {
  return route?.mode === 'whoosh' && String(route.code || '').trim().toUpperCase() === 'WF';
}

function evaluateBoardingStep(edge: RideEdge, edgeRoute: NetworkRoute | null | undefined, curr: RoutingState, serviceWindowsByRouteId: NetworkData['serviceWindowsByRouteId'], options: PathfindingOptions & { transferPenalty: number }): { blocked: true } | { blocked: false; extraCost: number; waitMin: number; serviceEval: ServiceEvaluationResult | null } {
  const { transferPenalty, preferCheapModes, departInfo, enforceServiceHours } = options;
  const windows = serviceWindowsByRouteId?.get(edge.routeId) || [];
  const fallbackHw = Number(edgeRoute?.avg_headway_minutes || 10);

  let waitMin = 0;
  let serviceEval: ServiceEvaluationResult | null = null;

  if (departInfo && windows.length > 0) {
    const krlTol =
      env.serviceHours?.krlToleranceMin ?? DEFAULT_SERVICE_HOURS.krlToleranceMin;
    const toleranceMinutes = edgeRoute?.mode === 'krl' ? krlTol : 0;
    const routeZone = edgeRoute?.timezone ?? regionTimeZone(edgeRoute?.region_code);
    const local = routeZone === departInfo.timeZone
      ? { dayOfWeek: departInfo.dayOfWeek, minuteOfDay: departInfo.minuteOfDay + curr.elapsedMin }
      : getZoneParts(new Date(departInfo.date.getTime() + curr.elapsedMin * 60_000), routeZone);
    const zoneLabel =
      routeZone === 'Asia/Makassar' ? 'WITA' : routeZone === 'Asia/Jayapura' ? 'WIT' : 'WIB';
    serviceEval = evaluateRouteService(
      windows,
      {
        dayOfWeek: local.dayOfWeek,
        minuteOfDay: local.minuteOfDay,
      },
      fallbackHw,
      { toleranceMinutes, zoneLabel }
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

// Only called on a blocked first boarding. Check even excluded edges so this
// proof never depends on a particular sort, penalty or mode restriction.
function isOnlyEntrance(adj: NetworkData['adj'], origin: number, direct: RideEdge) {
  for (const [from, edges] of adj) {
    for (const edge of edges) {
      if (edge.toStopId === direct.toStopId && (from !== origin || edge !== direct)) return false;
      if (edge.toStopId === origin && edge.routeId === direct.routeId &&
          edge.directionId === direct.directionId) return false;
    }
  }
  return true;
}

function reconstructPath(prev: Map<string, PathStep>, bestEndKey: string) {
  const pathEdges: PathStep[] = [];
  let cursor = bestEndKey;
  while (prev.has(cursor)) {
    const step = prev.get(cursor)!;
    pathEdges.push(step);
    cursor = step.prevKey;
  }
  pathEdges.reverse();
  return pathEdges;
}

/**
 * Time-aware Dijkstra over stop, route and (when published) train run. Window-based
 * services charge a headway wait. Timetabled services follow individual calls and dwell times.
 */
export function runDijkstra(
  fromStopId: number,
  toStopId: number,
  network: NetworkData,
  penaltyEdgeCounts = new Map<string, number>(),
  options: PathfindingOptions = {}
) {
  const { routesById, serviceWindowsByRouteId, adj } = network;
  const {
    allowedModes = null,
    transferPenalty = 0,
    preferCheapModes = false,
    departInfo = null,
    enforceServiceHours = true,
    stopPenalties = null,
    directRouteId = null,
    excludedRouteIds = null,
  } = options;
  const boardingOpts = { transferPenalty, preferCheapModes, departInfo, enforceServiceHours };
  const startKey = baseStateKey(fromStopId, null, null);

  const dist = new Map([[startKey, { cost: 0, scheduledBoardings: 0 }]]);
  const prev = new Map<string, PathStep>(); // stateKey -> { prevKey, edge, fromStopId, edgeSig, waitMin, serviceEval }
  const visited = new Set<string>();

  let seq = 0;
  const compareCost = (a: CostLabel, b: CostLabel) => a.cost - b.cost || a.scheduledBoardings - b.scheduledBoardings;
  const queue = new MinHeap<RoutingState>((a, b) => compareCost(a, b) || a.seq - b.seq);
  queue.push({
    key: startKey,
    stopId: fromStopId,
    routeId: null,
    directionId: null,
    tripKey: null,
    tripDay: null,
    tripCall: null,
    whooshState: 0, // 0 = neutral, 1 = rode WH (satisfied), 2 = rode WF before WH (must ride WH next)
    cost: 0,
    scheduledBoardings: 0,
    elapsedMin: 0,
    seq: seq++,
  });

  let bestEndKey: string | null = null;
  let bestEndCost = Infinity;

  while (queue.size > 0) {
    const curr = queue.pop()!;
    if (visited.has(curr.key)) continue;
    visited.add(curr.key);

    if (curr.stopId === toStopId && curr.whooshState !== 2 && curr.whooshState !== NEEDS_FEEDER) {
      bestEndKey = curr.key;
      bestEndCost = curr.cost;
      break;
    }

    const edges = adj.get(curr.stopId) || [];
    for (const edge of edges) {
      if (directRouteId !== null && (edge.kind !== 'ride' || edge.routeId !== directRouteId)) continue;
      let edgeRoute: NetworkRoute | null | undefined = null;
      let nextWhooshState = curr.whooshState;
      if (edge.kind === 'ride') {
        edgeRoute = routesById.get(edge.routeId);
        if (excludedRouteIds?.has(edge.routeId)) continue;
        if (allowedModes && (!edgeRoute || !allowedModes.has(edgeRoute.mode))) continue;

        if (isWhooshMainRoute(edgeRoute)) {
          if (curr.whooshState === NEEDS_FEEDER) continue;
          nextWhooshState = 1;
        } else if (isWhooshFeederRoute(edgeRoute)) {
          nextWhooshState = curr.whooshState === 1 || curr.whooshState === NEEDS_FEEDER ? 1 : 2;
        } else if (curr.whooshState === 2) {
          // Once KA Feeder Whoosh (WF) is boarded prior to WH, passengers may only transfer to WH
          continue;
        }
      }

      const nextRouteId = edge.kind === 'ride' ? edge.routeId : null;
      const nextDirectionId = edge.kind === 'ride' ? edge.directionId : null;
      // TC-K2 is mapped as a loop split across directions 0 and 1.
      // Both joins continue on the same vehicle, unlike a normal direction change.
      const continuesAcrossDirections = edgeRoute?.code === 'TC-K2';
      const closesCirebonLoop = continuesAcrossDirections &&
        curr.routeId === nextRouteId && curr.directionId !== null &&
        curr.directionId !== nextDirectionId;
      const nextTripCode = edge.tripCode ?? null;
      const tripKey = nextTripCode === null ? null : `${nextTripCode}:${edge.directionId}:${edge.validFrom}`;
      const staysOnTrip = tripKey !== null && curr.routeId === nextRouteId && curr.tripKey === tripKey;
      if (directRouteId !== null && curr.tripKey !== null && !staysOnTrip) continue;
      if (staysOnTrip && curr.tripCall !== (edge.fromCall ?? null)) continue;

      const boardingRide = tripKey === null
        ? curr.routeId !== nextRouteId || (curr.directionId !== nextDirectionId && !closesCirebonLoop)
        : !staysOnTrip;
      if (curr.stopId === fromStopId && curr.key !== startKey && (edge.kind === 'transfer' || boardingRide)) {
        if (curr.whooshState !== 1 || isWhooshMainRoute(edgeRoute)) continue;
        if (!isWhooshFeederRoute(edgeRoute)) nextWhooshState = NEEDS_FEEDER;
      }

      let tripDay: number | null = null;
      let dwellOrWait = 0;
      if (tripKey !== null && enforceServiceHours && departInfo) {
        const routeZone = edgeRoute?.timezone ?? regionTimeZone(edgeRoute?.region_code);
        const local = getZoneParts(departInfo.date, routeZone);
        const readyMinute = local.minuteOfDay + departInfo.date.getUTCSeconds() / 60 +
          departInfo.date.getUTCMilliseconds() / 60_000 + curr.elapsedMin;
        tripDay = staysOnTrip ? curr.tripDay : Math.ceil(
          (readyMinute - edge.departure! - MINUTE_EPSILON) / MINUTES_PER_DAY
        );
        const serviceDate = new Date(Date.parse(`${local.isoDate}T00:00:00Z`) + tripDay! * 86_400_000).toISOString().slice(0, 10);
        if (tripDay! < -1 || tripDay! > 1 || tripDay! > Math.floor(readyMinute / MINUTES_PER_DAY) ||
            !isServiceDayActive(serviceDate, edge.serviceDays, edge.validFrom, edge.validUntil)) continue;
        dwellOrWait = edge.departure! + tripDay! * MINUTES_PER_DAY - readyMinute;
        if (dwellOrWait < -MINUTE_EPSILON) continue;
        dwellOrWait = Math.max(0, dwellOrWait);
      }

      const nextKey = baseStateKey(edge.toStopId, nextRouteId, nextDirectionId) +
        (tripKey === null ? '' : `:trip:${tripKey}:${tripDay}:${edge.toCall ?? ''}`) +
        (nextWhooshState === 0 ? '' : `:w${nextWhooshState}`);
      if (visited.has(nextKey)) continue;
      // A ride and a walk have different state keys at the same stop.
      // Don't walk back to the alighting point just to advance the clock.
      if (edge.kind === 'transfer') {
        let step = prev.get(curr.key);
        while (step?.edge.kind === 'transfer' && step.fromStopId !== edge.toStopId) {
          step = prev.get(step.prevKey);
        }
        if (step?.edge.kind === 'transfer') continue;
      }

      let rideMinutes = edge.minutes;
      let extraCost = 0;
      let waitMin = 0;
      let serviceEval: ServiceEvaluationResult | null = null;

      if (nextTripCode !== null) {
        if (boardingRide) waitMin = dwellOrWait;
        else rideMinutes += dwellOrWait;
        extraCost = waitMin + (boardingRide && curr.routeId !== null ? transferPenalty : 0);
        if (boardingRide && preferCheapModes && edge.fromCall != null) extraCost += 300;
      } else if (edge.kind === 'ride' && boardingRide) {
        const boarding = evaluateBoardingStep(
          edge,
          edgeRoute,
          curr,
          serviceWindowsByRouteId,
          boardingOpts
        );
        if (boarding.blocked) {
          // A fresh ordinary ride ending here cannot satisfy a pending feeder.
          // Keep general search for ticket services and direction-changing loops.
          if (curr.key === startKey && edge.toStopId === toStopId && edgeRoute &&
              edgeRoute.mode !== 'whoosh' && !continuesAcrossDirections &&
              isOnlyEntrance(adj, fromStopId, edge)) return null;
          continue;
        }
        waitMin = boarding.waitMin;
        serviceEval = boarding.serviceEval;
        extraCost = boarding.extraCost;
      } else if (edge.kind === 'transfer' && transferPenalty > 0) {
        extraCost = transferPenalty;
      }

      let stepCost = rideMinutes + extraCost;
      const edgeSig = `${curr.stopId}->${edge.toStopId}:${edge.routeId ?? 'walk'}`;
      const hitCount = penaltyEdgeCounts.get(edgeSig) || 0;
      if (hitCount > 0) {
        const factor = Math.pow(1.8, hitCount);
        // A later train carries the same wait at a different station. Penalize its
        // ride edge, so moving that wait on paper doesn't create a better alternative.
        stepCost = nextTripCode === null ? stepCost * factor : rideMinutes * factor + extraCost;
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

      const nextLabel = {
        cost: curr.cost + stepCost,
        scheduledBoardings: curr.scheduledBoardings + Number(boardingRide && nextTripCode !== null),
      };
      const nextElapsedMin = curr.elapsedMin + waitMin + rideMinutes;
      const currentLabel = dist.get(nextKey);
      if (!currentLabel || compareCost(nextLabel, currentLabel) < 0) {
        dist.set(nextKey, nextLabel);
        prev.set(nextKey, {
          prevKey: curr.key,
          edge,
          fromStopId: curr.stopId,
          edgeSig,
          waitMin,
          rideMinutes,
          boardingRide,
          serviceEval,
        });
        queue.push({
          key: nextKey,
          stopId: edge.toStopId,
          routeId: nextRouteId,
          directionId: nextDirectionId,
          tripKey,
          tripDay,
          tripCall: edge.toCall ?? null,
          whooshState: nextWhooshState,
          ...nextLabel,
          elapsedMin: nextElapsedMin,
          seq: seq++,
        });
      }
    }
  }

  if (!bestEndKey || !Number.isFinite(bestEndCost)) return null;
  return reconstructPath(prev, bestEndKey);
}
