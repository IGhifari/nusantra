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
  TRANS_SULSEL: 'trans_sulsel',
  TRANS_MANADO: 'trans_manado',
  TRANS_PALU: 'trans_palu',
} as const);

export type TransitMode = (typeof TRANSIT_MODES)[keyof typeof TRANSIT_MODES];

export const MODE_ORDER: readonly TransitMode[] = Object.freeze([
  'krl',
  'transjakarta',
  'mrt',
  'lrt',
  'bus_bodetabek',
  'ka_lokal',
  'ka_bandara',
  'mjt',
  'tmb',
  'whoosh',
  'trans_cirebon',
  'damri',
  'krl_diy',
  'ka_yia',
  'trans_jogja',
  'trans_semarang',
  'trans_jateng',
  'batik_solo_trans',
  'trans_banyumas',
  'suroboyo_bus',
  'trans_jatim',
  'trans_metro_dewata',
  'trans_sarbagita',
  'kapal_feri',
  'bus_antarkota',
  'trans_metro_pekanbaru',
  'bacitra',
  'trans_banjarbakula',
  'trans_sulsel',
  'trans_manado',
  'trans_palu',
]);

export type TransitModeCategory = 'rail' | 'bus' | 'ferry';

export const TRANSIT_MODE_CATEGORY: Readonly<Record<TransitMode, TransitModeCategory>> = Object.freeze({
  krl: 'rail',
  transjakarta: 'bus',
  mrt: 'rail',
  lrt: 'rail',
  bus_bodetabek: 'bus',
  ka_lokal: 'rail',
  ka_bandara: 'rail',
  mjt: 'bus',
  tmb: 'bus',
  whoosh: 'rail',
  trans_cirebon: 'bus',
  damri: 'bus',
  krl_diy: 'rail',
  ka_yia: 'rail',
  trans_jogja: 'bus',
  trans_semarang: 'bus',
  trans_jateng: 'bus',
  batik_solo_trans: 'bus',
  trans_banyumas: 'bus',
  suroboyo_bus: 'bus',
  trans_jatim: 'bus',
  trans_metro_dewata: 'bus',
  trans_sarbagita: 'bus',
  kapal_feri: 'ferry',
  bus_antarkota: 'bus',
  trans_metro_pekanbaru: 'bus',
  bacitra: 'bus',
  trans_banjarbakula: 'bus',
  trans_sulsel: 'bus',
  trans_manado: 'bus',
  trans_palu: 'bus',
});

export const VALID_MODES: ReadonlySet<TransitMode> = new Set(Object.values(TRANSIT_MODES));
const VALID_MODE_STRINGS: ReadonlySet<string> = VALID_MODES;

export function isTransitModeValue(value: unknown): value is TransitMode {
  return typeof value === 'string' && VALID_MODE_STRINGS.has(value);
}

export function isBusMode(mode: unknown): boolean {
  return isTransitModeValue(mode) && TRANSIT_MODE_CATEGORY[mode] === 'bus';
}

export function isRailMode(mode: unknown): boolean {
  return isTransitModeValue(mode) && TRANSIT_MODE_CATEGORY[mode] === 'rail';
}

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
