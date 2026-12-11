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
});

export const VALID_MODES = new Set(Object.values(TRANSIT_MODES));

export const REPORT_CATEGORIES = Object.freeze({
  CROWDING: 'crowding',
  DISRUPTION: 'disruption',
});

export const REPORT_SEVERITIES = Object.freeze({
  crowding: Object.freeze(['lengang', 'ramai', 'penuh_sesak']),
  disruption: Object.freeze(['keterlambatan', 'jalur_terganggu', 'lainnya']),
});

export const VALID_SEVERITIES = Object.freeze({
  crowding: new Set(REPORT_SEVERITIES.crowding),
  disruption: new Set(REPORT_SEVERITIES.disruption),
});

export const EXPIRY_MINUTES = Object.freeze({
  crowding: 60,
  disruption: 180,
});
