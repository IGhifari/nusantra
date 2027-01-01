export interface TransitLegStop {
  latitude?: number | string;
  longitude?: number | string;
}

export interface TransitLeg {
  type?: string;
  region_code?: string | null;
  mode?: string;
  route_code?: string | null;
  distance_km?: number | string;
  est_fare_idr?: number | string | null;
  est_minutes?: number | string;
  est_wait_minutes?: number | string;
  est_ride_minutes?: number | string;
  stops?: TransitLegStop[];
  [key: string]: unknown;
}

interface ChainItem {
  leg: TransitLeg;
  elMode: string | null;
}

export interface JakLingkoIntegration {
  applied: boolean;
  fare_idr: number | null;
  normal_eligible_fare_idr: number;
  savings_idr: number;
  modes: string[];
  distance_km: number;
  duration_minutes: number;
  max_duration_minutes: number;
}

export const JAKLINGKO_BASE_FARE_IDR = 2500;
export const JAKLINGKO_PER_KM_IDR = 250;
export const JAKLINGKO_MAX_FARE_IDR = 10000;
export const JAKLINGKO_MAX_DURATION_MINUTES = 180;
export const TJ_2027_EFFECTIVE_DATE = '2027-01-02';
export const TJ_2027_INTEGRATION_WINDOW_MINUTES = 180;
export const MJT_INTEGRATION_WINDOW_MINUTES = 120;
export const BALI_INTEGRATION_WINDOW_MINUTES = 180;
export const BACITRA_INTEGRATION_WINDOW_MINUTES = 90;
export const TRANS_BANJARBAKULA_INTEGRATION_WINDOW_MINUTES = 90;

// TransJakarta BRT corridors & cross-corridor/express BRT (1..14 with optional letter suffix or L prefix, e.g. 1, 6B, 13E, L13E).
// Excludes non-BRT / TransJabodetabek / feeder / Mikrotrans codes such as P11, B*, D*, S*, T*, JAK*.
const TJ_BRT_ROUTE_CODE_RE = /^L?(?:[1-9]|1[0-4])[A-Z]*$/i;
const TJ_MIKROTRANS_ROUTE_CODE_RE = /^JAK\d|^MIKRO/i;
const TJ_TRANSJABODETABEK_ROUTE_CODE_RE = /^P\d+/i;

export function isTransJakartaBrtRoute(routeCode?: unknown): boolean {
  if (!routeCode) return false;
  return TJ_BRT_ROUTE_CODE_RE.test(String(routeCode).trim());
}

export function isMikrotransRoute(routeCode?: unknown): boolean {
  if (!routeCode) return false;
  return TJ_MIKROTRANS_ROUTE_CODE_RE.test(String(routeCode).trim());
}

export function isTransjabodetabekRoute(routeCode?: unknown): boolean {
  if (!routeCode) return false;
  return TJ_TRANSJABODETABEK_ROUTE_CODE_RE.test(String(routeCode).trim());
}

/**
 * Returns the JakLingko-eligible mode bucket for a ride leg, or null if non-eligible:
 * - MRT Jakarta ('mrt')
 * - LRT Jakarta ('lrt_jakarta', route code 'LJ' only — excludes LRT Jabodebek 'CB'/'BK')
 * - TransJakarta BRT ('transjakarta_brt' — excludes non-BRT / TransJabodetabek such as 'P11')
 * - Bus Bodetabek ('bus_bodetabek') is NEVER eligible for JakLingko integration.
 */
export function getJakLingkoEligibleMode(leg?: TransitLeg | null): string | null {
  if (!leg || leg.type !== 'ride') return null;
  if (leg.region_code && leg.region_code !== 'jabodetabek') return null;
  const mode = String(leg.mode || '').toLowerCase();
  const routeCode = String(leg.route_code || '').trim().toUpperCase();

  if (mode === 'mrt') return 'mrt';
  if (mode === 'lrt' && routeCode === 'LJ') return 'lrt_jakarta';
  if (mode === 'transjakarta' && isTransJakartaBrtRoute(routeCode)) return 'transjakarta_brt';
  return null;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getLegDistanceKm(leg?: TransitLeg | null): number {
  const explicit = Number(leg?.distance_km);
  if (Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }
  const stops = Array.isArray(leg?.stops) ? leg.stops : [];
  if (stops.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    const lat1 = Number(a?.latitude);
    const lon1 = Number(a?.longitude);
    const lat2 = Number(b?.latitude);
    const lon2 = Number(b?.longitude);
    if (
      Number.isFinite(lat1) &&
      Number.isFinite(lon1) &&
      Number.isFinite(lat2) &&
      Number.isFinite(lon2)
    ) {
      sum += haversineKm(lat1, lon1, lat2, lon2);
    }
  }
  return Number(sum.toFixed(2));
}

function getLegDurationMinutes(leg?: TransitLeg | null): number {
  if (!leg) return 0;
  if (leg.type === 'transfer') {
    const walkMin = Number(leg.est_minutes);
    return Number.isFinite(walkMin) && walkMin > 0 ? walkMin : 0;
  }
  const wait = Number(leg.est_wait_minutes);
  const ride = Number(leg.est_ride_minutes);
  return (Number.isFinite(wait) && wait > 0 ? wait : 0) + (Number.isFinite(ride) && ride > 0 ? ride : 0);
}

/**
 * Evaluates JakLingko integrated fare eligibility across route legs.
 * Rules:
 * - Eligible modes: MRT Jakarta, LRT Jakarta (LJ), TransJakarta BRT (excludes LRT Jabodebek CB/BK & non-BRT P11).
 * - Requires >= 2 distinct eligible modes within a contiguous eligible chain (including transfers between them).
 * - Total duration of the eligible chain (rides + transfers between them) must be <= 180 minutes.
 * - Formula: Math.min(10000, 2500 + Math.round(eligibleDistanceKm * 250)).
 * - Applied strictly when jaklingkoFare < normalEligibleFare.
 */
export function calculateJakLingkoIntegration(legs: TransitLeg[] = []): JakLingkoIntegration {
  const safeLegs = Array.isArray(legs) ? legs : [];

  // Extract contiguous chains of eligible rides (+ walk transfers strictly between eligible rides)
  const chains: ChainItem[][] = [];
  let activeChain: ChainItem[] | null = null;
  let pendingTransfers: ChainItem[] = [];

  for (const leg of safeLegs) {
    if (!leg) continue;
    if (leg.type === 'ride') {
      const elMode = getJakLingkoEligibleMode(leg);
      if (elMode) {
        if (!activeChain) {
          activeChain = [];
        } else if (pendingTransfers.length > 0) {
          activeChain.push(...pendingTransfers);
        }
        pendingTransfers = [];
        activeChain.push({ leg, elMode });
      } else {
        if (activeChain) {
          chains.push(activeChain);
          activeChain = null;
        }
        pendingTransfers = [];
      }
    } else if (leg.type === 'transfer') {
      if (activeChain) {
        pendingTransfers.push({ leg, elMode: null });
      }
    }
  }
  if (activeChain) {
    chains.push(activeChain);
  }

  let applied = false;
  let totalJaklingkoFare = 0;
  let totalNormalEligibleFare = 0;
  let totalSavings = 0;
  let totalEligibleDistanceKm = 0;
  let totalEligibleDurationMin = 0;
  const appliedModes = new Set<string>();

  for (const chain of chains) {
    const modesInChain = new Set<string>();
    let chainDistanceKm = 0;
    let chainDurationMin = 0;
    let chainNormalFare = 0;
    let chainHasUnavailableFare = false;
    let seenFirstEligibleRide = false;

    for (const item of chain) {
      if (item.elMode) {
        modesInChain.add(item.elMode);
        chainDistanceKm += getLegDistanceKm(item.leg);
        if (item.leg.est_fare_idr === null || item.leg.est_fare_idr === undefined) {
          chainHasUnavailableFare = true;
        } else {
          const legFare = Number(item.leg.est_fare_idr);
          if (Number.isFinite(legFare) && legFare > 0) {
            chainNormalFare += legFare;
          } else if (!Number.isFinite(legFare)) {
            chainHasUnavailableFare = true;
          }
        }
        // Per PT JakLingko Indonesia FAQ, the 180-minute window starts at the FIRST tap-out
        // (end of the first eligible ride leg) and ends at the LAST tap-out.
        if (!seenFirstEligibleRide) {
          seenFirstEligibleRide = true;
        } else {
          chainDurationMin += getLegDurationMinutes(item.leg);
        }
      } else if (seenFirstEligibleRide) {
        chainDurationMin += getLegDurationMinutes(item.leg);
      }
    }

    if (modesInChain.size < 2 || chainHasUnavailableFare) continue;
    if (chainDurationMin > JAKLINGKO_MAX_DURATION_MINUTES) continue;

    const roundedDistKm = Number(chainDistanceKm.toFixed(2));
    const candidateFare = Math.min(
      JAKLINGKO_MAX_FARE_IDR,
      JAKLINGKO_BASE_FARE_IDR + Math.round(roundedDistKm * JAKLINGKO_PER_KM_IDR)
    );

    if (candidateFare < chainNormalFare) {
      applied = true;
      totalJaklingkoFare += candidateFare;
      totalNormalEligibleFare += chainNormalFare;
      totalSavings += chainNormalFare - candidateFare;
      totalEligibleDistanceKm += roundedDistKm;
      totalEligibleDurationMin += chainDurationMin;
      for (const m of modesInChain) appliedModes.add(m);
    }
  }

  return {
    applied,
    fare_idr: applied ? totalJaklingkoFare : null,
    normal_eligible_fare_idr: applied ? totalNormalEligibleFare : 0,
    savings_idr: applied ? totalSavings : 0,
    modes: applied ? [...appliedModes] : [],
    distance_km: applied ? Number(totalEligibleDistanceKm.toFixed(2)) : 0,
    duration_minutes: applied ? Math.round(totalEligibleDurationMin) : 0,
    max_duration_minutes: JAKLINGKO_MAX_DURATION_MINUTES,
  };
}
