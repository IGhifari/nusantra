import { lookup } from '@transit/shared';
import { getWibParts, getZoneParts } from '../utils/wibTime.js';
import { regionTimeZone } from './region.service.js';
import type { FareRow } from '../types/db.js';
import {
  calculateDistanceAmount,
  calculateFlatNonNegativeAmount,
  calculateFlatPaidAmount,
  ISOLATED_DAMRI_REGIONS,
  isRuleValidOnDate,
  lookupStrictRegionalRule,
  pickPreferredRule,
  REGIONAL_MODE_PREFERRED_CODES,
  resolveBusBodetabekFareCode,
  type FareComputationContext,
  type FareOptions,
  type FareResult,
  type FareSpec,
  type GapekaOptions,
  type WarnFn,
} from './fare/rules.js';
import { computeWhooshFare } from './fare/whoosh.js';
import {
  computeJabodetabekKaLokalFare,
  computeJabodetabekKrlFare,
  computeJabodetabekLrtFare,
  computeJabodetabekMrtFare,
  computeRegionalRailOverrideFare,
  isLrtJabodebekPeakWib,
  resolveGapeka2026KaLokalFare,
  resolveRegionalKaLokalFareSpec,
} from './fare/rail.js';
import {
  BACITRA_INTEGRATION_WINDOW_MINUTES,
  BALI_INTEGRATION_WINDOW_MINUTES,
  calculateJakLingkoIntegration,
  getJakLingkoEligibleMode,
  isMikrotransRoute,
  isTransjabodetabekRoute,
  isTransJakartaBrtRoute,
  JAKLINGKO_BASE_FARE_IDR,
  JAKLINGKO_MAX_DURATION_MINUTES,
  JAKLINGKO_MAX_FARE_IDR,
  JAKLINGKO_PER_KM_IDR,
  MJT_INTEGRATION_WINDOW_MINUTES,
  TJ_2027_EFFECTIVE_DATE,
  TJ_2027_INTEGRATION_WINDOW_MINUTES,
  TRANS_BANJARBAKULA_INTEGRATION_WINDOW_MINUTES,
  type JakLingkoIntegration,
  type TransitLeg,
  type TransitLegStop,
} from './fare/integration.js';

export type {
  FareComputationContext,
  FareOptions,
  FareResult,
  FareSpec,
  GapekaOptions,
  JakLingkoIntegration,
  TransitLeg,
  TransitLegStop,
  WarnFn,
};

export {
  BACITRA_INTEGRATION_WINDOW_MINUTES,
  BALI_INTEGRATION_WINDOW_MINUTES,
  calculateJakLingkoIntegration,
  getJakLingkoEligibleMode,
  isLrtJabodebekPeakWib,
  isMikrotransRoute,
  isTransjabodetabekRoute,
  isTransJakartaBrtRoute,
  JAKLINGKO_BASE_FARE_IDR,
  JAKLINGKO_MAX_DURATION_MINUTES,
  JAKLINGKO_MAX_FARE_IDR,
  JAKLINGKO_PER_KM_IDR,
  MJT_INTEGRATION_WINDOW_MINUTES,
  TJ_2027_EFFECTIVE_DATE,
  TJ_2027_INTEGRATION_WINDOW_MINUTES,
  TRANS_BANJARBAKULA_INTEGRATION_WINDOW_MINUTES,
};

export function getCurrentWibHour(now: Date = new Date()): number {
  return getWibParts(now).hour;
}

function computeGenericRegionFare(
  mode: string,
  distanceKm: number,
  fareRules: FareRow[],
  ctx: FareComputationContext
): FareResult {
  const { today, warn, regionCode, routeCode, fareCode, fromCode, toCode } = ctx;

  const railOverride = computeRegionalRailOverrideFare(mode, distanceKm, fareRules, ctx);
  if (railOverride) return railOverride;

  const normalizedRoute = String(routeCode || '').trim().toUpperCase();
  if (regionCode === 'sultra' && mode === 'kapal_feri') {
    const code = normalizedRoute === 'ASDP-TRB' ? 'SULTRA-ASDP-TOROBULU-TAMPO' : null;
    return lookupStrictRegionalRule(fareRules, 'sultra', mode, code, today, true);
  }
  if (regionCode === 'kaltim' && mode === 'kapal_feri') {
    const code = normalizedRoute === 'FERI-KPN' ? 'KALTIM-ASDP-KARIANGAU-PENAJAM' : null;
    return lookupStrictRegionalRule(fareRules, 'kaltim', mode, code, today, true);
  }
  if (regionCode === 'kaltara' && mode === 'kapal_feri') {
    const code = normalizedRoute === 'SB-TRK-TJS' ? 'KALTARA-SPEEDBOAT-TRK-TJS' : null;
    return lookupStrictRegionalRule(fareRules, 'kaltara', mode, code, today, true);
  }
  if (regionCode === 'sumbagsel' && mode === 'bus_antarkota') {
    const code = normalizedRoute === 'TLP-TKG' ? 'SUMBAGSEL-BUS-BANDARA-TKG' : null;
    return lookupStrictRegionalRule(fareRules, 'sumbagsel', mode, code, today, true);
  }
  if (regionCode === 'aceh' && mode === 'bus_antarkota') {
    const code =
      normalizedRoute === 'TKR-2A'
        ? 'ACEH-TKR-2A'
        : normalizedRoute === 'BA-M'
          ? 'ACEH-BUS-BATOH-MEDAN'
          : null;
    return lookupStrictRegionalRule(fareRules, 'aceh', mode, code, today, normalizedRoute !== 'TKR-2A');
  }
  if (
    regionCode === 'bali' &&
    mode === 'trans_sarbagita' &&
    (fareRules || []).some((f) => f.code === 'BALI-TS1' && f.is_active && isRuleValidOnDate(f, today))
  ) {
    return { fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BALI-TS1' };
  }

  const paidForMode = (fareRules || []).filter(
    (f) =>
      f &&
      f.is_active &&
      f.mode === mode &&
      (!f.region_code || f.region_code === regionCode) &&
      Number(f.base_fare_idr) > 0
  );
  if (paidForMode.length === 0) {
    if (typeof warn === 'function') {
      warn(
        `[fare.service] No active paid fare rule found for region "${regionCode}" mode "${mode}"; marking fare unavailable.`
      );
    }
    return {
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    };
  }

  let candidatePool = paidForMode;
  let preferredCodes: string[] = [];
  let forceEstimated = false;

  const explicitFareCode =
    typeof fareCode === 'string' && fareCode.trim().length > 0 ? fareCode.trim() : null;
  const regionalKaLokalSpec =
    mode === 'ka_lokal' ? resolveRegionalKaLokalFareSpec(regionCode, routeCode) : null;
  const standardPreferred = lookup(REGIONAL_MODE_PREFERRED_CODES, `${regionCode}/${mode}`);

  if (regionalKaLokalSpec) {
    if (regionalKaLokalSpec.code) {
      const matched = paidForMode.filter((f) => f.code === regionalKaLokalSpec.code);
      if (matched.length > 0) {
        candidatePool = matched;
        preferredCodes = [regionalKaLokalSpec.code];
      }
    }
    forceEstimated = Boolean(regionalKaLokalSpec.forceEstimated);
  } else if (mode === 'damri') {
    if (explicitFareCode) {
      const matched = paidForMode.filter((f) => f.code === explicitFareCode);
      if (matched.length > 0) {
        candidatePool = matched;
        preferredCodes = [explicitFareCode];
      } else {
        return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
      }
    } else if (ISOLATED_DAMRI_REGIONS.has(regionCode) || fareCode === null) {
      return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
    }
    forceEstimated = true;
  } else if (explicitFareCode) {
    const matched = paidForMode.filter((f) => f.code === explicitFareCode);
    if (matched.length > 0) {
      candidatePool = matched;
      preferredCodes = [explicitFareCode];
    }
    if (mode === 'kapal_feri') {
      forceEstimated = true;
    }
  } else if (standardPreferred) {
    preferredCodes = [...standardPreferred];
  } else if (regionCode === 'kaltim' && mode === 'bacitra') {
    // K1 = jarak dekat (Rp2.000); K2A/K2B = jarak jauh (Rp4.500) — tarif resmi, bukan estimasi.
    preferredCodes = normalizedRoute === 'K1' ? ['KTI-BACITRA-SHRT'] : ['KTI-BACITRA-LONG'];
  } else if (regionCode === 'sumbagsel' && mode === 'lrt') {
    // LRT Sumatera Selatan: tarif datar 2 tingkat, terisolasi dari LRT Jakarta/Jabodebek.
    const touchesAirport =
      String(fromCode ?? '').trim().toUpperCase() === 'BDR' ||
      String(toCode ?? '').trim().toUpperCase() === 'BDR';
    preferredCodes = [touchesAirport ? 'SMB-LRT-BANDARA' : 'SMB-LRT-REG'];
  } else if (mode === 'kapal_feri') {
    preferredCodes =
      regionCode === 'sumbagsel' ? ['ASDP-MERAK-BAKAUHENI'] : ['ASDP-KETAPANG-GILIMANUK'];
    forceEstimated = true;
  } else if (mode === 'bus_antarkota') {
    preferredCodes = ['SEHATI-GILIMANUK-UBUNG'];
    forceEstimated = true;
  }

  const validCandidates = candidatePool.filter((f) => isRuleValidOnDate(f, today));
  if (validCandidates.length === 0) {
    return {
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    };
  }

  const { rule, estimated } = pickPreferredRule(
    validCandidates,
    preferredCodes,
    today,
    warn,
    `${regionCode}/${mode}`
  );
  const fareIdr =
    rule.scheme === 'distance'
      ? calculateDistanceAmount(distanceKm, rule, { baseKm: 25, stepKm: 10 })
      : calculateFlatPaidAmount(rule);
  return {
    fareIdr,
    estimated: estimated || forceEstimated,
    unavailable: false,
    ruleCode: rule.code,
  };
}

/**
 * Computes fare in IDR along with whether an expired fallback rule was used.
 * Never silently returns Rp0 for paid transit modes (krl, transjakarta, mrt, lrt).
 * Jabodetabek-specific rules (MRT matrix, LRT Jakarta/Jabodebek, TJ morning/Mikro)
 * run only when `options.regionCode` is omitted or `'jabodetabek'`.
 */
export function computeFare(
  mode: string,
  distanceKm: number,
  fareRules: FareRow[] = [],
  options: FareOptions = {}
): FareResult {
  const now = options.now instanceof Date ? options.now : new Date();
  const warn = options.warn ?? console.warn;
  const regionCode = options.regionCode || 'jabodetabek';
  const today = getZoneParts(now, regionTimeZone(regionCode)).isoDate;
  const wibHour = getWibParts(now).hour;

  if (mode === 'ka_lokal') {
    const gapekaFare = resolveGapeka2026KaLokalFare(regionCode, fareRules, today, options);
    if (gapekaFare) return gapekaFare;
  }

  if (mode === 'whoosh') {
    return computeWhooshFare(fareRules, {
      today,
      warn,
      regionCode,
      routeCode: options.routeCode,
      fareCode: options.fareCode,
      fromCode: options.fromCode,
      toCode: options.toCode,
    });
  }

  if (regionCode !== 'jabodetabek') {
    return computeGenericRegionFare(mode, distanceKm, fareRules, {
      today,
      warn,
      regionCode,
      routeCode: options.routeCode,
      fareCode: options.fareCode,
      fromCode: options.fromCode,
      toCode: options.toCode,
    });
  }

  const activeForMode = (fareRules || []).filter(
    (f) => f && f.is_active && f.mode === mode && (!f.region_code || f.region_code === 'jabodetabek')
  );
  if (activeForMode.length === 0) {
    throw new Error(`No active fare rules found for mode "${mode}"`);
  }

  if (mode === 'krl') {
    return computeJabodetabekKrlFare(activeForMode, distanceKm, today, warn);
  }
  if (mode === 'mrt') {
    return computeJabodetabekMrtFare(activeForMode, distanceKm, today, warn, options);
  }
  if (mode === 'lrt') {
    return computeJabodetabekLrtFare(activeForMode, distanceKm, now, today, warn, options);
  }
  if (mode === 'bus_bodetabek') {
    const validPool = activeForMode.filter(
      (f) => Number.isFinite(Number(f.base_fare_idr)) && Number(f.base_fare_idr) >= 0
    );
    const preferredCode = resolveBusBodetabekFareCode(options.routeCode);
    const versionedCodeRe = preferredCode ? new RegExp(`^${preferredCode}-\\d{4}`) : null;
    const operatorPool = preferredCode
      ? validPool.filter((f) => f.code === preferredCode || Boolean(versionedCodeRe?.test(f.code)))
      : validPool;
    const activeTodayPool = operatorPool.filter((f) => isRuleValidOnDate(f, today));

    if (activeTodayPool.length === 0) {
      if (typeof warn === 'function') {
        warn(
          `[fare.service] No valid Bus Bodetabek fare rule found for routeCode "${options.routeCode || ''}" on ${today}; marking fare unavailable.`
        );
      }
      return {
        fareIdr: null,
        estimated: true,
        unavailable: true,
        ruleCode: null,
      };
    }

    const { rule, estimated } = pickPreferredRule(
      activeTodayPool,
      preferredCode ? [preferredCode] : [],
      today,
      warn,
      `Bus Bodetabek (${preferredCode || 'default'})`
    );
    return {
      fareIdr: calculateFlatNonNegativeAmount(rule),
      estimated,
      unavailable: false,
      ruleCode: rule.code,
    };
  }
  if (mode === 'ka_lokal') {
    return computeJabodetabekKaLokalFare(activeForMode, today, warn, options);
  }

  // Mikrotrans (JAK*): Rp0 through 2027-01-01 (TJ-MIKRO), Rp2.000 from 2027-01-02 (TJ-MIKRO-2027, Pergub 31/2026)
  const normalizedTjRoute = String(options.routeCode || '').trim().toUpperCase();
  const isMikroRule = (code: string) => code === 'TJ-MIKRO' || /^TJ-MIKRO-\d{4}/.test(code);
  const isTransjaboRule = (code: string) => /^TJ-TRANSJABODETABEK(?:-\d{4})?/.test(code);
  if (isMikrotransRoute(normalizedTjRoute)) {
    const validMikroPool = activeForMode.filter(
      (f) => isMikroRule(f.code) && isRuleValidOnDate(f, today)
    );
    if (validMikroPool.length > 0) {
      const { rule, estimated } = pickPreferredRule(
        validMikroPool,
        ['TJ-MIKRO'],
        today,
        warn,
        'Mikrotrans'
      );
      return {
        fareIdr: calculateFlatNonNegativeAmount(rule),
        estimated,
        unavailable: false,
        ruleCode: rule.code,
      };
    }
    return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }

  // Transjabodetabek (e.g. P11 Bogor-Blok M): from 2027-01-02 Pergub 31/2026 sets max Rp10.000 / 3 hours (estimated).
  if (isTransjabodetabekRoute(normalizedTjRoute) && today >= TJ_2027_EFFECTIVE_DATE) {
    const validTransjaboPool = activeForMode.filter(
      (f) => isTransjaboRule(f.code) && isRuleValidOnDate(f, today)
    );
    if (validTransjaboPool.length > 0) {
      const { rule } = pickPreferredRule(
        validTransjaboPool,
        ['TJ-TRANSJABODETABEK-2027'],
        today,
        warn,
        'Transjabodetabek'
      );
      return {
        fareIdr: calculateFlatPaidAmount(rule),
        estimated: true,
        unavailable: false,
        ruleCode: rule.code,
      };
    }
  }

  // TransJakarta BRT / Non-BRT (exclude Mikrotrans and Transjabodetabek-only rules from paid fallback)
  const paidTjPool = activeForMode.filter(
    (f) => !isMikroRule(f.code) && !isTransjaboRule(f.code) && Number(f.base_fare_idr) > 0
  );
  if (paidTjPool.length === 0) {
    throw new Error('No paid TransJakarta fare rules configured');
  }

  const preferMorning = wibHour >= 5 && wibHour < 7;
  const isPagiRule = (code: string) => code === 'TJ-PAGI' || /^TJ-PAGI-\d{4}/.test(code);
  const isRegRule = (code: string) => code === 'TJ-REG' || /^TJ-REG-\d{4}/.test(code);
  const timeScopedPool = preferMorning
    ? paidTjPool
    : paidTjPool.filter((f) => !isPagiRule(f.code));
  const validTjPool = timeScopedPool.filter((f) => isRuleValidOnDate(f, today));
  if (validTjPool.length === 0) {
    if (typeof warn === 'function') {
      warn(
        `[fare.service] No valid paid TransJakarta fare rule on ${today}; marking fare unavailable.`
      );
    }
    return {
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    };
  }

  const regRule = validTjPool.find((f) => isRegRule(f.code));
  const pagiRule = validTjPool.find((f) => isPagiRule(f.code));
  const preferredCodes = preferMorning
    ? [pagiRule?.code, regRule?.code].filter((c): c is string => Boolean(c))
    : [regRule?.code].filter((c): c is string => Boolean(c));
  const { rule, estimated } = pickPreferredRule(
    validTjPool,
    preferredCodes.length > 0 ? preferredCodes : preferMorning ? ['TJ-PAGI', 'TJ-REG'] : ['TJ-REG'],
    today,
    warn,
    'TransJakarta'
  );
  // Policy A3: TJ-PAGI (05:00-06:59 WIB) has no confirmed post-2027 Pergub status;
  // mark estimated=true from 2027-01-01 onward so callers disclose pending-adjustment uncertainty.
  const morningPending2027 = rule.code === 'TJ-PAGI' && today >= '2027-01-01';
  return {
    fareIdr: calculateFlatPaidAmount(rule),
    estimated: estimated || morningPending2027,
    ruleCode: rule.code,
  };
}

export function computeFareIdr(
  mode: string,
  distanceKm: number,
  fareRules: FareRow[],
  options: FareOptions
): number | null {
  return computeFare(mode, distanceKm, fareRules, options).fareIdr;
}
