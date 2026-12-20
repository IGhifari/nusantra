import type { FareRow } from '../../types/db.js';

export type WarnFn = (message: string) => void;

export interface FareOptions {
  now?: Date;
  warn?: WarnFn;
  regionCode?: string;
  routeCode?: string | null;
  fareCode?: string | null;
  fromCode?: string | null;
  toCode?: string | null;
  service?: string;
  fareDistanceKm?: number;
}

export interface FareResult {
  fareIdr: number | null;
  estimated: boolean;
  unavailable?: boolean;
  ruleCode: string | null;
}

export interface FareSpec {
  code: string | null;
  forceEstimated: boolean;
  zoneMode?: string;
}

export interface FareComputationContext {
  today: string;
  warn?: WarnFn;
  regionCode: string;
  routeCode?: string | null;
  fareCode?: string | null;
  fromCode?: string | null;
  toCode?: string | null;
}

export interface GapekaOptions {
  fromCode?: string | null;
  toCode?: string | null;
  fareDistanceKm?: number;
}

// Regions where unmapped DAMRI routes (routes.fare_code IS NULL) must return fare_unavailable.
export const ISOLATED_DAMRI_REGIONS: ReadonlySet<string> = new Set([
  'kalbar',
  'kalteng',
  'kalsel',
  'jambi',
  'sumbar',
  'sumut',
]);

// Declarative region/mode -> preferred fare rule code table for standard regional operators.
export const REGIONAL_MODE_PREFERRED_CODES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'bandung_raya/tmb': ['BDG-TMB'],
  'semarang_raya/trans_semarang': ['SMG-TRANS-SEMARANG'],
  'semarang_raya/trans_jateng': ['JTG-TRANS-JATENG'],
  'diy_solo/batik_solo_trans': ['DIY-BST'],
  'semarang_raya/trans_banyumas': ['JTG-TRANS-BANYUMAS'],
  'surabaya_raya/suroboyo_bus': ['SBY-SUROBOYO-BUS'],
  'surabaya_raya/trans_jatim': ['JTM-TRANS-JATIM'],
  'bali/trans_metro_dewata': ['BALI-TMD'],
  'bali/trans_sarbagita': ['BALI-TS1'],
  'kalsel/trans_banjarbakula': ['KSL-BANJARBAKULA'],
  'sulsel/trans_sulsel': ['SULSEL-TRANS-SULSEL'],
  'sulut/trans_manado': ['SULUT-TRANS-MANADO'],
  'sulteng/trans_palu': ['SULTENG-TRANS-PALU'],
});

export function toIsoDate(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    // node-pg parses DATE columns as local-midnight Dates; format with local
    // components so timezones ahead of UTC (WIB/WITA) do not shift the day back.
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

export function isRuleValidOnDate(rule: FareRow, isoDate: string): boolean {
  const from = toIsoDate(rule.valid_from);
  const to = toIsoDate(rule.valid_to);
  if (from && from > isoDate) return false;
  if (to && to < isoDate) return false;
  return true;
}

export function sortLatestRuleFirst(a: FareRow, b: FareRow): number {
  const toA = toIsoDate(a.valid_to) || '9999-12-31';
  const toB = toIsoDate(b.valid_to) || '9999-12-31';
  if (toA !== toB) return toB.localeCompare(toA);
  const fromA = toIsoDate(a.valid_from) || '0000-01-01';
  const fromB = toIsoDate(b.valid_from) || '0000-01-01';
  return fromB.localeCompare(fromA);
}

export function calculateDistanceAmount(
  distanceKm: number,
  rule: FareRow,
  defaults: { baseKm: number; stepKm: number } = { baseKm: 25, stepKm: 10 }
): number {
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

export function calculateFlatNonNegativeAmount(rule: FareRow): number {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare < 0) {
    throw new Error(`Invalid base_fare_idr for fare rule "${rule.code}"`);
  }
  return baseFare;
}

export function calculateFlatPaidAmount(rule: FareRow): number {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare <= 0) {
    throw new Error(`Invalid paid base_fare_idr for fare rule "${rule.code}"`);
  }
  return baseFare;
}

export function pickPreferredRule(
  pool: FareRow[],
  preferredCodes: string[],
  today: string,
  warn: WarnFn | undefined,
  label: string
): { rule: FareRow; estimated: boolean } {
  const validNow = pool.filter((f) => isRuleValidOnDate(f, today));
  for (const code of preferredCodes) {
    const match = validNow.find((f) => f.code === code);
    if (match) return { rule: match, estimated: false };
  }
  if (validNow.length > 0) {
    return { rule: validNow[0], estimated: false };
  }

  let fallback: FareRow | undefined;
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
  if (!fallback) {
    throw new Error(`No ${label} fare rule available for ${today}`);
  }
  if (typeof warn === 'function') {
    warn(
      `[fare.service] No valid ${label} fare rule on ${today}; using latest known rule ${fallback.code} (valid_to=${toIsoDate(fallback.valid_to) || 'null'}).`
    );
  }
  return { rule: fallback, estimated: true };
}

export function resolveBusBodetabekFareCode(routeCode?: unknown): string | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized.startsWith('TP-')) return 'BODETABEK-BOGOR';
  if (normalized.startsWith('TD-')) return 'BODETABEK-DEPOK';
  if (normalized.startsWith('BK-')) return 'BODETABEK-BEKASI';
  if (normalized.startsWith('TB-')) return 'BODETABEK-BEKASI-TB';
  if (normalized.startsWith('WB-')) return 'BODETABEK-BEKASI-WB';
  if (normalized.startsWith('TY-')) return 'BODETABEK-TANGERANG';
  return null;
}

export function lookupStrictRegionalRule(
  fareRules: FareRow[],
  regionCode: string,
  mode: string,
  code: string | null,
  today: string,
  estimated: boolean
): FareResult {
  const rule =
    code &&
    (fareRules || []).find(
      (fare) =>
        fare.code === code &&
        fare.region_code === regionCode &&
        fare.mode === mode &&
        fare.is_active &&
        isRuleValidOnDate(fare, today)
    );
  return rule
    ? { fareIdr: Number(rule.base_fare_idr), estimated, unavailable: false, ruleCode: code }
    : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
}
