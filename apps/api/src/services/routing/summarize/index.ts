import type { NetworkData, PathStep, DepartInfo, DisruptionContext, RouteSummary } from '../types.js';
import {
  calculateJakLingkoIntegration,
  JAKLINGKO_MAX_DURATION_MINUTES,
} from '../../fare.service.js';
import { DEFAULT_REGION_CODE, regionTimeZone } from '../../region.service.js';
import { formatMinuteOfDayWib, getZoneParts } from '../../../utils/wibTime.js';
import { buildRouteLegs } from './buildLegs.js';
import { priceRouteLegs } from './legFares.js';
import { collectRouteWarnings } from './warnings.js';
import { evaluateRouteDisruptions } from '../disruptionPenalties.js';

function emptyJakLingkoResult() {
  return {
    applied: false,
    fare_idr: null,
    normal_eligible_fare_idr: 0,
    savings_idr: 0,
    modes: [],
    distance_km: 0,
    duration_minutes: 0,
    max_duration_minutes: JAKLINGKO_MAX_DURATION_MINUTES,
  };
}

/**
 * Transforms raw Dijkstra path edges into the full public route summary object.
 */
export function summarizePath(pathEdges: PathStep[], network: NetworkData, departInfo: DepartInfo | null, disruptionContext: DisruptionContext | null = null): RouteSummary {
  const { stopsById, routesById, fareRules } = network;
  const regionCode = network.regionCode || DEFAULT_REGION_CODE;
  const legs = buildRouteLegs(pathEdges, stopsById, routesById);
  const {
    totalMinutes,
    totalFareIdr: normalFareIdr,
    totalDistanceKm,
    fareEstimated,
    fareUnavailable,
    tjTransitFareUncertain,
    sameStopTransfers,
  } = priceRouteLegs(legs, stopsById, fareRules, departInfo, regionCode, routesById);

  const { warnings, hasAssumedHours } = collectRouteWarnings(legs, {
    tjTransitFareUncertain,
    routesById,
    pathEdges,
    departInfo,
  });

  const hasJabodetabekLeg =
    regionCode === DEFAULT_REGION_CODE ||
    legs.some((l) => l.type === 'ride' && l.region_code === DEFAULT_REGION_CODE);

  const jaklingko =
    hasJabodetabekLeg && !fareUnavailable
      ? calculateJakLingkoIntegration(legs)
      : emptyJakLingkoResult();

  const effectiveFareIdr =
    fareUnavailable || normalFareIdr === null
      ? null
      : jaklingko.applied
        ? Math.max(0, normalFareIdr - jaklingko.savings_idr)
        : normalFareIdr;

  const roundedMinutes = Math.round(totalMinutes);
  const estArrivalWib = departInfo
    ? formatMinuteOfDayWib(departInfo.minuteOfDay + roundedMinutes)
    : null;
  const lastStop = pathEdges[pathEdges.length - 1]?.edge?.toStopId;
  const destinationZone = stopsById.get(lastStop!)?.timezone ?? regionTimeZone(stopsById.get(lastStop!)?.region_code);
  const arrivalLocal = departInfo?.date
    ? getZoneParts(new Date(departInfo.date.getTime() + roundedMinutes * 60_000), destinationZone)
    : null;

  const disruptionAvoidance = disruptionContext?.enabled
    ? evaluateRouteDisruptions(legs, disruptionContext)
    : null;

  return {
    label: 'estimasi',
    total_est_minutes: roundedMinutes,
    total_est_fare_idr: effectiveFareIdr,
    normal_est_fare_idr: normalFareIdr,
    jaklingko,
    fare_estimated: fareEstimated,
    ...(fareUnavailable ? { fare_unavailable: true } : {}),
    has_assumed_hours: hasAssumedHours,
    warnings,
    est_arrival_wib: estArrivalWib,
    est_arrival_local: arrivalLocal?.hhmm || null,
    est_arrival_at: arrivalLocal?.isoWib || null,
    arrival_zone_label: arrivalLocal?.zoneLabel || null,
    total_distance_km: Number(totalDistanceKm.toFixed(1)),
    transfer_count: legs.filter((l) => l.type === 'transfer').length + sameStopTransfers,
    ...(disruptionAvoidance ? { disruption_avoidance: disruptionAvoidance } : {}),
    legs,
  };
}
