import { calculateJakLingkoIntegration } from '../../fare.service.js';
import { formatMinuteOfDayWib } from '../../../utils/wibTime.js';
import { buildRouteLegs } from './buildLegs.js';
import { priceRouteLegs } from './legFares.js';
import { collectRouteWarnings } from './warnings.js';

/**
 * Transforms raw Dijkstra path edges into the full public route summary object.
 */
export function summarizePath(pathEdges, network, departInfo) {
  const { stopsById, routesById, fareRules } = network;
  const legs = buildRouteLegs(pathEdges, stopsById, routesById);
  const {
    totalMinutes,
    totalFareIdr: normalFareIdr,
    totalDistanceKm,
    fareEstimated,
    sameStopTransfers,
  } = priceRouteLegs(legs, stopsById, fareRules, departInfo);

  const { warnings, hasAssumedHours } = collectRouteWarnings(legs);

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
