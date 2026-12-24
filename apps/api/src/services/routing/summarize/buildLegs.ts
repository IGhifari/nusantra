import type { NetworkStop, NetworkRoute, PathStep, TransferEdge, RouteLeg } from '../types.js';
function toTransferStop(stop: NetworkStop) {
  return {
    id: stop.id,
    name: stop.name,
    latitude: stop.latitude,
    longitude: stop.longitude,
  };
}

function toRideStop(stop: NetworkStop) {
  return {
    id: stop.id,
    code: stop.code,
    name: stop.name,
    latitude: stop.latitude,
    longitude: stop.longitude,
  };
}

function appendTransferStep(legs: RouteLeg[], edge: TransferEdge, fromStop: NetworkStop, toStop: NetworkStop) {
  const lastLeg = legs[legs.length - 1];
  if (lastLeg && lastLeg.type === 'transfer') {
    lastLeg.to_stop = toTransferStop(toStop);
    lastLeg.walk_distance_m = (lastLeg.walk_distance_m || 0) + (edge.walkDistanceM || 0);
    lastLeg.est_minutes = Math.round(lastLeg.est_minutes + edge.minutes);
    if (edge.transferUncertain) {
      lastLeg.transfer_uncertain = true;
    }
    lastLeg.stops.push(toTransferStop(toStop));
    return;
  }

  legs.push({
    type: 'transfer',
    mode: 'walk',
    from_stop: toTransferStop(fromStop),
    to_stop: toTransferStop(toStop),
    walk_distance_m: edge.walkDistanceM,
    est_minutes: Math.round(edge.minutes),
    notes: edge.notes || null,
    ...(edge.transferUncertain ? { transfer_uncertain: true } : {}),
    stops: [toTransferStop(fromStop), toTransferStop(toStop)],
  });
}

function appendRideStep(legs: RouteLeg[], step: PathStep, fromStop: NetworkStop, toStop: NetworkStop, routesById: Map<number, NetworkRoute>) {
  const { edge, waitMin, serviceEval } = step;
  if (edge.kind !== 'ride') return;
  const rideMinutes = step.rideMinutes ?? edge.minutes;
  const lastLeg = legs[legs.length - 1];
  const route = routesById.get(edge.routeId)!;
  const closesCirebonLoop = route?.code === 'TC-K2' && lastLeg?.direction_id !== edge.directionId;
  if (lastLeg?.type === 'ride' && lastLeg.route_id === edge.routeId &&
      (lastLeg.direction_id === edge.directionId || closesCirebonLoop) &&
      lastLeg.trip_code === edge.tripCode && !step.boardingRide) {
    lastLeg.to_stop = toRideStop(toStop);
    lastLeg.stop_count += 1;
    lastLeg.distance_km = Number((lastLeg.distance_km + edge.distanceKm).toFixed(2));
    if (lastLeg.fare_distance_km != null && edge.fareDistanceKm != null) {
      lastLeg.fare_distance_km += edge.fareDistanceKm;
    } else {
      delete lastLeg.fare_distance_km;
    }
    lastLeg.est_ride_minutes = Number((lastLeg.est_ride_minutes + rideMinutes).toFixed(1));
    if (edge.tripCode) {
      lastLeg.hours_assumed = lastLeg.departure_time_estimated || edge.arrivalEstimated;
    }
    lastLeg.stops.push(toRideStop(toStop));
    return;
  }

  const effectiveWait =
    edge.tripCode || (typeof waitMin === 'number' && waitMin > 0)
      ? Number((waitMin ?? 0).toFixed(1))
      : Number((Number(route.avg_headway_minutes || 10) / 2).toFixed(1));

  legs.push({
    type: 'ride',
    mode: route.mode,
    region_code: route.region_code || null,
    route_id: Number(route.id),
    direction_id: edge.directionId,
    route_code: route.code,
    route_name: route.name,
    ...(edge.tripCode ? { trip_code: edge.tripCode, departure_time_estimated: edge.departureEstimated } : {}),
    color_hex: route.color_hex,
    from_stop: toRideStop(fromStop),
    to_stop: toRideStop(toStop),
    stop_count: 1,
    distance_km: Number(edge.distanceKm.toFixed(2)),
    ...(edge.fareDistanceKm != null ? { fare_distance_km: edge.fareDistanceKm } : {}),
    est_wait_minutes: effectiveWait,
    est_ride_minutes: Number(rideMinutes.toFixed(1)),
    hours_assumed: Boolean((!edge.tripCode && !serviceEval) || serviceEval?.isAssumed || edge.departureEstimated || edge.arrivalEstimated),
    service_warning: serviceEval?.lastServiceWarning || null,
    stops: [toRideStop(fromStop), toRideStop(toStop)],
  });
}

/**
 * Collapses raw Dijkstra path edges into merged ride and walk-transfer legs.
 */
export function buildRouteLegs(pathEdges: PathStep[], stopsById: Map<number, NetworkStop>, routesById: Map<number, NetworkRoute>) {
  const legs: RouteLeg[] = [];
  for (const step of pathEdges) {
    const { edge, fromStopId } = step;
    const fromStop = stopsById.get(fromStopId)!;
    const toStop = stopsById.get(edge.toStopId)!;

    if (edge.kind === 'transfer') {
      appendTransferStep(legs, edge, fromStop, toStop);
    } else {
      appendRideStep(legs, step, fromStop, toStop, routesById);
    }
  }
  return legs;
}
