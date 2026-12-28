import { isOneOf } from '@transit/shared';
import type { TransitMode } from '@transit/shared';
import type { Stop, RideLeg, RouteLeg, Report } from '../types/transit';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws';

export const MODE_UI_META = Object.freeze({
  krl: {
    id: 'krl',
    label: 'KRL',
    exploreLabel: 'KRL',
    activeClass: 'bg-transit-krl text-white border-transparent',
  },
  mrt: {
    id: 'mrt',
    label: 'MRT',
    exploreLabel: 'MRT',
    activeClass: 'bg-transit-mrt text-white border-transparent',
  },
  lrt: {
    id: 'lrt',
    label: 'LRT',
    exploreLabel: 'LRT',
    activeClass: 'bg-transit-lrt text-white border-transparent',
  },
  transjakarta: {
    id: 'transjakarta',
    label: 'TJ',
    exploreLabel: 'TransJakarta',
    activeClass: 'bg-transit-tj text-white border-transparent',
  },
  bus_bodetabek: {
    id: 'bus_bodetabek',
    label: 'Bus Bodetabek',
    exploreLabel: 'Bus Bodetabek',
    activeClass: 'bg-transit-bus-bodetabek text-white border-transparent',
  },
  ka_lokal: {
    id: 'ka_lokal',
    label: 'KA Lokal',
    exploreLabel: 'KA Lokal',
    activeClass: 'bg-transit-ka-lokal text-white border-transparent',
  },
  ka_bandara: {
    id: 'ka_bandara',
    label: 'KA Bandara',
    exploreLabel: 'KA Bandara Kualanamu',
    activeClass: 'bg-transit-ka-bandara text-white border-transparent',
  },
  mjt: {
    id: 'mjt',
    label: 'MJT',
    exploreLabel: 'MJT',
    activeClass: 'bg-transit-mjt text-white border-transparent',
  },
  tmb: {
    id: 'tmb',
    label: 'TMB',
    exploreLabel: 'TMB',
    activeClass: 'bg-transit-tmb text-white border-transparent',
  },
  whoosh: {
    id: 'whoosh',
    label: 'Whoosh',
    exploreLabel: 'Whoosh',
    activeClass: 'bg-transit-whoosh text-white border-transparent',
  },
  trans_cirebon: {
    id: 'trans_cirebon',
    label: 'Trans Cirebon',
    exploreLabel: 'Trans Cirebon',
    activeClass: 'bg-transit-trans-cirebon text-white border-transparent',
  },
  damri: {
    id: 'damri',
    label: 'DAMRI',
    exploreLabel: 'DAMRI',
    activeClass: 'bg-transit-damri text-white border-transparent',
  },
  krl_diy: {
    id: 'krl_diy',
    label: 'KRL DIY',
    exploreLabel: 'KRL Jogja–Solo',
    activeClass: 'bg-transit-krl-diy text-white border-transparent',
  },
  ka_yia: {
    id: 'ka_yia',
    label: 'KA YIA',
    exploreLabel: 'KA Bandara YIA',
    activeClass: 'bg-transit-ka-yia text-white border-transparent',
  },
  trans_jogja: {
    id: 'trans_jogja',
    label: 'Trans Jogja',
    exploreLabel: 'Trans Jogja',
    activeClass: 'bg-transit-trans-jogja text-white border-transparent',
  },
  trans_semarang: {
    id: 'trans_semarang',
    label: 'Trans Semarang',
    exploreLabel: 'Trans Semarang',
    activeClass: 'bg-transit-trans-semarang text-white border-transparent',
  },
  trans_jateng: {
    id: 'trans_jateng',
    label: 'Trans Jateng',
    exploreLabel: 'Trans Jateng',
    activeClass: 'bg-transit-trans-jateng text-white border-transparent',
  },
  batik_solo_trans: {
    id: 'batik_solo_trans',
    label: 'Batik Solo',
    exploreLabel: 'Batik Solo Trans',
    activeClass: 'bg-transit-batik-solo-trans text-white border-transparent',
  },
  trans_banyumas: {
    id: 'trans_banyumas',
    label: 'Trans Banyumas',
    exploreLabel: 'Trans Banyumas',
    activeClass: 'bg-transit-trans-banyumas text-white border-transparent',
  },
  suroboyo_bus: {
    id: 'suroboyo_bus',
    label: 'Suroboyo Bus',
    exploreLabel: 'Suroboyo Bus',
    activeClass: 'bg-transit-suroboyo-bus text-white border-transparent',
  },
  trans_jatim: {
    id: 'trans_jatim',
    label: 'Trans Jatim',
    exploreLabel: 'Trans Jatim',
    activeClass: 'bg-transit-trans-jatim text-white border-transparent',
  },
  trans_metro_dewata: {
    id: 'trans_metro_dewata', label: 'TMD', exploreLabel: 'Trans Metro Dewata',
    activeClass: 'bg-transit-tmd text-white border-transparent',
  },
  trans_sarbagita: {
    id: 'trans_sarbagita', label: 'Sarbagita', exploreLabel: 'Trans Sarbagita',
    activeClass: 'bg-transit-sarbagita text-white border-transparent',
  },
  kapal_feri: {
    id: 'kapal_feri', label: 'Feri', exploreLabel: 'Kapal Feri',
    activeClass: 'bg-transit-kapal-feri text-white border-transparent',
  },
  trans_metro_pekanbaru: {
    id: 'trans_metro_pekanbaru', label: 'TMP', exploreLabel: 'Trans Metro Pekanbaru',
    activeClass: 'bg-transit-tmp text-white border-transparent',
  },
  bus_antarkota: {
    id: 'bus_antarkota', label: 'Bus AK', exploreLabel: 'Bus Antarkota',
    activeClass: 'bg-transit-bus-antarkota text-white border-transparent',
  },
  bacitra: {
    id: 'bacitra', label: 'Bacitra', exploreLabel: 'Bacitra Balikpapan',
    activeClass: 'bg-transit-bacitra text-white border-transparent',
  },
  trans_banjarbakula: {
    id: 'trans_banjarbakula', label: 'Banjarbakula', exploreLabel: 'Trans Banjarbakula',
    activeClass: 'bg-transit-trans-banjarbakula text-white border-transparent',
  },
  trans_sulsel: {
    id: 'trans_sulsel', label: 'Trans Sulsel', exploreLabel: 'Trans Sulsel',
    activeClass: 'bg-transit-trans-sulsel text-white border-transparent',
  },
  trans_manado: {
    id: 'trans_manado', label: 'Trans Manado', exploreLabel: 'Trans Manado',
    activeClass: 'bg-transit-trans-manado text-white border-transparent',
  },
  trans_palu: {
    id: 'trans_palu', label: 'Trans Palu', exploreLabel: 'Trans Palu',
    activeClass: 'bg-transit-trans-palu text-white border-transparent',
  },
});

const ROUTE_MODE_DISPLAY_ORDER: TransitMode[] = [
  'krl',
  'mrt',
  'lrt',
  'transjakarta',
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
];

export function getRouteModeOptions(availableModes?: readonly TransitMode[] | null) {
  const source: readonly TransitMode[] =
    Array.isArray(availableModes) && availableModes.length > 0
      ? availableModes
      : ROUTE_MODE_DISPLAY_ORDER;
  const allowed = new Set(source);
  const ordered = ROUTE_MODE_DISPLAY_ORDER.filter((m) => allowed.has(m));
  for (const m of source) {
    if (!ordered.includes(m) && MODE_UI_META[m]) ordered.push(m);
  }
  return ordered.map((m) => MODE_UI_META[m]);
}

export function getExploreModeFilters(availableModes?: readonly TransitMode[] | null) {
  return [
    { id: 'all', label: 'Semua' },
    ...getRouteModeOptions(availableModes).map((m) => ({
      id: m.id,
      label: m.exploreLabel,
    })),
  ];
}

export const MODE_FILTERS = Object.freeze([
  { id: 'all', label: 'Semua' },
  { id: 'krl', label: 'KRL' },
  { id: 'mrt', label: 'MRT' },
  { id: 'lrt', label: 'LRT' },
  { id: 'transjakarta', label: 'TransJakarta' },
  { id: 'bus_bodetabek', label: 'Bus Bodetabek' },
  { id: 'ka_lokal', label: 'KA Lokal' },
  { id: 'ka_bandara', label: 'KA Bandara' },
  { id: 'mjt', label: 'MJT' },
  { id: 'tmb', label: 'TMB' },
  { id: 'whoosh', label: 'Whoosh' },
  { id: 'trans_cirebon', label: 'Trans Cirebon' },
  { id: 'damri', label: 'DAMRI' },
  { id: 'suroboyo_bus', label: 'Suroboyo Bus' },
  { id: 'trans_jatim', label: 'Trans Jatim' },
  { id: 'trans_metro_dewata', label: 'Trans Metro Dewata' },
  { id: 'trans_sarbagita', label: 'Trans Sarbagita' },
  { id: 'kapal_feri', label: 'Kapal Feri' },
  { id: 'bus_antarkota', label: 'Bus Antarkota' },
  { id: 'trans_metro_pekanbaru', label: 'Trans Metro Pekanbaru' },
  { id: 'bacitra', label: 'Bacitra' },
  { id: 'trans_banjarbakula', label: 'Trans Banjarbakula' },
  { id: 'trans_sulsel', label: 'Trans Sulsel' },
  { id: 'trans_manado', label: 'Trans Manado' },
  { id: 'trans_palu', label: 'Trans Palu' },
]);

export const MODE_COLORS = Object.freeze({
  krl: '#D62828',
  krl_bogor: '#D62828',
  krl_cikarang: '#006BB3',
  krl_rangkasbitung: '#15803D',
  krl_tangerang: '#854D0E',
  krl_tanjung_priok: '#BE185D',
  krl_basoetta: '#2D2A70',
  mrt: '#0F766E',
  lrt_cibubur: '#C2410C',
  lrt_bekasi: '#6D28D9',
  lrt_jakarta: '#B45309',
  transjakarta: '#0055A5',
  bus_bodetabek: '#A21CAF',
  ka_lokal: '#1D4ED8',
  ka_bandara: '#0E7490',
  mjt: '#047857',
  tmb: '#075985',
  whoosh: '#9F1239',
  trans_cirebon: '#92400E',
  damri: '#1E3A8A',
  krl_diy: '#B91C1C',
  ka_yia: '#4338CA',
  trans_jogja: '#15803D',
  trans_semarang: '#BE123C',
  trans_jateng: '#115E59',
  batik_solo_trans: '#9A3412',
  trans_banyumas: '#7E22CE',
  suroboyo_bus: '#962E36',
  trans_jatim: '#365B12',
  trans_metro_dewata: '#6B2F73',
  trans_sarbagita: '#7A3B0A',
  kapal_feri: '#145A73',
  bus_antarkota: '#704519',
  trans_metro_pekanbaru: '#326451',
  bacitra: '#92400E',
  trans_banjarbakula: '#5B21B6',
  trans_sulsel: '#B45309',
  trans_manado: '#0369A1',
  trans_palu: '#15803D',
});

export function getModeAccent(mode: string) {
  if (mode === 'ka_bandara') return 'var(--color-transit-ka-bandara-accent)';
  if (mode === 'trans_metro_pekanbaru') return 'var(--color-transit-tmp-accent)';
  if (mode === 'suroboyo_bus') return 'var(--color-transit-suroboyo-bus-accent)';
  if (mode === 'trans_jatim') return 'var(--color-transit-trans-jatim-accent)';
  if (mode === 'trans_metro_dewata') return 'var(--color-transit-tmd-accent)';
  if (mode === 'trans_sarbagita') return 'var(--color-transit-sarbagita-accent)';
  if (mode === 'kapal_feri') return 'var(--color-transit-kapal-feri-accent)';
  if (mode === 'bus_antarkota') return 'var(--color-transit-bus-antarkota-accent)';
  if (mode === 'bacitra') return 'var(--color-transit-bacitra-accent)';
  if (mode === 'trans_banjarbakula') return 'var(--color-transit-trans-banjarbakula-accent)';
  if (mode === 'trans_sulsel') return 'var(--color-transit-trans-sulsel-accent)';
  if (mode === 'trans_manado') return 'var(--color-transit-trans-manado-accent)';
  if (mode === 'trans_palu') return 'var(--color-transit-trans-palu-accent)';
  return null;
}

export function formatRupiah(amount: number | string | null | undefined) {
  if (amount === null || amount === undefined || amount === '') {
    return 'Tarif belum tersedia';
  }
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    return 'Tarif belum tersedia';
  }
  return `Rp${num.toLocaleString('id-ID')}`;
}

export function formatTimeAgo(iso: string, nowMs = Date.now()) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour} jam lalu`;
}

export function formatExpiryRemaining(expiresIso: string, nowMs = Date.now()) {
  if (!expiresIso) return '';
  const diffMs = new Date(expiresIso).getTime() - nowMs;
  if (diffMs <= 0) return 'Segera kedaluwarsa';
  const diffMin = Math.ceil(diffMs / 60_000);
  if (diffMin < 60) return `Aktif ${diffMin} mnt lagi`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `Aktif ${hours} jam ${mins} mnt lagi` : `Aktif ${hours} jam lagi`;
}

export function isReportAging(report: Pick<Report, "created_at" | "category"> | null | undefined, nowMs = Date.now()) {
  if (!report?.created_at) return false;
  const ageMin = (nowMs - new Date(report.created_at).getTime()) / 60_000;
  if (report.category === 'disruption') {
    return ageMin >= 90;
  }
  return ageMin >= 35;
}

export function getShortModeBadge(mode?: string) {
  if (mode === 'krl') return 'KRL';
  if (mode === 'mrt') return 'MRT';
  if (mode === 'lrt') return 'LRT';
  if (mode === 'bus_bodetabek') return 'Bus Bodetabek';
  if (mode === 'ka_lokal') return 'KA Lokal';
  if (mode === 'ka_bandara') return 'KA Bandara';
  if (mode === 'mjt') return 'MJT';
  if (mode === 'tmb') return 'TMB';
  if (mode === 'whoosh') return 'Whoosh';
  if (mode === 'trans_cirebon') return 'Trans Cirebon';
  if (mode === 'damri') return 'DAMRI';
  if (mode === 'krl_diy') return 'KRL DIY';
  if (mode === 'ka_yia') return 'KA YIA';
  if (mode === 'trans_jogja') return 'Trans Jogja';
  if (mode === 'trans_semarang') return 'Trans Semarang';
  if (mode === 'trans_jateng') return 'Trans Jateng';
  if (mode === 'batik_solo_trans') return 'Batik Solo';
  if (mode === 'trans_banyumas') return 'Trans Banyumas';
  if (isOneOf(mode, ['suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'])) return MODE_UI_META[mode].label;
  return mode === 'transjakarta' ? 'TJ' : 'Transportasi';
}

export function getStopColor(stop: Partial<Stop> | null | undefined) {
  if (!stop) return MODE_COLORS.transjakarta;
  const code = String(stop.code || '');
  if (stop.mode === 'bus_bodetabek') return MODE_COLORS.bus_bodetabek;
  if (stop.mode === 'ka_lokal') return MODE_COLORS.ka_lokal;
  if (stop.mode === 'ka_bandara') return MODE_COLORS.ka_bandara;
  if (stop.mode === 'mjt') return MODE_COLORS.mjt;
  if (stop.mode === 'tmb') return MODE_COLORS.tmb;
  if (stop.mode === 'whoosh') return MODE_COLORS.whoosh;
  if (stop.mode === 'trans_cirebon') return MODE_COLORS.trans_cirebon;
  if (stop.mode === 'damri') return MODE_COLORS.damri;
  if (stop.mode === 'krl_diy') return MODE_COLORS.krl_diy;
  if (stop.mode === 'ka_yia') return MODE_COLORS.ka_yia;
  if (stop.mode === 'trans_jogja') return MODE_COLORS.trans_jogja;
  if (stop.mode === 'trans_semarang') return MODE_COLORS.trans_semarang;
  if (stop.mode === 'trans_jateng') return MODE_COLORS.trans_jateng;
  if (stop.mode === 'batik_solo_trans') return MODE_COLORS.batik_solo_trans;
  if (stop.mode === 'trans_banyumas') return MODE_COLORS.trans_banyumas;
  if (isOneOf(stop.mode, ['suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'])) return MODE_COLORS[stop.mode];
  if (stop.mode === 'mrt') return MODE_COLORS.mrt;
  if (stop.mode === 'lrt') {
    if (stop.metadata?.operator === 'lrt_jakarta' || /^LJ\d+/i.test(code)) {
      return MODE_COLORS.lrt_jakarta;
    }
    if (stop.metadata?.line === 'bekasi' || /^BK\d+/i.test(code)) {
      return MODE_COLORS.lrt_bekasi;
    }
    return MODE_COLORS.lrt_cibubur;
  }
  if (stop.mode === 'krl') {
    if (stop.metadata?.line === 'basoetta' || /^A\d+/i.test(code)) return MODE_COLORS.krl_basoetta;
    if (stop.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(code)) return MODE_COLORS.krl_tanjung_priok;
    if (stop.metadata?.line === 'tangerang' || /^T\d+/i.test(code)) return MODE_COLORS.krl_tangerang;
    if (stop.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(code)) return MODE_COLORS.krl_rangkasbitung;
    if (stop.metadata?.line === 'cikarang' || /^C\d+/i.test(code)) return MODE_COLORS.krl_cikarang;
    return MODE_COLORS.krl_bogor;
  }
  return MODE_COLORS.transjakarta;
}

function pnLabel(region: string | null | undefined, pangandaran: string, fallback: string) {
  if (region === 'surabaya_raya') return 'Commuter Line Penataran';
  return region === 'bandung_raya' ? pangandaran : fallback;
}

export const BODETABEK_OPERATORS = {
  bus_tayo: 'Bus Tayo (Tangerang)',
  trans_depok: 'BisKita Trans Depok',
  trans_bekasi_patriot: 'BisKita Trans Bekasi Patriot',
  trans_beken: 'Trans Beken (Bekasi)',
  trans_wibawa_mukti: 'BisKita Trans Wibawa Mukti (Kab. Bekasi)',
  trans_pakuan: 'BisKita Trans Pakuan (Bogor)',
} as const;

export function getStopLineLabel(stop: Stop | null | undefined) {
  if (!stop) return '';
  const code = String(stop.code || '');
  if (stop.mode === 'bus_bodetabek') {
    const op = stop.metadata?.operator;
    if (op === 'bus_tayo' || /^TY\d+/i.test(code)) return BODETABEK_OPERATORS.bus_tayo;
    if (op === 'trans_depok' || /^TD\d+/i.test(code)) return BODETABEK_OPERATORS.trans_depok;
    if (op === 'trans_bekasi_patriot' || /^BK\d+/i.test(code)) return BODETABEK_OPERATORS.trans_bekasi_patriot;
    if (op === 'trans_beken' || /^TB\d+/i.test(code)) return BODETABEK_OPERATORS.trans_beken;
    if (op === 'trans_wibawa_mukti' || /^WB\d+/i.test(code)) {
      return BODETABEK_OPERATORS.trans_wibawa_mukti;
    }
    if (op === 'trans_pakuan' || /^TP\d+/i.test(code)) return BODETABEK_OPERATORS.trans_pakuan;
    return 'Bus Bodetabek';
  }
  if (stop.mode === 'ka_bandara') {
    return 'KA Bandara Kualanamu – Medan';
  }
  if (stop.mode === 'ka_lokal') {
    if (stop.metadata?.line === 'bandung_raya') {
      return 'Commuter Line Bandung Raya';
    }
    if (stop.metadata?.line === 'merak' || /^LM\d+/i.test(code)) {
      return 'Commuter Line Merak';
    }
    if (stop.metadata?.line === 'pangrango' || /^PG\d+/i.test(code)) {
      return 'KA Pangrango';
    }
    if (stop.metadata?.line === 'walahar' || /^LW\d+/i.test(code)) {
      return 'Commuter Line Walahar';
    }
    if (stop.metadata?.line === 'siliwangi' || /^SL\d+/i.test(code)) {
      return 'KA Siliwangi';
    }
    if (stop.metadata?.line === 'garut_purwakarta' || /^CG\d+/i.test(code)) {
      return 'Commuter Line Garut (Purwakarta–Padalarang)';
    }
    if (stop.metadata?.line === 'garut_east' || /^GR\d+/i.test(code)) {
      return 'Commuter Line Garut (Cicalengka–Garut)';
    }
    if (stop.metadata?.line === 'GJ' || /^GJ\d+/i.test(code)) {
      return 'KA Gunungjati / Cakrabuana (Pantura)';
    }
    if (stop.metadata?.line === 'PN' || /^PN\d+/i.test(code)) {
      return pnLabel(stop.region_code, 'KA Pangandaran (Priangan Timur)', 'KA Lokal / Antarkota');
    }
    if (stop.metadata?.line === 'LD' || /^LD\d+/i.test(code)) {
      return 'KA Lodaya (Bandung – Yogyakarta – Solo)';
    }
    if (stop.metadata?.line === 'FU' || /^FU\d+/i.test(code)) {
      return 'KA Fajar Utama Solo (Jakarta – Purwokerto – Solo)';
    }
    if (stop.metadata?.line === 'JM' || /^JM\d+/i.test(code)) {
      return 'KA Joglosemarkerto (Lingkar Jateng)';
    }
    if (stop.metadata?.line === 'KG' || /^KG\d+/i.test(code)) {
      return 'KA Kaligung (Pantura Jateng)';
    }
    if (stop.region_code === 'surabaya_raya') {
      if (stop.metadata?.line === 'SC' || /^SC\d+/i.test(code)) {
        return 'KA Sancaka (Yogyakarta – Surabaya Gubeng)';
      }
      if (stop.metadata?.line === 'AE' || /^AE\d+/i.test(code)) {
        return 'KA Ambarawa Ekspres (Semarang Poncol – Surabaya Pasarturi)';
      }
      if (stop.metadata?.line === 'PW' || /^PW\d+/i.test(code)) {
        return 'KA Probowangi (Surabaya Gubeng – Ketapang)';
      }
      if (stop.metadata?.line === 'JG' || /^JG\d+/i.test(code)) {
        return 'Commuter Line Jenggala (Surabaya Pasarturi – Mojokerto)';
      }
    }
    return 'KA Lokal / Antarkota';
  }
  if (stop.mode === 'mjt') {
    if (stop.metadata?.service === 'mjt_feeder' || /^FD\d+/i.test(code)) {
      return 'Feeder Metro Jabar Trans';
    }
    return 'Metro Jabar Trans';
  }
  if (stop.mode === 'tmb') {
    return 'Trans Metro Bandung (TMB)';
  }
  if (stop.mode === 'whoosh') {
    if (stop.metadata?.service === 'whoosh_feeder' || /^WF\d+/i.test(code)) {
      return 'KA Feeder Whoosh';
    }
    return 'Kereta Cepat Whoosh';
  }
  if (stop.mode === 'trans_cirebon') {
    return 'BRT Trans Cirebon';
  }
  if (stop.mode === 'damri') {
    if (
      stop.region_code === 'bandung_raya' &&
      (stop.metadata?.service === 'damri_bandara' || /^DM0[1-5]$/i.test(code))
    ) {
      return 'DAMRI Bandara Kertajati';
    }
    if (
      stop.metadata?.service === 'damri_regional' ||
      (stop.region_code === 'bandung_raya' && /^DM0[6-9]$/i.test(code))
    ) {
      return stop.region_code === 'bandung_raya'
        ? 'DAMRI Regional Jawa Barat'
        : 'DAMRI Regional';
    }
    return 'DAMRI';
  }
  if (stop.mode === 'krl_diy') {
    return 'KRL Yogyakarta–Palur';
  }
  if (stop.mode === 'ka_yia') {
    return 'KA Bandara YIA';
  }
  if (stop.mode === 'trans_jogja') {
    return 'Trans Jogja';
  }
  if (stop.mode === 'trans_semarang') {
    return 'Trans Semarang';
  }
  if (stop.mode === 'trans_jateng') {
    return 'BRT Trans Jateng';
  }
  if (stop.mode === 'batik_solo_trans') {
    return 'Batik Solo Trans (BST)';
  }
  if (stop.mode === 'trans_banyumas') {
    return 'Trans Banyumas';
  }
  if (['suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'].includes(stop.mode)) {
    return MODE_UI_META[stop.mode].label;
  }
  if (stop.mode === 'mrt') {
    return 'MRT Jakarta (Utara–Selatan)';
  }
  if (stop.mode === 'lrt') {
    if (stop.metadata?.operator === 'lrt_jakarta' || /^LJ\d+/i.test(code)) {
      return 'LRT Jakarta';
    }
    if (stop.metadata?.line === 'bekasi' || /^BK\d+/i.test(code)) {
      return 'LRT Jabodebek (Bekasi Line)';
    }
    if (stop.metadata?.line === 'cibubur' || /^CB\d+/i.test(code)) {
      return 'LRT Jabodebek (Cibubur Line)';
    }
    return 'LRT Jabodebek (Cibubur & Bekasi)';
  }
  if (stop.mode === 'krl') {
    if (stop.metadata?.line === 'basoetta' || /^A\d+/i.test(code)) {
      return 'KA Bandara Soekarno-Hatta';
    }
    if (stop.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(code)) {
      return 'KRL Tanjung Priok Line';
    }
    if (code === 'B01') return 'KRL Bogor & Tanjung Priok';
    if (code === 'C07') return 'KRL Cikarang & Tanjung Priok';
    if (stop.metadata?.line === 'tangerang' || /^T\d+/i.test(code)) {
      return 'KRL Tangerang Line';
    }
    if (code === 'C09') return 'KRL Cikarang, Tangerang & KA Bandara';
    if (stop.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(code)) {
      return 'KRL Rangkasbitung Line';
    }
    if (code === 'C10') return 'KRL Cikarang & Rangkasbitung';
    if (stop.metadata?.line === 'cikarang' || /^C\d+/i.test(code)) {
      return 'KRL Cikarang Line';
    }
    if (code === 'B09') return 'KRL Bogor, Cikarang & KA Bandara';
    if (stop.metadata?.branch === 'nambo' || /^B\d+N$/i.test(code)) {
      return 'KRL Bogor Line (Cabang Nambo)';
    }
    return 'KRL Bogor Line';
  }
  return 'TransJakarta';
}

export function getStopPopupModeLabel(stop: Stop | null | undefined) {
  if (!stop) return 'TRANSJAKARTA';
  const code = String(stop.code || '');
  if (stop.mode === 'bus_bodetabek') {
    const op = stop.metadata?.operator;
    if (op === 'bus_tayo' || /^TY\d+/i.test(code)) return 'BUS TAYO';
    if (op === 'trans_depok' || /^TD\d+/i.test(code)) return 'TRANS DEPOK';
    if (op === 'trans_bekasi_patriot' || /^BK\d+/i.test(code)) return 'TRANS BEKASI';
    if (op === 'trans_beken' || /^TB\d+/i.test(code)) return 'TRANS BEKEN';
    if (op === 'trans_wibawa_mukti' || /^WB\d+/i.test(code)) return 'TRANS WIBAWA MUKTI';
    if (op === 'trans_pakuan' || /^TP\d+/i.test(code)) return 'TRANS PAKUAN';
    return 'BUS BODETABEK';
  }
  if (stop.mode === 'ka_bandara') return 'KA BANDARA';
  if (stop.mode === 'ka_lokal') {
    if (stop.metadata?.line === 'merak' || /^LM\d+/i.test(code)) return 'COMMUTER LINE MERAK';
    if (stop.metadata?.line === 'pangrango' || /^PG\d+/i.test(code)) return 'KA PANGRANGO';
    if (stop.metadata?.line === 'walahar' || /^LW\d+/i.test(code)) return 'COMMUTER LINE WALAHAR';
    if (stop.metadata?.line === 'siliwangi' || /^SL\d+/i.test(code)) return 'KA SILIWANGI';
    if (stop.metadata?.line === 'garut_purwakarta' || /^CG\d+/i.test(code)) return 'COMMUTER LINE GARUT';
    if (stop.metadata?.line === 'garut_east' || /^GR\d+/i.test(code)) return 'COMMUTER LINE GARUT';
    if (stop.metadata?.line === 'GJ' || /^GJ\d+/i.test(code)) return 'KA GUNUNGJATI';
    if (stop.metadata?.line === 'PN' || /^PN\d+/i.test(code)) {
      return pnLabel(stop.region_code, 'KA Pangandaran', 'KA LOKAL').toUpperCase();
    }
    if (stop.metadata?.line === 'LD' || /^LD\d+/i.test(code)) return 'KA LODAYA';
    if (stop.metadata?.line === 'FU' || /^FU\d+/i.test(code)) return 'KA FAJAR UTAMA';
    if (stop.metadata?.line === 'JM' || /^JM\d+/i.test(code)) return 'KA JOGLOSEMARKERTO';
    if (stop.metadata?.line === 'KG' || /^KG\d+/i.test(code)) return 'KA KALIGUNG';
    if (stop.region_code === 'surabaya_raya') {
      if (stop.metadata?.line === 'SC' || /^SC\d+/i.test(code)) return 'KA SANCAKA';
      if (stop.metadata?.line === 'AE' || /^AE\d+/i.test(code)) return 'KA AMBARAWA EKSPRES';
      if (stop.metadata?.line === 'PW' || /^PW\d+/i.test(code)) return 'KA PROBOWANGI';
      if (stop.metadata?.line === 'JG' || /^JG\d+/i.test(code)) return 'COMMUTER LINE JENGGALA';
    }
    return 'KA LOKAL';
  }
  if (stop.mode === 'mjt') {
    if (stop.metadata?.service === 'mjt_feeder' || /^FD\d+/i.test(code)) return 'FEEDER MJT';
    return 'METRO JABAR TRANS';
  }
  if (stop.mode === 'tmb') return 'TRANS METRO BANDUNG';
  if (stop.mode === 'whoosh') {
    if (stop.metadata?.service === 'whoosh_feeder' || /^WF\d+/i.test(code)) {
      return 'KA FEEDER WHOOSH';
    }
    return 'WHOOSH';
  }
  if (stop.mode === 'trans_cirebon') return 'TRANS CIREBON';
  if (stop.mode === 'damri') {
    if (
      stop.region_code === 'bandung_raya' &&
      (stop.metadata?.service === 'damri_bandara' || /^DM0[1-5]$/i.test(code))
    ) {
      return 'DAMRI BANDARA';
    }
    if (
      stop.metadata?.service === 'damri_regional' ||
      (stop.region_code === 'bandung_raya' && /^DM0[6-9]$/i.test(code))
    ) {
      return 'DAMRI REGIONAL';
    }
    return 'DAMRI';
  }
  if (stop.mode === 'krl_diy') return 'KRL JOGJA–SOLO';
  if (stop.mode === 'ka_yia') return 'KA BANDARA YIA';
  if (stop.mode === 'trans_jogja') return 'TRANS JOGJA';
  if (stop.mode === 'trans_semarang') return 'TRANS SEMARANG';
  if (stop.mode === 'trans_jateng') return 'TRANS JATENG';
  if (stop.mode === 'batik_solo_trans') return 'BATIK SOLO TRANS';
  if (stop.mode === 'trans_banyumas') return 'TRANS BANYUMAS';
  if (['suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'].includes(stop.mode)) return MODE_UI_META[stop.mode].label.toUpperCase();
  if (stop.mode === 'mrt') return 'MRT JAKARTA';
  if (stop.mode === 'lrt') {
    if (stop.metadata?.operator === 'lrt_jakarta' || /^LJ\d+/i.test(code)) return 'LRT JAKARTA';
    if (stop.metadata?.line === 'bekasi' || /^BK\d+/i.test(code)) return 'LRT JABODEBEK (BEKASI)';
    if (stop.metadata?.line === 'cibubur' || /^CB\d+/i.test(code)) return 'LRT JABODEBEK (CIBUBUR)';
    return 'LRT JABODEBEK';
  }
  if (stop.mode === 'krl') {
    if (stop.metadata?.line === 'basoetta' || /^A\d+/i.test(code)) return 'KA BANDARA';
    if (stop.metadata?.line === 'tanjung_priok' || /^TP\d+/i.test(code)) return 'KRL TANJUNG PRIOK';
    if (stop.metadata?.line === 'tangerang' || /^T\d+/i.test(code)) return 'KRL TANGERANG';
    if (stop.metadata?.line === 'rangkasbitung' || /^R\d+/i.test(code)) return 'KRL RANGKASBITUNG';
    if (stop.metadata?.line === 'cikarang' || /^C\d+/i.test(code)) return 'KRL CIKARANG';
    if (stop.metadata?.branch === 'nambo' || /^B\d+N$/i.test(code)) return 'KRL BOGOR (NAMBO)';
    return 'KRL BOGOR';
  }
  return 'TRANSJAKARTA';
}

export function formatLegModeName(leg: RideLeg) {
  if (leg.mode === 'krl') {
    return leg.route_code === 'A' ? 'KA Bandara' : `KRL ${leg.route_code}`;
  }
  if (leg.mode === 'bus_bodetabek') {
    const code = String(leg.route_code || '').trim().toUpperCase();
    if (code.startsWith('TY-')) return `Bus Tayo ${code.slice(3)}`;
    if (code.startsWith('TD-')) return `Trans Depok ${code.slice(3)}`;
    if (code.startsWith('BK-')) return `Trans Bekasi ${code.slice(3)}`;
    if (code.startsWith('TB-')) return `Trans Beken ${code.slice(3)}`;
    if (code.startsWith('WB-')) return `Trans Wibawa Mukti ${code.slice(3)}`;
    if (code.startsWith('TP-')) return `Trans Pakuan ${code.slice(3)}`;
    return `Bus Bodetabek ${code}`.trim();
  }
  if (leg.mode === 'ka_bandara') return leg.route_name || 'KA Bandara';
  if (leg.mode === 'ka_lokal') {
    if (leg.trip_code && leg.route_name) return leg.route_name;
    const code = String(leg.route_code || '').trim().toUpperCase();
    if (code === 'LM') return 'Commuter Line Merak';
    if (code === 'PG') return 'KA Pangrango';
    if (code === 'LW') return 'Commuter Line Walahar';
    if (code === 'SL') return 'KA Siliwangi';
    if (code === 'CG') return 'Commuter Line Garut (Purwakarta–Padalarang)';
    if (code === 'GR') return 'Commuter Line Garut (Cicalengka–Garut)';
    if (code === 'GJ') return 'KA Gunungjati / Cakrabuana';
    if (code === 'PN') return pnLabel(leg.region_code, 'KA Pangandaran', leg.route_name);
    if (code === 'LD') return 'KA Lodaya';
    if (code === 'FU') return 'KA Fajar Utama Solo';
    if (code === 'JM') return 'KA Joglosemarkerto';
    if (code === 'KG') return 'KA Kaligung';
    return 'Commuter Line';
  }
  if (leg.mode === 'mjt') {
    const code = String(leg.route_code || '').trim().toUpperCase();
    if (/^FD\d+/i.test(code)) return `Feeder MJT ${code}`;
    return `MJT ${leg.route_code || ''}`.trim();
  }
  if (leg.mode === 'tmb') {
    const code = String(leg.route_code || '').trim().toUpperCase().replace(/^TMB-?/i, '');
    return code ? `TMB ${code}` : 'TMB';
  }
  if (leg.mode === 'whoosh') {
    const code = String(leg.route_code || '').trim().toUpperCase();
    return code === 'WF' ? 'KA Feeder Whoosh' : 'Whoosh';
  }
  if (leg.mode === 'trans_cirebon') return `Trans Cirebon ${leg.route_code || ''}`.trim();
  if (leg.mode === 'damri') return `DAMRI ${leg.route_code || ''}`.trim();
  if (leg.mode === 'krl_diy') return 'KRL Jogja–Palur';
  if (leg.mode === 'ka_yia') return 'KA Bandara YIA';
  if (leg.mode === 'trans_jogja') return `Trans Jogja ${leg.route_code || ''}`.trim();
  if (leg.mode === 'trans_semarang') {
    const code = String(leg.route_code || '').trim().toUpperCase().replace(/^TS-?/i, '');
    return code ? `Trans Semarang ${code}` : 'Trans Semarang';
  }
  if (leg.mode === 'trans_jateng') {
    const code = String(leg.route_code || '').trim().toUpperCase().replace(/^TJG-?/i, '');
    return code ? `Trans Jateng ${code}` : 'Trans Jateng';
  }
  if (leg.mode === 'batik_solo_trans') {
    const code = String(leg.route_code || '').trim().toUpperCase().replace(/^BST-?/i, '');
    return code ? `BST ${code}` : 'Batik Solo Trans';
  }
  if (leg.mode === 'trans_banyumas') {
    const code = String(leg.route_code || '').trim().toUpperCase().replace(/^TBM-?/i, '');
    return code ? `Trans Banyumas ${code}` : 'Trans Banyumas';
  }
  if (leg.mode === 'trans_metro_pekanbaru') return leg.route_name || 'Trans Metro Pekanbaru';
  if (['suroboyo_bus', 'trans_jatim', 'trans_metro_dewata', 'trans_sarbagita', 'kapal_feri', 'bus_antarkota', 'trans_metro_pekanbaru', 'bacitra', 'trans_banjarbakula', 'trans_sulsel', 'trans_manado', 'trans_palu'].includes(leg.mode)) {
    const label = MODE_UI_META[leg.mode].label;
    const code = String(leg.route_code || '').replace(/^(SB|TJ|BTR|BBK)-/, '');
    return code ? `${label} ${code}` : label;
  }
  if (leg.mode === 'mrt') return 'MRT Jakarta';
  if (leg.mode === 'lrt') {
    if (leg.route_code === 'CB') return 'LRT Cibubur';
    if (leg.route_code === 'BK') return 'LRT Bekasi';
    if (leg.route_code === 'LJ') return 'LRT Jakarta';
    return `LRT ${leg.route_code || ''}`.trim();
  }
  return `TJ ${leg.route_code}`;
}

export function buildModeChain(legs?: RouteLeg[] | null) {
  const rides = (legs || []).filter((l) => l.type === 'ride');
  if (rides.length === 0) return 'Jalan kaki';
  return rides.map(formatLegModeName).join(' → ');
}
