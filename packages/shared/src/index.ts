export const TRANSIT_MODES = Object.freeze({
  KRL: 'krl',
  TRANSJAKARTA: 'transjakarta',
  MRT: 'mrt',
  LRT: 'lrt',
  BUS_BODETABEK: 'bus_bodetabek',
  KA_LOKAL: 'ka_lokal',
  KA_BANDARA: 'ka_bandara',
  MJT: 'mjt',
  TMB: 'tmb',
  WHOOSH: 'whoosh',
  TRANS_CIREBON: 'trans_cirebon',
  DAMRI: 'damri',
  KRL_DIY: 'krl_diy',
  KA_YIA: 'ka_yia',
  TRANS_JOGJA: 'trans_jogja',
  TRANS_SEMARANG: 'trans_semarang',
  TRANS_JATENG: 'trans_jateng',
  BATIK_SOLO_TRANS: 'batik_solo_trans',
  TRANS_BANYUMAS: 'trans_banyumas',
  SUROBOYO_BUS: 'suroboyo_bus',
  TRANS_JATIM: 'trans_jatim',
  TRANS_METRO_DEWATA: 'trans_metro_dewata',
  TRANS_SARBAGITA: 'trans_sarbagita',
  KAPAL_FERI: 'kapal_feri',
  BUS_ANTARKOTA: 'bus_antarkota',
  TRANS_METRO_PEKANBARU: 'trans_metro_pekanbaru',
  BACITRA: 'bacitra',
  TRANS_BANJARBAKULA: 'trans_banjarbakula',
} as const);

export type TransitMode = (typeof TRANSIT_MODES)[keyof typeof TRANSIT_MODES];

/** Dynamic dictionary access remains optional until the caller applies its fallback. */
export function lookup<T>(values: Readonly<Record<string, T>>, key: string | number | null | undefined): T | undefined {
  return values[String(key)];
}

export function isOneOf<const T>(value: unknown, choices: readonly T[]): value is T {
  const values: readonly unknown[] = choices;
  return values.includes(value);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isInteger(value: unknown): value is number {
  return Number.isInteger(value);
}

export const VALID_MODES: ReadonlySet<TransitMode> = new Set(Object.values(TRANSIT_MODES));

export const REPORT_CATEGORIES = Object.freeze({
  CROWDING: 'crowding',
  DISRUPTION: 'disruption',
} as const);

export type ReportCategory = (typeof REPORT_CATEGORIES)[keyof typeof REPORT_CATEGORIES];

export const REPORT_SEVERITIES = Object.freeze({
  crowding: Object.freeze(['lengang', 'ramai', 'penuh_sesak'] as const),
  disruption: Object.freeze(['keterlambatan', 'jalur_terganggu', 'lainnya'] as const),
});

export type CrowdingSeverity = (typeof REPORT_SEVERITIES.crowding)[number];
export type DisruptionSeverity = (typeof REPORT_SEVERITIES.disruption)[number];
export type ReportSeverity = CrowdingSeverity | DisruptionSeverity;

export const VALID_SEVERITIES: Readonly<Record<ReportCategory, ReadonlySet<string>>> = Object.freeze({
  crowding: new Set(REPORT_SEVERITIES.crowding),
  disruption: new Set(REPORT_SEVERITIES.disruption),
});

export const EXPIRY_MINUTES = Object.freeze({
  crowding: 60,
  disruption: 180,
} as const);
