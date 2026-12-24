import type { FareRow } from '../../types/db.js';
import {
  calculateFlatNonNegativeAmount,
  calculateFlatPaidAmount,
  isRuleValidOnDate,
  pickPreferredRule,
  type FareComputationContext,
  type FareResult,
} from './rules.js';

function computeWhooshPairFareIdr(
  fromCode?: string | null,
  toCode?: string | null,
  fallbackBaseFareIdr: number = 0
): number {
  const a = String(fromCode || '').trim().toUpperCase();
  const b = String(toCode || '').trim().toUpperCase();
  if (!a || !b || a === b) return fallbackBaseFareIdr;
  const pair = [a, b].sort().join(':');
  if (pair === 'WH01:WH02') return 125000;
  if (pair === 'WH01:WH03' || pair === 'WH01:WH04') return 250000;
  if (pair === 'WH02:WH03' || pair === 'WH02:WH04') return 175000;
  if (pair === 'WH03:WH04') return 75000;
  return fallbackBaseFareIdr;
}

export function computeWhooshFare(
  fareRules: FareRow[],
  { today, warn, regionCode, routeCode, fromCode, toCode }: FareComputationContext
): FareResult {
  const normalizedRoute = String(routeCode || '').trim().toUpperCase();
  const activeWhoosh = (fareRules || []).filter(
    (f) =>
      f &&
      f.is_active &&
      f.mode === 'whoosh' &&
      Number.isFinite(Number(f.base_fare_idr)) &&
      Number(f.base_fare_idr) >= 0
  );

  if (normalizedRoute === 'WF') {
    const feederPool = activeWhoosh.filter(
      (f) => f.code === 'BDG-WHOOSH-FEEDER' || Number(f.base_fare_idr) === 0
    );
    if (feederPool.length > 0) {
      const validFeeder = feederPool.filter((f) => isRuleValidOnDate(f, today));
      if (validFeeder.length === 0) {
        return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
      }
      const { rule, estimated } = pickPreferredRule(
        validFeeder,
        ['BDG-WHOOSH-FEEDER'],
        today,
        warn,
        'KA Feeder Whoosh'
      );
      return {
        fareIdr: calculateFlatNonNegativeAmount(rule),
        estimated,
        unavailable: false,
        ruleCode: rule.code,
      };
    }
    return {
      fareIdr: 0,
      estimated: false,
      unavailable: false,
      ruleCode: 'BDG-WHOOSH-FEEDER',
    };
  }

  const paidPool = activeWhoosh.filter((f) => Number(f.base_fare_idr) > 0);
  if (paidPool.length === 0) {
    if (typeof warn === 'function') {
      warn(
        `[fare.service] No active paid Whoosh fare rule found for region "${regionCode}"; marking fare unavailable.`
      );
    }
    return {
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    };
  }

  const preferredCodes =
    regionCode === 'bandung_raya' ? ['BDG-WHOOSH', 'JKT-WHOOSH'] : ['JKT-WHOOSH', 'BDG-WHOOSH'];
  const { rule } = pickPreferredRule(paidPool, preferredCodes, today, warn, `Whoosh (${regionCode})`);
  const basePaid = calculateFlatPaidAmount(rule);
  return {
    fareIdr: computeWhooshPairFareIdr(fromCode, toCode, basePaid),
    estimated: true, // Dynamic KCIC Premium Economy pricing (Rp150k-Rp350k Halim-Bandung)
    unavailable: false,
    ruleCode: rule.code,
  };
}
