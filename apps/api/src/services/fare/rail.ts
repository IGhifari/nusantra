import { lookup } from '@transit/shared';
import { getWibParts } from '../../utils/wibTime.js';
import type { FareRow } from '../../types/db.js';
import {
  calculateDistanceAmount,
  calculateFlatPaidAmount,
  isRuleValidOnDate,
  lookupStrictRegionalRule,
  pickPreferredRule,
  sortLatestRuleFirst,
  toIsoDate,
  type FareComputationContext,
  type FareOptions,
  type FareResult,
  type FareSpec,
  type GapekaOptions,
  type WarnFn,
} from './rules.js';

export function isLrtJabodebekPeakWib(now: Date = new Date()): boolean {
  const { dayType, hour } = getWibParts(now);
  if (dayType === 'weekend') return false;
  return (hour >= 6 && hour < 9) || (hour >= 16 && hour < 20);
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

function lookupMrtMatrixFareIdr(fromCode?: unknown, toCode?: unknown): number | null {
  if (!fromCode || !toCode) return null;
  const i = MRT_STATION_INDEX.get(String(fromCode).toUpperCase());
  const j = MRT_STATION_INDEX.get(String(toCode).toUpperCase());
  if (i === undefined || j === undefined) return null;
  return MRT_NORTH_SOUTH_FARE_THOUSANDS[i][j] * 1000;
}

function resolveJabodetabekKaLokalFareSpec(routeCode?: unknown): FareSpec | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized === 'LM') {
    return { code: 'JKT-KA-MERAK', forceEstimated: false };
  }
  if (normalized === 'PG') {
    return { code: 'JKT-KA-PANGRANGO', forceEstimated: true };
  }
  if (normalized === 'LW') {
    return { code: 'JKT-KA-WALAHAR', forceEstimated: false };
  }
  if (normalized === 'SL') {
    return { code: 'JKT-KA-SILIWANGI', forceEstimated: false, zoneMode: 'siliwangi' };
  }
  return null;
}

function parseSiliwangiStopIndex(code?: unknown): number | null {
  const m = /^SL0?([1-9])$/i.exec(String(code || '').trim());
  return m ? Number(m[1]) : null;
}

function computeSiliwangiZoneFareIdr(
  fromCode?: unknown,
  toCode?: unknown,
  fallbackBaseFareIdr: number = 0
): number {
  const fromIdx = parseSiliwangiStopIndex(fromCode);
  const toIdx = parseSiliwangiStopIndex(toCode);
  if (fromIdx === null || toIdx === null) return fallbackBaseFareIdr;
  // Zona Barat: SL01 (Sukabumi) .. SL06 (Cianjur) = Rp3.000
  if (fromIdx <= 6 && toIdx <= 6) return 3000;
  // Zona Timur: SL06 (Cianjur) .. SL09 (Cipatat) = Rp2.000
  if (fromIdx >= 6 && toIdx >= 6) return 2000;
  // Lintas penuh melewati Cianjur (SL01..SL05 <-> SL07..SL09) = Rp5.000
  return fallbackBaseFareIdr;
}

const REGIONAL_KA_LOKAL_FARE_SPECS: Readonly<Record<string, FareSpec>> = Object.freeze({
  'bandung_raya/CG': { code: 'BDG-KA-PURWAKARTA', forceEstimated: true },
  'bandung_raya/GR': { code: 'BDG-KA-GARUT', forceEstimated: true },
  'bandung_raya/GJ': { code: 'JBR-KA-PANTURA', forceEstimated: true },
  'bandung_raya/PN': { code: 'JBR-KA-PANGANDARAN', forceEstimated: true },
  'bandung_raya/LD': { code: 'JAVA-KA-LODAYA', forceEstimated: true },
  'bandung_raya/FU': { code: 'JAVA-KA-FAJAR-UTAMA', forceEstimated: true },
  'bandung_raya/B': { code: 'BDG-KA-LOKAL', forceEstimated: false },
  'semarang_raya/JM': { code: 'JTG-KA-JOGLOSEMARKERTO', forceEstimated: true },
  'semarang_raya/KG': { code: 'JTG-KA-KALIGUNG', forceEstimated: true },
  'surabaya_raya/SC': { code: 'JTG-KA-SANCAKA', forceEstimated: true },
  'surabaya_raya/AE': { code: 'JTG-KA-AMBARAWA', forceEstimated: true },
  'surabaya_raya/PN': { code: 'JTG-CL-PENATARAN', forceEstimated: false },
  'surabaya_raya/PW': { code: 'JTG-KA-PROBOWANGI', forceEstimated: true },
  'surabaya_raya/JG': { code: 'JTG-CL-JENGGALA', forceEstimated: false },
});

export function resolveRegionalKaLokalFareSpec(regionCode: string, routeCode?: unknown): FareSpec | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  return lookup(REGIONAL_KA_LOKAL_FARE_SPECS, `${regionCode}/${normalized}`) ?? null;
}

const GAPEKA_2026_FARE_CODES: Readonly<Record<string, string>> = Object.freeze({
  'diy_solo/PR': 'DIY-KA-PRAMEKS',
  'diy_solo/BK': 'DIY-KA-BATARA-KRESNA',
  'diy_solo/BIAS': 'DIY-KA-BIAS',
  'semarang_raya/KS': 'JTG-KA-KEDUNG-SEPUR',
  'surabaya_raya/DH': 'JTM-CL-DHOHO',
  'surabaya_raya/SP': 'JTM-CL-SUPAS',
  'surabaya_raya/BS': 'JTM-CL-BLORASURA',
  'surabaya_raya/PDW': 'JTM-KA-PANDANWANGI',
  'jabodetabek/ALG': 'JAVA-PSO-AIRLANGGA',
  'surabaya_raya/STJ': 'JAVA-PSO-SRI-TANJUNG',
  'bandung_raya/KHP': 'JAVA-PSO-KAHURIPAN',
  'jabodetabek/BGW': 'JAVA-PSO-BENGAWAN',
  'bandung_raya/SRY': 'JAVA-PSO-SERAYU',
  'bandung_raya/KJS': 'JAVA-PSO-KUTOJAYA-SELATAN',
  'surabaya_raya/TAL': 'JAVA-PSO-TAWANG-ALUN',
  'sumbagsel/RAJ': 'SMB-KA-RAJABASA',
  'sumbagsel/KSB': 'SMB-KA-KUALA-STABAS',
  'sumbagsel/BSR': 'SMB-KA-BUKIT-SERELO',
});

const GAPEKA_2026_COMMERCIAL_FARE_CODES: Readonly<Record<string, string>> = Object.freeze({
  'jabodetabek/ABA': 'JAVA-EXEC-ARGO-BROMO-ANGGREK',
  'jabodetabek/ASM': 'JAVA-EXEC-ARGO-SEMERU',
  'bandung_raya/AWL': 'JAVA-EXEC-ARGO-WILIS',
  'jabodetabek/ALW': 'JAVA-EXEC-ARGO-LAWU',
  'jabodetabek/TAK': 'JAVA-EXEC-TAKSAKA',
  'jabodetabek/GJY': 'JAVA-EXEC-GAJAYANA',
  'jabodetabek/PWJ': 'JAVA-EXEC-PURWOJAYA',
  'bandung_raya/MLB': 'JAVA-EXEC-MALABAR',
  'bandung_raya/HRN': 'JAVA-EXEC-HARINA',
  'bandung_raya/PHY': 'JAVA-EXEC-PARAHYANGAN',
  'jabodetabek/BEX': 'JAVA-EXEC-BLAMBANGAN-EKSPRES',
});

const SUMATRA_RAIL_FARE_CODES: Readonly<Record<string, string>> = Object.freeze({
  'sumut/SU-BA': 'SUMUT-BANDARA',
  'sumut/SU-SL': 'SUMUT-SRI-LELAWANGSA',
  'sumut/SU-SLB': 'SUMUT-SRI-LELAWANGSA',
  'sumut/SU-SR': 'SUMUT-SRIBILAH',
  'sumut/SU-PD': 'SUMUT-PUTRI-DELI',
  'sumut/SU-SE': 'SUMUT-SIANTAR',
  'aceh/AC-CM': 'ACEH-CUT-MEUTIA',
});

export function computeGapeka2026Fare(
  fareRules: FareRow[],
  ruleCode: string,
  today: string,
  { fromCode, toCode, fareDistanceKm }: GapekaOptions
): FareResult {
  const rule = fareRules.find(
    (row) => row?.code === ruleCode && row.is_active && isRuleValidOnDate(row, today)
  );
  const from = String(fromCode ?? '').trim().toUpperCase();
  const to = String(toCode ?? '').trim().toUpperCase();
  const forceEstimated = rule?.pricing_details?.estimated === true;
  let fareIdr: number | null = null;

  if (rule) {
    const { pairs, track_km: trackKm, bands } = rule.pricing_details;
    fareIdr = pairs?.find(([a, b]) => (a === from && b === to) || (a === to && b === from))?.[2] ?? null;
    if (fareIdr === null && bands) {
      const fromKm = trackKm?.[from];
      const toKm = trackKm?.[to];
      const fallbackDistanceKm =
        typeof fromKm === 'number' && typeof toKm === 'number'
          ? Math.abs(fromKm - toKm)
          : undefined;
      const distanceKm = fareDistanceKm ?? fallbackDistanceKm;
      if (distanceKm !== undefined && Number.isFinite(distanceKm)) {
        const distance = Math.round(distanceKm * 1000) / 1000;
        fareIdr = bands.find(([maxKm]) => maxKm === null || distance <= maxKm)?.[1] ?? null;
      }
    } else if (!pairs && rule.scheme === 'flat') {
      fareIdr = calculateFlatPaidAmount(rule);
    }
  }

  return { fareIdr, estimated: fareIdr === null || forceEstimated, unavailable: fareIdr === null, ruleCode };
}

export function resolveGapeka2026KaLokalFare(
  regionCode: string,
  fareRules: FareRow[],
  today: string,
  options: FareOptions
): FareResult | null {
  const routeCode = String(options.routeCode ?? '').trim().toUpperCase();
  const key = `${regionCode}/${routeCode}`;
  const commercialCode = lookup(GAPEKA_2026_COMMERCIAL_FARE_CODES, key);
  if (commercialCode) {
    // Published timetables do not fix the commercial ticket price for a date and class.
    // The zero database placeholder is deliberately never shown as a passenger fare.
    return { fareIdr: null, estimated: true, unavailable: true, ruleCode: commercialCode };
  }
  const ruleCode = lookup(GAPEKA_2026_FARE_CODES, key);
  if (ruleCode) return computeGapeka2026Fare(fareRules, ruleCode, today, options);
  return null;
}

export function computeRegionalRailOverrideFare(
  mode: string,
  distanceKm: number,
  fareRules: FareRow[],
  { today, regionCode, routeCode, fromCode, toCode }: FareComputationContext
): FareResult | null {
  if ((regionCode === 'sumut' || regionCode === 'aceh') && (mode === 'ka_lokal' || mode === 'ka_bandara')) {
    const route = String(routeCode || '').trim().toUpperCase();
    const code = lookup(SUMATRA_RAIL_FARE_CODES, `${regionCode}/${route}`) ?? null;
    if (!code) {
      return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
    }
    return computeGapeka2026Fare(fareRules, code, today, { fromCode, toCode, fareDistanceKm: distanceKm });
  }
  if (regionCode === 'sumbar' && mode === 'ka_lokal') {
    const route = String(routeCode || '').toUpperCase();
    const pair = [fromCode, toCode].map((c) => String(c || '').toUpperCase()).sort().join(':');
    let code: string | null = null;
    if (['SB-P', 'SB-P-PD'].includes(route)) code = 'SUMBAR-PARIAMAN';
    if (route === 'SB-M' && pair === 'BIM:PLA') code = 'SUMBAR-MINANGKABAU';
    if (route === 'SB-L') {
      if (pair === 'KTN:PD') code = 'SUMBAR-LEMBAH-FULL';
      if (['DUK:KTN', 'DUK:PD'].includes(pair)) code = 'SUMBAR-LEMBAH-SHORT';
    }
    return lookupStrictRegionalRule(fareRules, 'sumbar', mode, code, today, false);
  }
  if (regionCode === 'sulsel' && mode === 'ka_lokal') {
    const pair = [fromCode, toCode].map((c) => String(c || '').toUpperCase()).sort().join(':');
    let code: string | null = null;
    if (['SS-GRK:SS-LBK', 'SS-LBK:SS-MND', 'SS-LBK:SS-MRS'].includes(pair)) {
      code = 'SULSEL-KA-PERINTIS-SHORT';
    } else if (['SS-GRK:SS-MND', 'SS-GRK:SS-MRS'].includes(pair)) {
      code = 'SULSEL-KA-PERINTIS-LONG';
    }
    return lookupStrictRegionalRule(fareRules, 'sulsel', mode, code, today, true);
  }
  return null;
}

export function computeJabodetabekKrlFare(
  activeForMode: FareRow[],
  distanceKm: number,
  today: string,
  warn: WarnFn | undefined
): FareResult {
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

export function computeJabodetabekMrtFare(
  activeForMode: FareRow[],
  distanceKm: number,
  today: string,
  warn: WarnFn | undefined,
  options: FareOptions
): FareResult {
  const mrtPool = activeForMode.filter((f) => Number(f.base_fare_idr) > 0);
  if (mrtPool.length === 0) {
    throw new Error('No paid MRT fare rules configured');
  }

  const validMrtPool = mrtPool.filter((f) => isRuleValidOnDate(f, today));
  if (validMrtPool.length === 0) {
    if (typeof warn === 'function') {
      warn(`[fare.service] No valid MRT fare rule on ${today}; marking fare unavailable.`);
    }
    return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }

  const { rule, estimated } = pickPreferredRule(validMrtPool, ['MRT-REG'], today, warn, 'MRT');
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

export function computeJabodetabekLrtFare(
  activeForMode: FareRow[],
  distanceKm: number,
  now: Date,
  today: string,
  warn: WarnFn | undefined,
  options: FareOptions
): FareResult {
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
    const validJktPool = pool.filter((f) => isRuleValidOnDate(f, today));
    if (validJktPool.length === 0) {
      if (typeof warn === 'function') {
        warn(`[fare.service] No valid LRT Jakarta fare rule on ${today}; marking fare unavailable.`);
      }
      return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
    }
    const { rule, estimated } = pickPreferredRule(validJktPool, ['LRT-JKT'], today, warn, 'LRT Jakarta');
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

export function computeJabodetabekKaLokalFare(
  activeForMode: FareRow[],
  today: string,
  warn: WarnFn | undefined,
  options: FareOptions
): FareResult {
  const validPool = activeForMode.filter(
    (f) => Number.isFinite(Number(f.base_fare_idr)) && Number(f.base_fare_idr) > 0
  );
  const spec = resolveJabodetabekKaLokalFareSpec(options.routeCode);
  const routePool = spec ? validPool.filter((f) => f.code === spec.code) : validPool;

  if (routePool.length === 0) {
    if (typeof warn === 'function') {
      warn(
        `[fare.service] No active Jabodetabek ka_lokal fare rule found for routeCode "${options.routeCode || ''}"; marking fare unavailable.`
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
    routePool,
    spec?.code ? [spec.code] : [],
    today,
    warn,
    `KA Lokal Jabodetabek (${spec?.code || 'default'})`
  );
  const basePaid = calculateFlatPaidAmount(rule);
  const fareIdr =
    spec?.zoneMode === 'siliwangi'
      ? computeSiliwangiZoneFareIdr(options.fromCode, options.toCode, basePaid)
      : basePaid;
  return {
    fareIdr,
    estimated: estimated || Boolean(spec?.forceEstimated),
    unavailable: false,
    ruleCode: rule.code,
  };
}
