export function getCurrentWibHour(now = new Date()) {
  const utcHours = now.getUTCHours();
  return (utcHours + 7) % 24;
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

function calculateKrlAmount(distanceKm, rule) {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare <= 0) {
    throw new Error(`Invalid base_fare_idr for KRL rule "${rule.code}"`);
  }
  const baseKm = Number(rule.base_distance_km ?? 25);
  const stepKm = Number(rule.step_distance_km ?? 10);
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

/**
 * Computes fare in IDR along with whether an expired fallback rule was used.
 * Never silently returns Rp0 or null for paid transit modes (krl, transjakarta).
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
        fareIdr: calculateKrlAmount(distanceKm, currentRule),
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
      fareIdr: calculateKrlAmount(distanceKm, fallback),
      estimated: true,
      ruleCode: fallback.code,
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
  const validNow = paidTjPool.filter((f) => isRuleValidOnDate(f, today));

  for (const code of preferredCodes) {
    const match = validNow.find((f) => f.code === code);
    if (match) {
      return {
        fareIdr: calculateFlatPaidAmount(match),
        estimated: false,
        ruleCode: match.code,
      };
    }
  }
  if (validNow.length > 0) {
    return {
      fareIdr: calculateFlatPaidAmount(validNow[0]),
      estimated: false,
      ruleCode: validNow[0].code,
    };
  }

  // No paid TransJakarta fare is valid on `today`: pick latest known rule for target code
  let fallback = null;
  for (const code of preferredCodes) {
    const codeMatches = paidTjPool.filter((f) => f.code === code).sort(sortLatestRuleFirst);
    if (codeMatches.length > 0) {
      fallback = codeMatches[0];
      break;
    }
  }
  if (!fallback) {
    fallback = paidTjPool.slice().sort(sortLatestRuleFirst)[0];
  }

  if (typeof warn === 'function') {
    warn(
      `[fare.service] No valid TransJakarta fare rule on ${today}; using latest known rule ${fallback.code} (valid_to=${toIsoDate(fallback.valid_to) || 'null'}).`
    );
  }
  return {
    fareIdr: calculateFlatPaidAmount(fallback),
    estimated: true,
    ruleCode: fallback.code,
  };
}

export function computeFareIdr(mode, distanceKm, fareRules, options) {
  return computeFare(mode, distanceKm, fareRules, options).fareIdr;
}
