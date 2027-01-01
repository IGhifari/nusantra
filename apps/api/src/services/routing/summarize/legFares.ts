import type { FareRow } from '../../../types/db.js';
import type { FareOptions } from '../../fare.service.js';
import type { NetworkRoute, NetworkStop, RideLeg, RouteLeg, DepartInfo } from '../types.js';
interface RailGroup { distanceKm: number; paidSoFar: number | null }
interface IntegrationGroup { active: boolean; elapsedMin: number }
interface TjIntramodalGroup { active: boolean; elapsedMin: number; paidCapIdr: number }
interface FareState { stopsById: Map<number, NetworkStop>; routesById?: Map<number, NetworkRoute>; prevOperator: string | null; prevTjRouteCode: string | null; prevTjWalkTransfer: boolean; prevTjFareUnavailable: boolean; seenTj2027: boolean; tjIntramodal: TjIntramodalGroup; krl: RailGroup; lrtJb: RailGroup; mjt: IntegrationGroup; bali: IntegrationGroup; bacitra: IntegrationGroup; banjarbakula: IntegrationGroup; manado: IntegrationGroup; fareEstimated: boolean; fareUnavailable: boolean; tjTransitFareUncertain: boolean }
import {
  computeFare,
  isTransJakartaBrtRoute,
  MJT_INTEGRATION_WINDOW_MINUTES,
  BALI_INTEGRATION_WINDOW_MINUTES,
  BACITRA_INTEGRATION_WINDOW_MINUTES,
  TJ_2027_EFFECTIVE_DATE,
  TJ_2027_INTEGRATION_WINDOW_MINUTES,
  TRANS_BANJARBAKULA_INTEGRATION_WINDOW_MINUTES,
} from '../../fare.service.js';
import { getWibParts } from '../../../utils/wibTime.js';
import { DEFAULT_REGION_CODE } from '../../region.service.js';

const AIRPORT_CITY_CODES = new Set(['B09', 'C11', 'C09']);
const AIRPORT_OUTER_CODES = new Set(['T06', 'T09']);

/**
 * Computes separate non-subsidized KA Bandara Soekarno-Hatta (Basoetta, route code 'A') partial fare.
 * Airport rail uses separate ticket gates and is never merged into KRL-REG distance integration.
 */
export function computeBasoettaFareIdr(leg: RideLeg) {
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

function hasEstimatedStopDistance(leg: RideLeg, stopsById: Map<number, NetworkStop>) {
  return (leg.stops || []).some((st) => {
    const fullStop = stopsById.get(Number(st.id));
    return fullStop?.metadata?.distance_source === 'postgis_estimated';
  });
}

function priceIntegratedRailLeg(leg: RideLeg, mode: string, operatorKey: string, group: RailGroup, fareRules: FareRow[], computeOpts: FareOptions, state: FareState) {
  if (hasEstimatedStopDistance(leg, state.stopsById)) {
    state.fareEstimated = true;
  }

  if (state.prevOperator === operatorKey) {
    group.distanceKm = Number((group.distanceKm + leg.distance_km).toFixed(2));
    const fareResult = computeFare(mode, group.distanceKm, fareRules, computeOpts);
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      group.paidSoFar = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = Math.max(0, Number(fareResult.fareIdr) - Number(group.paidSoFar ?? 0));
      group.paidSoFar = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
  } else {
    group.distanceKm = leg.distance_km;
    const fareResult = computeFare(mode, group.distanceKm, fareRules, computeOpts);
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      group.paidSoFar = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      group.paidSoFar = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
  }
  state.prevOperator = operatorKey;
}

function priceJabodetabekRideLeg(leg: RideLeg, fareRules: FareRow[], fareOptsBase: FareOptions, state: FareState) {
  const resetRailGroups = () => {
    state.krl.distanceKm = 0;
    state.krl.paidSoFar = 0;
    state.lrtJb.distanceKm = 0;
    state.lrtJb.paidSoFar = 0;
  };
  const resetTjIntramodal = () => {
    state.tjIntramodal.active = false;
    state.tjIntramodal.elapsedMin = 0;
    state.tjIntramodal.paidCapIdr = 0;
  };
  if (leg.mode !== 'transjakarta') {
    resetTjIntramodal();
  }

  if (leg.mode === 'krl' && leg.route_code === 'A') {
    resetRailGroups();
    leg.est_fare_idr = computeBasoettaFareIdr(leg);
    state.fareEstimated = true;
    state.prevOperator = 'basoetta';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }

  if (leg.mode === 'krl') {
    state.lrtJb.distanceKm = 0;
    state.lrtJb.paidSoFar = 0;
    priceIntegratedRailLeg(leg, 'krl', 'krl', state.krl, fareRules, fareOptsBase, state);
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }

  if (leg.mode === 'lrt' && leg.route_code === 'LJ') {
    resetRailGroups();
    const fareResult = computeFare('lrt', leg.distance_km, fareRules, {
      ...fareOptsBase,
      routeCode: 'LJ',
      service: 'lrt_jakarta',
    });
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
    state.prevOperator = 'lrt_jakarta';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    state.prevTjFareUnavailable = false;
    return;
  }

  if (leg.mode === 'lrt') {
    state.krl.distanceKm = 0;
    state.krl.paidSoFar = 0;
    priceIntegratedRailLeg(
      leg,
      'lrt',
      'lrt_jabodebek',
      state.lrtJb,
      fareRules,
      { ...fareOptsBase, routeCode: leg.route_code, service: 'lrt_jabodebek' },
      state
    );
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }

  if (leg.mode === 'mrt') {
    resetRailGroups();
    const fareResult = computeFare('mrt', leg.distance_km, fareRules, {
      ...fareOptsBase,
      fromCode: leg.from_stop?.code,
      toCode: leg.to_stop?.code,
    });
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
    state.prevOperator = 'mrt';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    state.prevTjFareUnavailable = false;
    return;
  }

  if (leg.mode === 'bus_bodetabek') {
    resetRailGroups();
    const fareResult = computeFare('bus_bodetabek', leg.distance_km, fareRules, {
      ...fareOptsBase,
      routeCode: leg.route_code,
    });
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
    state.prevOperator = 'bus_bodetabek';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }

  if (leg.mode === 'whoosh') {
    resetRailGroups();
    const fareResult = computeFare('whoosh', leg.distance_km, fareRules, {
      ...fareOptsBase,
      routeCode: leg.route_code,
      fromCode: leg.from_stop?.code,
      toCode: leg.to_stop?.code,
    });
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
    state.prevOperator = 'whoosh';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }

  if (leg.mode === 'ka_lokal') {
    resetRailGroups();
    const fareResult = computeFare('ka_lokal', leg.distance_km, fareRules, {
      ...fareOptsBase,
      routeCode: leg.route_code,
      fromCode: leg.from_stop?.code,
      toCode: leg.to_stop?.code,
      fareDistanceKm: leg.fare_distance_km,
    });
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
    }
    state.prevOperator = 'ka_lokal';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }

  if (leg.mode === 'transjakarta') {
    resetRailGroups();
    const legNow = fareOptsBase.now instanceof Date ? fareOptsBase.now : new Date();
    const legWibDate = getWibParts(legNow).isoDate;
    const legDuration = (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
    const tjOpts: FareOptions = { ...fareOptsBase, routeCode: leg.route_code };

    // Pergub DKI Jakarta No. 31/2026 (effective 2027-01-02): 3-hour (180 min) intramodal integration
    // across BRT, Non-BRT, Mikrotrans, and Transjabodetabek (capped at highest tier within 180 min).
    // Standalone single-leg TJ-REG-2027 / TJ-MIKRO-2027 fares remain exact; any 2nd+ TJ leg relies
    // on unverified operational edge-case assumptions (180-min boundary, walk/wait timing, re-entry,
    // reset after unrelated modes, midnight crossing) and is therefore marked estimated.
    if (legWibDate >= TJ_2027_EFFECTIVE_DATE) {
      if (state.seenTj2027) {
        state.fareEstimated = true;
      }
      state.seenTj2027 = true;
      const fareResult = computeFare('transjakarta', leg.distance_km, fareRules, tjOpts);
      if (fareResult.unavailable || fareResult.fareIdr === null) {
        leg.est_fare_idr = null;
        state.fareUnavailable = true;
        state.fareEstimated = true;
        state.prevTjFareUnavailable = true;
        resetTjIntramodal();
      } else if (
        state.tjIntramodal.active &&
        !state.prevTjFareUnavailable &&
        state.tjIntramodal.elapsedMin <= TJ_2027_INTEGRATION_WINDOW_MINUTES
      ) {
        const targetCap = Math.max(state.tjIntramodal.paidCapIdr, fareResult.fareIdr);
        leg.est_fare_idr = Math.max(0, targetCap - state.tjIntramodal.paidCapIdr);
        state.tjIntramodal.paidCapIdr = targetCap;
        state.tjIntramodal.elapsedMin += legDuration;
        if (fareResult.estimated) state.fareEstimated = true;
      } else {
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) state.fareEstimated = true;
        state.prevTjFareUnavailable = false;
        state.tjIntramodal.active = true;
        state.tjIntramodal.elapsedMin = legDuration;
        state.tjIntramodal.paidCapIdr = fareResult.fareIdr;
      }
      state.prevOperator = 'transjakarta';
      state.prevTjRouteCode = leg.route_code || null;
      state.prevTjWalkTransfer = false;
      return;
    }

    // Historical (<= 2027-01-01): preserve existing TransJakarta transfer semantics verbatim.
    if (state.prevOperator === 'transjakarta') {
      if (state.prevTjFareUnavailable) {
        leg.est_fare_idr = null;
        state.fareUnavailable = true;
        state.fareEstimated = true;
      } else {
        leg.est_fare_idr = 0;
      }
      const involvesNonBrt =
        !isTransJakartaBrtRoute(state.prevTjRouteCode) || !isTransJakartaBrtRoute(leg.route_code);
      if (involvesNonBrt || state.prevTjWalkTransfer) {
        state.fareEstimated = true;
        state.tjTransitFareUncertain = true;
      }
      state.prevOperator = 'transjakarta';
      state.prevTjRouteCode = leg.route_code || null;
      state.prevTjWalkTransfer = false;
      return;
    }

    const fareResult = computeFare('transjakarta', leg.distance_km, fareRules, tjOpts);
    if (fareResult.unavailable || fareResult.fareIdr === null) {
      leg.est_fare_idr = null;
      state.fareUnavailable = true;
      state.fareEstimated = true;
      state.prevTjFareUnavailable = true;
    } else {
      leg.est_fare_idr = fareResult.fareIdr;
      if (fareResult.estimated) state.fareEstimated = true;
      state.prevTjFareUnavailable = false;
    }
    state.prevOperator = 'transjakarta';
    state.prevTjRouteCode = leg.route_code || null;
    state.prevTjWalkTransfer = false;
    return;
  }

  resetRailGroups();
  const fareResult = computeFare(leg.mode, leg.distance_km, fareRules, fareOptsBase);
  if (fareResult.unavailable || fareResult.fareIdr === null) {
    leg.est_fare_idr = null;
    state.fareUnavailable = true;
    state.fareEstimated = true;
    state.prevTjFareUnavailable = false;
  } else {
    leg.est_fare_idr = fareResult.fareIdr;
    if (fareResult.estimated) state.fareEstimated = true;
    state.prevTjFareUnavailable = false;
  }
  state.prevOperator = leg.mode;
  state.prevTjRouteCode = null;
  state.prevTjWalkTransfer = false;
}

function priceGenericRegionRideLeg(leg: RideLeg, fareRules: FareRow[], fareOptsBase: FareOptions, regionCode: string, state: FareState) {
  if (regionCode !== 'sulut' || leg.mode !== 'trans_manado') {
    state.manado.active = false;
    state.manado.elapsedMin = 0;
  }
  if (!leg.trip_code && hasEstimatedStopDistance(leg, state.stopsById)) {
    state.fareEstimated = true;
  }

  if (regionCode === 'bali' && ['trans_metro_dewata', 'trans_sarbagita'].includes(leg.mode)) {
    const duration = (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
    if (state.bali.active && state.bali.elapsedMin <= BALI_INTEGRATION_WINDOW_MINUTES) {
      leg.est_fare_idr = 0;
      state.bali.elapsedMin += duration;
    } else {
      const result = computeFare(leg.mode, leg.distance_km, fareRules, {
        ...fareOptsBase, regionCode, routeCode: leg.route_code,
      });
      leg.est_fare_idr = result.fareIdr;
      if (result.unavailable || result.fareIdr === null) {
        state.fareUnavailable = true;
        state.fareEstimated = true;
      } else if (result.estimated) {
        state.fareEstimated = true;
      }
      state.bali.active = result.fareIdr !== null;
      state.bali.elapsedMin = duration;
    }
    state.prevOperator = leg.mode;
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    return;
  }
  state.bali.active = false;
  state.bali.elapsedMin = 0;

  if (regionCode === 'kaltim' && leg.mode === 'bacitra') {
    const duration = (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
    if (state.bacitra.active && state.bacitra.elapsedMin <= BACITRA_INTEGRATION_WINDOW_MINUTES) {
      leg.est_fare_idr = 0;
      state.bacitra.elapsedMin += duration;
    } else {
      const result = computeFare(leg.mode, leg.distance_km, fareRules, {
        ...fareOptsBase, regionCode, routeCode: leg.route_code,
      });
      leg.est_fare_idr = result.fareIdr;
      if (result.unavailable || result.fareIdr === null) {
        state.fareUnavailable = true;
        state.fareEstimated = true;
      } else if (result.estimated) {
        state.fareEstimated = true;
      }
      state.bacitra.active = result.fareIdr !== null && result.fareIdr > 0;
      state.bacitra.elapsedMin = duration;
    }
    state.prevOperator = leg.mode;
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    state.mjt.active = false;
    state.mjt.elapsedMin = 0;
    state.banjarbakula.active = false;
    state.banjarbakula.elapsedMin = 0;
    return;
  }
  state.bacitra.active = false;
  state.bacitra.elapsedMin = 0;

  if (regionCode === 'sulut' && leg.mode === 'trans_manado') {
    // Boarding-to-boarding estimate, not a verified payment-policy guarantee.
    // Initial queueing precedes the first eligible boarding; later waits count.
    const wait = Number(leg.est_wait_minutes) || 0;
    const travel = Number(leg.est_ride_minutes) || 0;
    if (state.manado.active && state.manado.elapsedMin + wait <= 90) {
      leg.est_fare_idr = 0;
      state.manado.elapsedMin += wait + travel;
    } else {
      const result = computeFare(leg.mode, leg.distance_km, fareRules, {
        ...fareOptsBase, regionCode, routeCode: leg.route_code,
      });
      leg.est_fare_idr = result.fareIdr;
      if (result.unavailable || result.fareIdr === null) state.fareUnavailable = true;
      state.manado.active = result.fareIdr !== null && result.fareIdr > 0;
      state.manado.elapsedMin = travel;
    }
    state.fareEstimated = true;
    state.prevOperator = leg.mode;
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    state.mjt.active = false;
    state.mjt.elapsedMin = 0;
    state.banjarbakula.active = false;
    state.banjarbakula.elapsedMin = 0;
    return;
  }
  state.manado.active = false;
  state.manado.elapsedMin = 0;

  if (regionCode === 'kalsel' && leg.mode === 'trans_banjarbakula') {
    const duration = (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
    if (state.banjarbakula.active && state.banjarbakula.elapsedMin <= TRANS_BANJARBAKULA_INTEGRATION_WINDOW_MINUTES) {
      leg.est_fare_idr = 0;
      state.banjarbakula.elapsedMin += duration;
    } else {
      const result = computeFare(leg.mode, leg.distance_km, fareRules, {
        ...fareOptsBase, regionCode, routeCode: leg.route_code,
      });
      leg.est_fare_idr = result.fareIdr;
      if (result.unavailable || result.fareIdr === null) {
        state.fareUnavailable = true;
        state.fareEstimated = true;
      } else if (result.estimated) {
        state.fareEstimated = true;
      }
      state.banjarbakula.active = result.fareIdr !== null && result.fareIdr > 0;
      state.banjarbakula.elapsedMin = duration;
    }
    state.prevOperator = leg.mode;
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    state.mjt.active = false;
    state.mjt.elapsedMin = 0;
    return;
  }
  state.banjarbakula.active = false;
  state.banjarbakula.elapsedMin = 0;

  // Official Dishub Jabar / Metro Jabar Trans 120-minute free transfer integration
  // across MJT corridors (K1-K6) and Feeders (FD1/FD2) in bandung_raya.
  if (regionCode === 'bandung_raya' && leg.mode === 'mjt') {
    const legDuration =
      (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
    if (state.mjt.active && state.mjt.elapsedMin <= MJT_INTEGRATION_WINDOW_MINUTES) {
      leg.est_fare_idr = 0;
      state.mjt.elapsedMin += legDuration;
    } else {
      const fareResult = computeFare('mjt', leg.distance_km, fareRules, {
        ...fareOptsBase,
        regionCode,
        routeCode: leg.route_code,
        fromCode: leg.from_stop?.code,
        toCode: leg.to_stop?.code,
      });
      if (fareResult.unavailable || fareResult.fareIdr === null) {
        leg.est_fare_idr = null;
        state.fareUnavailable = true;
        state.fareEstimated = true;
        state.mjt.active = false;
        state.mjt.elapsedMin = 0;
      } else {
        leg.est_fare_idr = fareResult.fareIdr;
        if (fareResult.estimated) state.fareEstimated = true;
        state.mjt.active = true;
        state.mjt.elapsedMin = legDuration;
      }
    }
    state.prevOperator = 'mjt';
    state.prevTjRouteCode = null;
    state.prevTjWalkTransfer = false;
    state.krl.distanceKm = 0;
    state.krl.paidSoFar = 0;
    state.lrtJb.distanceKm = 0;
    state.lrtJb.paidSoFar = 0;
    return;
  }

  // Non-MJT modes (including TMB, Trans Cirebon, DAMRI, KA Lokal) do NOT join MJT 120-min free integration.
  state.mjt.active = false;
  state.mjt.elapsedMin = 0;

  const fareResult = computeFare(leg.mode, leg.distance_km, fareRules, {
    ...fareOptsBase,
    regionCode,
    routeCode: leg.route_code,
    fareCode: state.routesById ? (state.routesById.get(leg.route_id)?.fare_code ?? null) : undefined,
    fromCode: leg.from_stop?.code,
    toCode: leg.to_stop?.code,
    fareDistanceKm: leg.fare_distance_km,
  });
  if (fareResult.unavailable || fareResult.fareIdr === null) {
    leg.est_fare_idr = null;
    state.fareUnavailable = true;
    state.fareEstimated = true;
  } else {
    leg.est_fare_idr = fareResult.fareIdr;
    if (fareResult.estimated) state.fareEstimated = true;
    if (regionCode === 'sulteng' && leg.mode === 'trans_palu' && state.prevOperator === 'trans_palu') {
      state.fareEstimated = true;
    }
  }
  state.prevOperator = leg.mode;
  state.prevTjRouteCode = null;
  state.prevTjWalkTransfer = false;
  state.krl.distanceKm = 0;
  state.krl.paidSoFar = 0;
  state.lrtJb.distanceKm = 0;
  state.lrtJb.paidSoFar = 0;
}

/**
 * Computes per-leg fares (mutating only the freshly constructed `legs` array) and
 * returns cumulative route totals for fare, duration, distance, transfers, and flags.
 * Jabodetabek-specific rules (Basoetta, LRT/MRT DKI, internal BRT transfer) apply only
 * when `regionCode === 'jabodetabek'`.
 */
export function priceRouteLegs(
  legs: RouteLeg[],
  stopsById: Map<number, NetworkStop>,
  fareRules: FareRow[],
  departInfo: DepartInfo | null,
  regionCode = DEFAULT_REGION_CODE,
  routesById?: Map<number, NetworkRoute>
) {
  const isJabodetabek = regionCode === DEFAULT_REGION_CODE;
  const fareOptsBase = departInfo?.date ? { now: departInfo.date } : {};
  const state: FareState = {
    stopsById,
    routesById,
    prevOperator: null,
    prevTjRouteCode: null,
    prevTjWalkTransfer: false,
    prevTjFareUnavailable: false,
    seenTj2027: false,
    tjIntramodal: { active: false, elapsedMin: 0, paidCapIdr: 0 },
    krl: { distanceKm: 0, paidSoFar: 0 },
    lrtJb: { distanceKm: 0, paidSoFar: 0 },
    mjt: { active: false, elapsedMin: 0 },
    bali: { active: false, elapsedMin: 0 },
    bacitra: { active: false, elapsedMin: 0 },
    banjarbakula: { active: false, elapsedMin: 0 },
    manado: { active: false, elapsedMin: 0 },
    fareEstimated: false,
    fareUnavailable: false,
    tjTransitFareUncertain: false,
  };

  let totalMinutes = 0;
  let totalFareIdr = 0;
  let totalDistanceKm = 0;
  let sameStopTransfers = 0;

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (leg.type === 'ride') {
      if (i > 0 && legs[i - 1].type === 'ride') {
        sameStopTransfers += 1;
      }
      const legRegion =
        leg.region_code || (isJabodetabek ? DEFAULT_REGION_CODE : regionCode);
      const legFareRules = (fareRules || []).filter(
        (f) => !f?.region_code || f.region_code === legRegion
      );
      const legFareOpts = departInfo?.date
        ? { now: new Date(departInfo.date.getTime() + Math.round(totalMinutes * 60_000)) }
        : fareOptsBase;
      if (legRegion === DEFAULT_REGION_CODE) {
        state.mjt.active = false;
        state.mjt.elapsedMin = 0;
        state.bali.active = false;
        state.bali.elapsedMin = 0;
        state.bacitra.active = false;
        state.bacitra.elapsedMin = 0;
        state.banjarbakula.active = false;
        state.banjarbakula.elapsedMin = 0;
        state.manado.active = false;
        state.manado.elapsedMin = 0;
        priceJabodetabekRideLeg(leg, legFareRules, legFareOpts, state);
      } else {
        priceGenericRegionRideLeg(leg, legFareRules, legFareOpts, legRegion, state);
      }
      if (typeof leg.est_fare_idr === 'number') {
        totalFareIdr += leg.est_fare_idr;
      }
      totalMinutes += leg.est_wait_minutes + leg.est_ride_minutes;
      totalDistanceKm += leg.distance_km;
    } else {
      totalMinutes += leg.est_minutes;
      if (state.mjt.active) {
        state.mjt.elapsedMin += Number(leg.est_minutes) || 0;
      }
      if (state.bali.active) {
        state.bali.elapsedMin += Number(leg.est_minutes) || 0;
      }
      if (state.bacitra.active) {
        state.bacitra.elapsedMin += Number(leg.est_minutes) || 0;
      }
      if (state.banjarbakula.active) {
        state.banjarbakula.elapsedMin += Number(leg.est_minutes) || 0;
      }
      if (state.manado.active) state.manado.elapsedMin += Number(leg.est_minutes) || 0;
      if (state.tjIntramodal.active) {
        state.tjIntramodal.elapsedMin += Number(leg.est_minutes) || 0;
      }
      const isInternalBrtTransfer =
        state.prevOperator === 'transjakarta' &&
        typeof leg.walk_distance_m === 'number' &&
        leg.walk_distance_m <= 150 &&
        String(leg.notes || '').includes('TransJakarta');
      if (isInternalBrtTransfer) {
        state.prevTjWalkTransfer = true;
      } else {
        state.prevOperator = null;
        state.prevTjRouteCode = null;
        state.prevTjWalkTransfer = false;
        state.prevTjFareUnavailable = false;
        state.krl.distanceKm = 0;
        state.krl.paidSoFar = 0;
        state.lrtJb.distanceKm = 0;
        state.lrtJb.paidSoFar = 0;
      }
    }
  }

  return {
    totalMinutes,
    totalFareIdr: state.fareUnavailable ? null : totalFareIdr,
    totalDistanceKm,
    fareEstimated: state.fareEstimated,
    fareUnavailable: state.fareUnavailable,
    tjTransitFareUncertain: state.tjTransitFareUncertain,
    sameStopTransfers,
  };
}
