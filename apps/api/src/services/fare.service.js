export function getCurrentWibHour(now = new Date()) {
  const utcHours = now.getUTCHours();
  return (utcHours + 7) % 24;
}

export function isLrtJabodebekPeakWib(now = new Date()) {
  const wibDate = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const wibDay = wibDate.getUTCDay(); // 0=Sun, 1..5=Mon..Fri, 6=Sat
  if (wibDay === 0 || wibDay === 6) return false;
  const wibHour = wibDate.getUTCHours();
  return (wibHour >= 6 && wibHour < 9) || (wibHour >= 16 && wibHour < 20);
}

// Official Pergub DKI Jakarta No. 34/2019 station-to-station matrix for MRT Jakarta Fase 1 (in thousands IDR)
// Order: M01 Lebak Bulus .. M13 Bundaran HI
const MRT_STATION_INDEX = new Map([
  ['M01', 0],
  ['M02', 1],
  ['M03', 2],
  ['M04', 3],
  ['M05', 4],
  ['M06', 5],
  ['M07', 6],
  ['M08', 7],
  ['M09', 8],
  ['M10', 9],
  ['M11', 10],
  ['M12', 11],
  ['M13', 12],
]);

const MRT_NORTH_SOUTH_FARE_THOUSANDS = [
  [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 14], // M01 Lebak Bulus Grab
  [4, 3, 4, 5, 6, 7, 7, 9, 9, 10, 11, 12, 13], // M02 Fatmawati Indomaret
  [5, 4, 3, 3, 4, 5, 6, 7, 8, 9, 9, 10, 11], // M03 Cipete Raya
  [6, 5, 3, 3, 3, 4, 5, 6, 7, 8, 8, 9, 10], // M04 Haji Nawi
  [7, 6, 4, 3, 3, 3, 4, 5, 6, 7, 7, 8, 9], // M05 Blok A
  [8, 7, 5, 4, 3, 3, 3, 4, 5, 6, 6, 7, 8], // M06 Blok M BCA
  [9, 7, 6, 5, 4, 3, 3, 3, 4, 5, 5, 7, 7], // M07 ASEAN
  [10, 9, 7, 6, 5, 4, 3, 3, 3, 4, 4, 5, 6], // M08 Senayan Mastercard
  [11, 9, 8, 7, 6, 5, 4, 3, 3, 3, 3, 4, 5], // M09 Istora Mandiri
  [12, 10, 9, 8, 7, 6, 5, 4, 3, 3, 3, 3, 4], // M10 Bendungan Hilir
  [13, 11, 9, 8, 7, 6, 5, 4, 3, 3, 3, 3, 4], // M11 Setiabudi Astra
  [14, 12, 10, 9, 8, 7, 7, 5, 4, 3, 3, 3, 3], // M12 Dukuh Atas BNI
  [14, 13, 11, 10, 9, 8, 7, 6, 5, 4, 4, 3, 3], // M13 Bundaran HI Bank DKI
];

function lookupMrtMatrixFareIdr(fromCode, toCode) {
  if (!fromCode || !toCode) return null;
  const i = MRT_STATION_INDEX.get(String(fromCode).toUpperCase());
  const j = MRT_STATION_INDEX.get(String(toCode).toUpperCase());
  if (i === undefined || j === undefined) return null;
  return MRT_NORTH_SOUTH_FARE_THOUSANDS[i][j] * 1000;
}

function toIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function isRuleValidOnDate(rule, isoDate) {
  const from = toIsoDate(rule.valid_from);
  const to = toIsoDate(rule.valid_to);
  if (from && from > isoDate) return false;
  if (to && to < isoDate) return false;
  return true;
}

function sortLatestRuleFirst(a, b) {
  const toA = toIsoDate(a.valid_to) || '9999-12-31';
  const toB = toIsoDate(b.valid_to) || '9999-12-31';
  if (toA !== toB) return toB.localeCompare(toA);
  const fromA = toIsoDate(a.valid_from) || '0000-01-01';
  const fromB = toIsoDate(b.valid_from) || '0000-01-01';
  return fromB.localeCompare(fromA);
}

function calculateDistanceAmount(distanceKm, rule, defaults = { baseKm: 25, stepKm: 10 }) {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare <= 0) {
    throw new Error(`Invalid base_fare_idr for distance rule "${rule.code}"`);
  }
  const baseKm = Number(rule.base_distance_km ?? defaults.baseKm);
  const stepKm = Number(rule.step_distance_km ?? defaults.stepKm);
  const stepFare = Number(rule.step_fare_idr ?? 0);
  const extraKm = Math.max(0, distanceKm - baseKm);
  const steps = extraKm > 0 ? Math.ceil(extraKm / stepKm) : 0;
  const raw = baseFare + steps * stepFare;
  return rule.max_fare_idr ? Math.min(Number(rule.max_fare_idr), raw) : raw;
}

function calculateFlatPaidAmount(rule) {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare <= 0) {
    throw new Error(`Invalid paid base_fare_idr for fare rule "${rule.code}"`);
  }
  return baseFare;
}

function pickPreferredRule(pool, preferredCodes, today, warn, label) {
  const validNow = pool.filter((f) => isRuleValidOnDate(f, today));
  for (const code of preferredCodes) {
    const match = validNow.find((f) => f.code === code);
    if (match) return { rule: match, estimated: false };
  }
  if (validNow.length > 0) {
    return { rule: validNow[0], estimated: false };
  }

  let fallback = null;
  for (const code of preferredCodes) {
    const codeMatches = pool.filter((f) => f.code === code).sort(sortLatestRuleFirst);
    if (codeMatches.length > 0) {
      fallback = codeMatches[0];
      break;
    }
  }
  if (!fallback) {
    fallback = pool.slice().sort(sortLatestRuleFirst)[0];
  }
  if (typeof warn === 'function') {
    warn(
      `[fare.service] No valid ${label} fare rule on ${today}; using latest known rule ${fallback.code} (valid_to=${toIsoDate(fallback.valid_to) || 'null'}).`
    );
  }
  return { rule: fallback, estimated: true };
}

/**
 * Computes fare in IDR along with whether an expired fallback rule was used.
 * Never silently returns Rp0 or null for paid transit modes (krl, transjakarta, mrt, lrt).
 */
export function computeFare(mode, distanceKm, fareRules = [], options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const warn = options.warn ?? console.warn;
  const today = now.toISOString().slice(0, 10);
  const wibHour = getCurrentWibHour(now);

  const activeForMode = (fareRules || []).filter((f) => f && f.is_active && f.mode === mode);
  if (activeForMode.length === 0) {
    throw new Error(`No active fare rules found for mode "${mode}"`);
  }

  if (mode === 'krl') {
    const krlPool = activeForMode.filter((f) => Number(f.base_fare_idr) > 0);
    if (krlPool.length === 0) {
      throw new Error('No paid KRL fare rules configured');
    }

    const validNow = krlPool.filter((f) => isRuleValidOnDate(f, today));
    const currentRule = validNow.find((f) => f.scheme === 'distance') || validNow[0];
    if (currentRule) {
      return {
        fareIdr: calculateDistanceAmount(distanceKm, currentRule, { baseKm: 25, stepKm: 10 }),
        estimated: false,
        ruleCode: currentRule.code,
      };
    }

    const distanceRules = krlPool.filter((f) => f.scheme === 'distance');
    const fallbackPool = (distanceRules.length > 0 ? distanceRules : krlPool).slice().sort(sortLatestRuleFirst);
    const fallback = fallbackPool[0];
    if (typeof warn === 'function') {
      warn(
        `[fare.service] No valid KRL fare rule on ${today}; using latest known rule ${fallback.code} (valid_to=${toIsoDate(fallback.valid_to) || 'null'}).`
      );
    }
    return {
      fareIdr: calculateDistanceAmount(distanceKm, fallback, { baseKm: 25, stepKm: 10 }),
      estimated: true,
      ruleCode: fallback.code,
    };
  }

  if (mode === 'mrt') {
    const mrtPool = activeForMode.filter((f) => Number(f.base_fare_idr) > 0);
    if (mrtPool.length === 0) {
      throw new Error('No paid MRT fare rules configured');
    }

    const { rule, estimated } = pickPreferredRule(mrtPool, ['MRT-REG'], today, warn, 'MRT');
    const matrixFare = lookupMrtMatrixFareIdr(options.fromCode, options.toCode);
    if (matrixFare !== null) {
      return {
        fareIdr: matrixFare,
        estimated,
        ruleCode: rule.code,
      };
    }

    return {
      fareIdr: calculateDistanceAmount(distanceKm, rule, { baseKm: 1, stepKm: 1.2 }),
      estimated: true,
      ruleCode: rule.code,
    };
  }

  if (mode === 'lrt') {
    const lrtPool = activeForMode.filter((f) => Number(f.base_fare_idr) > 0);
    if (lrtPool.length === 0) {
      throw new Error('No paid LRT fare rules configured');
    }

    const isLrtJakarta =
      options.service === 'lrt_jakarta' ||
      String(options.routeCode || '').toUpperCase() === 'LJ';

    if (isLrtJakarta) {
      const jktPool = lrtPool.filter((f) => f.code === 'LRT-JKT' || f.scheme === 'flat');
      const pool = jktPool.length > 0 ? jktPool : lrtPool;
      const { rule, estimated } = pickPreferredRule(pool, ['LRT-JKT'], today, warn, 'LRT Jakarta');
      return {
        fareIdr: calculateFlatPaidAmount(rule),
        estimated,
        ruleCode: rule.code,
      };
    }

    const jbPool = lrtPool.filter((f) => f.code !== 'LRT-JKT' && f.scheme === 'distance');
    const pool = jbPool.length > 0 ? jbPool : lrtPool;
    const isPeak = isLrtJabodebekPeakWib(now);
    const preferredCodes = isPeak
      ? ['LRT-JB-PEAK', 'LRT-JB-OFFPEAK']
      : ['LRT-JB-OFFPEAK', 'LRT-JB-PEAK'];
    const { rule, estimated } = pickPreferredRule(pool, preferredCodes, today, warn, 'LRT Jabodebek');
    return {
      fareIdr: calculateDistanceAmount(distanceKm, rule, { baseKm: 1, stepKm: 1 }),
      estimated,
      ruleCode: rule.code,
    };
  }

  // TransJakarta BRT / Non-BRT (exclude free TJ-MIKRO Rp0 rule from paid fallback)
  const paidTjPool = activeForMode.filter(
    (f) => f.code !== 'TJ-MIKRO' && Number(f.base_fare_idr) > 0
  );
  if (paidTjPool.length === 0) {
    throw new Error('No paid TransJakarta fare rules configured');
  }

  const preferMorning = wibHour >= 5 && wibHour < 7;
  const preferredCodes = preferMorning ? ['TJ-PAGI', 'TJ-REG'] : ['TJ-REG'];
  const { rule, estimated } = pickPreferredRule(
    paidTjPool,
    preferredCodes,
    today,
    warn,
    'TransJakarta'
  );
  return {
    fareIdr: calculateFlatPaidAmount(rule),
    estimated,
    ruleCode: rule.code,
  };
}

export function computeFareIdr(mode, distanceKm, fareRules, options) {
  return computeFare(mode, distanceKm, fareRules, options).fareIdr;
}
