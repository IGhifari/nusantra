import { getWibParts } from '../utils/wibTime.js';
import type { FareRow } from '../types/db.js';

export type WarnFn = (message: string) => void;

export interface FareOptions {
  now?: Date;
  warn?: WarnFn;
  regionCode?: string;
  routeCode?: string | null;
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
  fromCode?: string | null;
  toCode?: string | null;
}

export interface GapekaOptions {
  fromCode?: string | null;
  toCode?: string | null;
  fareDistanceKm?: number;
}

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

export function getCurrentWibHour(now: Date = new Date()): number {
  return getWibParts(now).hour;
}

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

function toIsoDate(val: unknown): string | null {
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

function isRuleValidOnDate(rule: FareRow, isoDate: string): boolean {
  const from = toIsoDate(rule.valid_from);
  const to = toIsoDate(rule.valid_to);
  if (from && from > isoDate) return false;
  if (to && to < isoDate) return false;
  return true;
}

function sortLatestRuleFirst(a: FareRow, b: FareRow): number {
  const toA = toIsoDate(a.valid_to) || '9999-12-31';
  const toB = toIsoDate(b.valid_to) || '9999-12-31';
  if (toA !== toB) return toB.localeCompare(toA);
  const fromA = toIsoDate(a.valid_from) || '0000-01-01';
  const fromB = toIsoDate(b.valid_from) || '0000-01-01';
  return fromB.localeCompare(fromA);
}

function calculateDistanceAmount(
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

function resolveBusBodetabekFareCode(routeCode?: unknown): string | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized.startsWith('TP-')) return 'BODETABEK-BOGOR';
  if (normalized.startsWith('TD-')) return 'BODETABEK-DEPOK';
  if (normalized.startsWith('BK-')) return 'BODETABEK-BEKASI';
  if (normalized.startsWith('TB-')) return 'BODETABEK-BEKASI-TB';
  if (normalized.startsWith('WB-')) return 'BODETABEK-BEKASI-WB';
  if (normalized.startsWith('TY-')) return 'BODETABEK-TANGERANG';
  return null;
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

function calculateFlatNonNegativeAmount(rule: FareRow): number {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare < 0) {
    throw new Error(`Invalid base_fare_idr for fare rule "${rule.code}"`);
  }
  return baseFare;
}

function calculateFlatPaidAmount(rule: FareRow): number {
  const baseFare = Number(rule.base_fare_idr);
  if (!Number.isFinite(baseFare) || baseFare <= 0) {
    throw new Error(`Invalid paid base_fare_idr for fare rule "${rule.code}"`);
  }
  return baseFare;
}

function pickPreferredRule(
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

function computeWhooshFare(
  fareRules: FareRow[],
  { today, warn, regionCode, routeCode, fromCode, toCode }: FareComputationContext
): FareResult {
  const normalizedRoute = String(routeCode || '').trim().toUpperCase();
  const activeWhoosh = (fareRules || []).filter(
    (f) => f && f.is_active && f.mode === 'whoosh' && Number.isFinite(Number(f.base_fare_idr)) && Number(f.base_fare_idr) >= 0
  );

  if (normalizedRoute === 'WF') {
    const feederPool = activeWhoosh.filter(
      (f) => f.code === 'BDG-WHOOSH-FEEDER' || Number(f.base_fare_idr) === 0
    );
    if (feederPool.length > 0) {
      const { rule, estimated } = pickPreferredRule(
        feederPool,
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

  const preferredCodes = regionCode === 'bandung_raya' ? ['BDG-WHOOSH', 'JKT-WHOOSH'] : ['JKT-WHOOSH', 'BDG-WHOOSH'];
  const { rule } = pickPreferredRule(paidPool, preferredCodes, today, warn, `Whoosh (${regionCode})`);
  const basePaid = calculateFlatPaidAmount(rule);
  return {
    fareIdr: computeWhooshPairFareIdr(fromCode, toCode, basePaid),
    estimated: true, // Dynamic KCIC Premium Economy pricing (Rp150k-Rp350k Halim-Bandung)
    unavailable: false,
    ruleCode: rule.code,
  };
}

function resolveBandungRayaKaLokalFareSpec(routeCode?: unknown): FareSpec | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized === 'CG') {
    return { code: 'BDG-KA-PURWAKARTA', forceEstimated: true };
  }
  if (normalized === 'GR') {
    return { code: 'BDG-KA-GARUT', forceEstimated: true };
  }
  if (normalized === 'GJ') {
    return { code: 'JBR-KA-PANTURA', forceEstimated: true };
  }
  if (normalized === 'PN') {
    return { code: 'JBR-KA-PANGANDARAN', forceEstimated: true };
  }
  if (normalized === 'LD') {
    return { code: 'JAVA-KA-LODAYA', forceEstimated: true };
  }
  if (normalized === 'FU') {
    return { code: 'JAVA-KA-FAJAR-UTAMA', forceEstimated: true };
  }
  if (normalized === 'B') {
    return { code: 'BDG-KA-LOKAL', forceEstimated: false };
  }
  return null;
}

function resolveSemarangRayaKaLokalFareSpec(routeCode?: unknown): FareSpec | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized === 'JM') {
    return { code: 'JTG-KA-JOGLOSEMARKERTO', forceEstimated: true };
  }
  if (normalized === 'KG') {
    return { code: 'JTG-KA-KALIGUNG', forceEstimated: true };
  }
  return null;
}

function resolveSurabayaRayaKaLokalFareSpec(routeCode?: unknown): FareSpec | null {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized === 'SC') {
    return { code: 'JTG-KA-SANCAKA', forceEstimated: true };
  }
  if (normalized === 'AE') {
    return { code: 'JTG-KA-AMBARAWA', forceEstimated: true };
  }
  if (normalized === 'PN') {
    return { code: 'JTG-CL-PENATARAN', forceEstimated: false };
  }
  if (normalized === 'PW') {
    return { code: 'JTG-KA-PROBOWANGI', forceEstimated: true };
  }
  if (normalized === 'JG') {
    return { code: 'JTG-CL-JENGGALA', forceEstimated: false };
  }
  return null;
}

const GAPEKA_2026_FARE_CODES: Record<string, string> = {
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
};

const GAPEKA_2026_COMMERCIAL_FARE_CODES: Record<string, string> = {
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
};

const SUMATRA_RAIL_FARE_CODES: Record<string, string> = {
  'sumut/SU-BA': 'SUMUT-BANDARA',
  'sumut/SU-SL': 'SUMUT-SRI-LELAWANGSA',
  'sumut/SU-SLB': 'SUMUT-SRI-LELAWANGSA',
  'sumut/SU-SR': 'SUMUT-SRIBILAH',
  'sumut/SU-PD': 'SUMUT-PUTRI-DELI',
  'sumut/SU-SE': 'SUMUT-SIANTAR',
  'aceh/AC-CM': 'ACEH-CUT-MEUTIA',
};

function computeGapeka2026Fare(
  fareRules: FareRow[],
  ruleCode: string,
  today: string,
  { fromCode, toCode, fareDistanceKm }: GapekaOptions
): FareResult {
  const rule = fareRules.find((row) => row?.code === ruleCode && row.is_active &&
    isRuleValidOnDate(row, today));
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

function resolveDamriFareSpec(routeCode?: unknown): FareSpec {
  const normalized = String(routeCode || '').trim().toUpperCase();
  if (normalized === 'DM-BIZAM') {
    return { code: 'LOMBOK-DAMRI-BIZAM-MATARAM', forceEstimated: true };
  }
  if (normalized === 'DM-BDG') {
    return { code: 'JBR-DAMRI-BDG', forceEstimated: true };
  }
  if (normalized === 'DM-CRB') {
    return { code: 'JBR-DAMRI-CRB', forceEstimated: true };
  }
  if (normalized === 'DM-KNG') {
    return { code: 'JBR-DAMRI-KNG', forceEstimated: true };
  }
  if (normalized === 'DM-IDM') {
    return { code: 'JBR-DAMRI-IDM', forceEstimated: true };
  }
  if (normalized === 'DM-PND') {
    return { code: 'JBR-DAMRI-PND', forceEstimated: true };
  }
  if (normalized === 'DM-SMD') {
    return { code: 'JBR-DAMRI-SMD', forceEstimated: true };
  }
  if (normalized === 'DM-BKH') {
    return { code: 'DAMRI-BAKAUHENI-TANJUNGKARANG', forceEstimated: true };
  }
  if (normalized === 'DM-IKN') {
    return { code: 'KTI-DAMRI-IKN', forceEstimated: true };
  }
  if (normalized === 'DM-SMQ') {
    return { code: 'KTI-DAMRI-SMQ', forceEstimated: true };
  }
  if (normalized === 'DM-BJM' || normalized === 'DM-BJM-BPN') {
    return { code: 'KTI-DAMRI-BJM', forceEstimated: true };
  }
  if (normalized === 'DM-BSH') {
    return { code: 'SULSEL-DAMRI-BANDARA', forceEstimated: true };
  }
  if (normalized === 'DM-PRE') {
    return { code: 'SULSEL-DAMRI-PAREPARE', forceEstimated: true };
  }
  if (normalized === 'DM-PNK-PR') {
    return { code: 'KBR-DAMRI-PR', forceEstimated: true };
  }
  if (normalized === 'DM-PR-SMP') {
    return { code: 'KTG-DAMRI-SMP', forceEstimated: true };
  }
  if (normalized === 'DM-PR-BJM') {
    return { code: 'KTG-DAMRI-BJM', forceEstimated: true };
  }
  if (normalized === 'DM-BDJ') {
    return { code: 'KSL-DAMRI-BDJ', forceEstimated: true };
  }
  if (normalized === 'DM-PLM-JMB') {
    return { code: 'JAMBI-DAMRI-PLM-JMB', forceEstimated: true };
  }
  if (normalized === 'DM-BIM-BKT') {
    return { code: 'SUMBAR-DAMRI-BIM-BKT', forceEstimated: true };
  }
  if (normalized === 'DM-KNO-PMF') {
    return { code: 'SUMUT-DAMRI-KNO-PMF', forceEstimated: true };
  }
  return { code: null, forceEstimated: true };
}

function computeGenericRegionFare(
  mode: string,
  distanceKm: number,
  fareRules: FareRow[],
  { today, warn, regionCode, routeCode, fromCode, toCode }: FareComputationContext
): FareResult {
  if ((regionCode === 'sumut' || regionCode === 'aceh') && (mode === 'ka_lokal' || mode === 'ka_bandara')) {
    const route = String(routeCode || '').trim().toUpperCase();
    const code = SUMATRA_RAIL_FARE_CODES[`${regionCode}/${route}`] ?? null;
    if (!code) {
      return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
    }
    return computeGapeka2026Fare(fareRules, code, today, { fromCode, toCode, fareDistanceKm: distanceKm });
  }
  if (regionCode === 'sumbar' && mode === 'ka_lokal') {
    const route = String(routeCode || '').toUpperCase();
    const pair = [fromCode, toCode].map((code) => String(code || '').toUpperCase()).sort().join(':');
    let code: string | null = null;
    if (['SB-P', 'SB-P-PD'].includes(route)) code = 'SUMBAR-PARIAMAN';
    if (route === 'SB-M' && pair === 'BIM:PLA') code = 'SUMBAR-MINANGKABAU';
    if (route === 'SB-L') {
      if (pair === 'KTN:PD') code = 'SUMBAR-LEMBAH-FULL';
      if (['DUK:KTN', 'DUK:PD'].includes(pair)) code = 'SUMBAR-LEMBAH-SHORT';
    }
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'sumbar' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: false, unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'sulsel' && mode === 'ka_lokal') {
    const pair = [fromCode, toCode].map((c) => String(c || '').toUpperCase()).sort().join(':');
    let code: string | null = null;
    if (['SS-GRK:SS-LBK', 'SS-LBK:SS-MND', 'SS-LBK:SS-MRS'].includes(pair)) {
      code = 'SULSEL-KA-PERINTIS-SHORT';
    } else if (['SS-GRK:SS-MND', 'SS-GRK:SS-MRS'].includes(pair)) {
      code = 'SULSEL-KA-PERINTIS-LONG';
    }
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'sulsel' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: true, unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'sultra' && mode === 'kapal_feri') {
    const normalizedRoute = String(routeCode || '').trim().toUpperCase();
    const code = normalizedRoute === 'ASDP-TRB' ? 'SULTRA-ASDP-TOROBULU-TAMPO' : null;
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'sultra' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: true, unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'kaltim' && mode === 'kapal_feri') {
    const normalizedRoute = String(routeCode || '').trim().toUpperCase();
    const code = normalizedRoute === 'FERI-KPN' ? 'KALTIM-ASDP-KARIANGAU-PENAJAM' : null;
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'kaltim' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: true, unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'kaltara' && mode === 'kapal_feri') {
    const normalizedRoute = String(routeCode || '').trim().toUpperCase();
    const code = normalizedRoute === 'SB-TRK-TJS' ? 'KALTARA-SPEEDBOAT-TRK-TJS' : null;
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'kaltara' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: true, unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'sumbagsel' && mode === 'bus_antarkota') {
    const normalizedRoute = String(routeCode || '').trim().toUpperCase();
    const code = normalizedRoute === 'TLP-TKG' ? 'SUMBAGSEL-BUS-BANDARA-TKG' : null;
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'sumbagsel' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: true, unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'aceh' && mode === 'bus_antarkota') {
    const normalizedRoute = String(routeCode || '').trim().toUpperCase();
    const code = normalizedRoute === 'TKR-2A'
      ? 'ACEH-TKR-2A'
      : normalizedRoute === 'BA-M'
        ? 'ACEH-BUS-BATOH-MEDAN'
        : null;
    const rule = code && (fareRules || []).find((fare) =>
      fare.code === code && fare.region_code === 'aceh' && fare.mode === mode &&
      fare.is_active && isRuleValidOnDate(fare, today));
    return rule
      ? { fareIdr: Number(rule.base_fare_idr), estimated: normalizedRoute !== 'TKR-2A', unavailable: false, ruleCode: code }
      : { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
  }
  if (regionCode === 'bali' && mode === 'trans_sarbagita' &&
      (fareRules || []).some((f) => f.code === 'BALI-TS1' && f.is_active && isRuleValidOnDate(f, today))) {
    return { fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BALI-TS1' };
  }
  const paidForMode = (fareRules || []).filter(
    (f) => f && f.is_active && f.mode === mode &&
      (!f.region_code || f.region_code === regionCode) && Number(f.base_fare_idr) > 0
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

  if (regionCode === 'bandung_raya' && mode === 'ka_lokal') {
    const spec = resolveBandungRayaKaLokalFareSpec(routeCode);
    if (spec) {
      const matched = paidForMode.filter((f) => f.code === spec.code);
      if (matched.length > 0 && spec.code) {
        candidatePool = matched;
        preferredCodes = [spec.code];
      }
      forceEstimated = Boolean(spec.forceEstimated);
    }
  } else if (regionCode === 'semarang_raya' && mode === 'ka_lokal') {
    const spec = resolveSemarangRayaKaLokalFareSpec(routeCode);
    if (spec) {
      const matched = paidForMode.filter((f) => f.code === spec.code);
      if (matched.length > 0 && spec.code) {
        candidatePool = matched;
        preferredCodes = [spec.code];
      }
      forceEstimated = Boolean(spec.forceEstimated);
    }
  } else if (regionCode === 'surabaya_raya' && mode === 'ka_lokal') {
    const spec = resolveSurabayaRayaKaLokalFareSpec(routeCode);
    if (spec) {
      const matched = paidForMode.filter((f) => f.code === spec.code);
      if (matched.length > 0 && spec.code) {
        candidatePool = matched;
        preferredCodes = [spec.code];
      }
      forceEstimated = Boolean(spec.forceEstimated);
    }
  } else if (mode === 'damri') {
    const spec = resolveDamriFareSpec(routeCode);
    if (spec.code) {
      const matched = paidForMode.filter((f) => f.code === spec.code);
      if (matched.length > 0) {
        candidatePool = matched;
        preferredCodes = [spec.code];
      }
    } else if (regionCode === 'kalbar' || regionCode === 'kalteng' || regionCode === 'kalsel' || regionCode === 'jambi' || regionCode === 'sumbar' || regionCode === 'sumut') {
      return { fareIdr: null, estimated: true, unavailable: true, ruleCode: null };
    }
    forceEstimated = Boolean(spec.forceEstimated);
  } else if (regionCode === 'bandung_raya' && mode === 'tmb') {
    preferredCodes = ['BDG-TMB'];
  } else if (regionCode === 'semarang_raya' && mode === 'trans_semarang') {
    preferredCodes = ['SMG-TRANS-SEMARANG'];
  } else if (regionCode === 'semarang_raya' && mode === 'trans_jateng') {
    preferredCodes = ['JTG-TRANS-JATENG'];
  } else if (regionCode === 'diy_solo' && mode === 'batik_solo_trans') {
    preferredCodes = ['DIY-BST'];
  } else if (regionCode === 'semarang_raya' && mode === 'trans_banyumas') {
    preferredCodes = ['JTG-TRANS-BANYUMAS'];
  } else if (regionCode === 'surabaya_raya' && mode === 'suroboyo_bus') {
    preferredCodes = ['SBY-SUROBOYO-BUS'];
  } else if (regionCode === 'surabaya_raya' && mode === 'trans_jatim') {
    preferredCodes = ['JTM-TRANS-JATIM'];
  } else if (regionCode === 'bali' && mode === 'trans_metro_dewata') {
    preferredCodes = ['BALI-TMD'];
  } else if (regionCode === 'bali' && mode === 'trans_sarbagita') {
    preferredCodes = ['BALI-TS1'];
  } else if (regionCode === 'kaltim' && mode === 'bacitra') {
    // K1 = jarak dekat (Rp2.000); K2A/K2B = jarak jauh (Rp4.500) — tarif resmi, bukan estimasi.
    preferredCodes = String(routeCode || '').trim().toUpperCase() === 'K1'
      ? ['KTI-BACITRA-SHRT']
      : ['KTI-BACITRA-LONG'];
  } else if (regionCode === 'kalsel' && mode === 'trans_banjarbakula') {
    preferredCodes = ['KSL-BANJARBAKULA'];
  } else if (regionCode === 'sulsel' && mode === 'trans_sulsel') {
    preferredCodes = ['SULSEL-TRANS-SULSEL'];
  } else if (regionCode === 'sulut' && mode === 'trans_manado') {
    preferredCodes = ['SULUT-TRANS-MANADO'];
  } else if (regionCode === 'sulteng' && mode === 'trans_palu') {
    preferredCodes = ['SULTENG-TRANS-PALU'];
  } else if (regionCode === 'sumbagsel' && mode === 'lrt') {
    // LRT Sumatera Selatan: tarif datar 2 tingkat, terisolasi dari LRT Jakarta/Jabodebek.
    const touchesAirport =
      String(fromCode ?? '').trim().toUpperCase() === 'BDR' ||
      String(toCode ?? '').trim().toUpperCase() === 'BDR';
    preferredCodes = [touchesAirport ? 'SMB-LRT-BANDARA' : 'SMB-LRT-REG'];
  } else if (mode === 'kapal_feri') {
    preferredCodes = regionCode === 'sumbagsel'
      ? ['ASDP-MERAK-BAKAUHENI']
      : ['ASDP-KETAPANG-GILIMANUK'];
    forceEstimated = true;
  } else if (mode === 'bus_antarkota') {
    preferredCodes = ['SEHATI-GILIMANUK-UBUNG'];
    forceEstimated = true;
  }

  const { rule, estimated } = pickPreferredRule(
    candidatePool,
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
  const wib = getWibParts(now);
  const today = wib.isoDate;
  const wibHour = wib.hour;

  if (mode === 'ka_lokal') {
    const routeCode = String(options.routeCode ?? '').trim().toUpperCase();
    const commercialCode = GAPEKA_2026_COMMERCIAL_FARE_CODES[`${regionCode}/${routeCode}`];
    if (commercialCode) {
      // Published timetables do not fix the commercial ticket price for a date and class.
      // The zero database placeholder is deliberately never shown as a passenger fare.
      return { fareIdr: null, estimated: true, unavailable: true, ruleCode: commercialCode };
    }
    const ruleCode = GAPEKA_2026_FARE_CODES[`${regionCode}/${routeCode}`];
    if (ruleCode) return computeGapeka2026Fare(fareRules, ruleCode, today, options);
  }

  if (mode === 'whoosh') {
    return computeWhooshFare(fareRules, {
      today,
      warn,
      regionCode,
      routeCode: options.routeCode,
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
      fromCode: options.fromCode,
      toCode: options.toCode,
    });
  }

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

  if (mode === 'bus_bodetabek') {
    const validPool = activeForMode.filter(
      (f) => Number.isFinite(Number(f.base_fare_idr)) && Number(f.base_fare_idr) >= 0
    );
    const preferredCode = resolveBusBodetabekFareCode(options.routeCode);
    const operatorPool = preferredCode
      ? validPool.filter((f) => f.code === preferredCode)
      : validPool;

    if (operatorPool.length === 0) {
      if (typeof warn === 'function') {
        warn(
          `[fare.service] No active Bus Bodetabek fare rule found for routeCode "${options.routeCode || ''}"; marking fare unavailable.`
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
      operatorPool,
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

export function computeFareIdr(
  mode: string,
  distanceKm: number,
  fareRules: FareRow[],
  options: FareOptions
): number | null {
  return computeFare(mode, distanceKm, fareRules, options).fareIdr;
}

export const JAKLINGKO_BASE_FARE_IDR = 2500;
export const JAKLINGKO_PER_KM_IDR = 250;
export const JAKLINGKO_MAX_FARE_IDR = 10000;
export const JAKLINGKO_MAX_DURATION_MINUTES = 180;
export const MJT_INTEGRATION_WINDOW_MINUTES = 120;
export const BALI_INTEGRATION_WINDOW_MINUTES = 180;
export const BACITRA_INTEGRATION_WINDOW_MINUTES = 90;
export const TRANS_BANJARBAKULA_INTEGRATION_WINDOW_MINUTES = 90;

// TransJakarta BRT corridors & cross-corridor/express BRT (1..14 with optional letter suffix or L prefix, e.g. 1, 6B, 13E, L13E).
// Excludes non-BRT / TransJabodetabek / feeder / Mikrotrans codes such as P11, B*, D*, S*, T*, JAK*.
const TJ_BRT_ROUTE_CODE_RE = /^L?(?:[1-9]|1[0-4])[A-Z]*$/i;

export function isTransJakartaBrtRoute(routeCode?: unknown): boolean {
  if (!routeCode) return false;
  return TJ_BRT_ROUTE_CODE_RE.test(String(routeCode).trim());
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
    let seenFirstEligibleRide = false;

    for (const item of chain) {
      if (item.elMode) {
        modesInChain.add(item.elMode);
        chainDistanceKm += getLegDistanceKm(item.leg);
        const legFare = Number(item.leg.est_fare_idr);
        if (Number.isFinite(legFare) && legFare > 0) {
          chainNormalFare += legFare;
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

    if (modesInChain.size < 2) continue;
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
