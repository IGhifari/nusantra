import { lookup } from '@transit/shared';
import type { RouteLeg } from '../types.js';
const ASSUMED_HOURS_WARNING =
  'Sebagian layanan memakai jam perkiraan — cek aplikasi operator sebelum berangkat.';

export const TJ_TRANSIT_UNCERTAIN_WARNING =
  'Tarif transit TransJakarta perkiraan; cek aturan tap-out di halte';

export const AIRPORT_INTERCHANGE_UNCERTAIN_WARNING =
  'Waktu pindah antara kereta dan DAMRI di bandara hanya perkiraan. Jarak jalan kaki belum terukur. Siapkan waktu tambahan.';

const AIRPORT_RAIL_DAMRI_STOP_CODE_PAIRS: ReadonlyArray<readonly [string, string]> = Object.freeze([
  ['KNM', 'DMR-KNO'],
  ['BIM', 'DMR-BIM'],
]);

const AIRPORT_RAIL_DAMRI_STOP_NAME_PAIRS: ReadonlyArray<readonly [string, string]> = Object.freeze([
  ['Kualanamu', 'Bandara Internasional Kualanamu (DAMRI)'],
  ['Bandara Internasional Kualanamu', 'Bandara Internasional Kualanamu (DAMRI)'],
  ['Bandara Internasional Minangkabau', 'Bandara Internasional Minangkabau (DAMRI)'],
]);

// Routes whose operating window is strictly enforced (is_assumed=false) while headway remains an estimate.
const ESTIMATED_HEADWAY_WARNINGS: Readonly<Record<string, string>> = Object.freeze({
  'TKR-2A': 'Interval keberangkatan ~30 menit merupakan estimasi; jam operasional 06:00–18:00 WIB.',
  'TLP-TKG': 'Interval keberangkatan ~60 menit merupakan estimasi; jam operasional 04:30–21:00 WIB.',
  'SB-TRK-TJS': 'Interval keberangkatan ~30 menit merupakan estimasi; jam operasional 07:00–16:10 WITA — konfirmasi jadwal speedboat di pelabuhan.',
});

function matchesUnorderedPair(
  a: string,
  b: string,
  pairs: ReadonlyArray<readonly [string, string]>
): boolean {
  if (!a || !b) return false;
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

function isAirportRailDamriTransfer(
  leg: RouteLeg,
  before?: RouteLeg,
  after?: RouteLeg
): boolean {
  if (leg.type !== 'transfer') return false;
  const fromCode = String(leg.from_stop?.code || '').trim().toUpperCase();
  const toCode = String(leg.to_stop?.code || '').trim().toUpperCase();
  if (matchesUnorderedPair(fromCode, toCode, AIRPORT_RAIL_DAMRI_STOP_CODE_PAIRS)) {
    return true;
  }
  const fromName = String(leg.from_stop?.name || '').trim();
  const toName = String(leg.to_stop?.name || '').trim();
  if (matchesUnorderedPair(fromName, toName, AIRPORT_RAIL_DAMRI_STOP_NAME_PAIRS)) {
    return true;
  }
  if (before?.type === 'ride' && after?.type === 'ride') {
    const pair = [before.route_code, after.route_code];
    return (
      (pair.includes('SU-BA') && pair.includes('DM-KNO-PMF')) ||
      (pair.includes('SB-M') && pair.includes('DM-BIM-BKT'))
    );
  }
  return false;
}

const SCHEDULED_RAIL_WARNINGS = Object.freeze({
  LM: 'Jadwal terbatas (~7 perjalanan PP/hari, 05:05–23:10 WIB) — cek jadwal pasti & pesan tiket di Access by KAI.',
  PG: 'Jadwal terbatas (~4 perjalanan PP/hari, 05:10–21:40 WIB; tarif Ekonomi mulai Rp45.000 / Eksekutif lebih tinggi) — cek jadwal & kelas di Access by KAI.',
  LW: 'Jadwal terbatas (~5 perjalanan PP/hari, 05:05–20:20 WIB) — cek jadwal pasti & pesan tiket di Access by KAI.',
  SL: 'Jadwal terbatas (~3 perjalanan PP/hari, 05:15–21:45 WIB; tarif zona PSO Rp2.000–Rp5.000) — cek jadwal pasti & pesan tiket di Access by KAI.',
  CG: 'Jadwal terbatas (~2–3 perjalanan PP/hari, 04:25–22:15 WIB; tarif acuan Rp7.000–Rp8.000) — cek jadwal pasti & pesan tiket di Access by KAI.',
  GR: 'Jadwal terbatas (~2–3 perjalanan PP/hari, 05:35–22:15 WIB; tarif acuan Rp6.000, kisaran Rp6.000–Rp14.000 tergantung relasi) — cek jadwal pasti & pesan tiket di Access by KAI.',
  GJ: 'KA Gunungjati / Cakrabuana (~4–5 perjalanan PP/hari, 05:40–22:00 WIB; tarif acuan Ekonomi mulai Rp150.000) — cek kelas, jadwal pasti, & pesan tiket di Access by KAI.',
  PN: 'KA Pangandaran (09:00–22:30 WIB; tarif acuan Ekonomi ruas Bandung–Banjar mulai Rp100.000) — cek kelas, jadwal pasti, & pesan tiket di Access by KAI.',
  LD: 'KA Lodaya (2x PP/hari, 06:30–23:30 WIB; tarif acuan Ekonomi mulai Rp270.000) — cek kelas, jadwal pasti, & pesan tiket di Access by KAI.',
  FU: 'KA Fajar / Senja Utama Solo (2x PP/hari, 05:40–23:00 WIB; tarif acuan Ekonomi mulai Rp370.000) — cek kelas, jadwal pasti, & pesan tiket di Access by KAI.',
  JM: 'KA Joglosemarkerto (lingkar Jateng, 05:10–23:59 WIB; tarif acuan Ekonomi mulai Rp130.000) — cek relasi, kelas, jadwal pasti, & pesan tiket di Access by KAI.',
  KG: 'KA Kaligung (Pantura Jateng, 05:00–22:00 WIB; tarif acuan Ekonomi mulai Rp110.000) — cek relasi, kelas, jadwal pasti, & pesan tiket di Access by KAI.',
});

const WHOOSH_WARNINGS = Object.freeze({
  WH: 'Tarif dinamis Premium Economy (kisaran Rp150.000–Rp350.000 Halim–Bandung; pesan tiket di ticket.kcic.co.id / aplikasi Whoosh) — hadir minimal 30 mnt sebelum berangkat (gerbang boarding ditutup 5 mnt sebelum berangkat).',
  WF: 'Gratis (Rp0) khusus pemegang tiket Kereta Cepat Whoosh relasi Padalarang — sesuaikan jadwal keberangkatan KA Feeder di aplikasi Whoosh / Access by KAI.',
});

const DAMRI_DEFAULT_WARNING =
  'Layanan DAMRI: jadwal dan tarif dapat berubah — konfirmasi titik naik, keberangkatan, dan tiket di DAMRI Apps.';

const KERTAJATI_ROUTE_CODES = new Set(['DM-BDG', 'DM-CRB', 'DM-KNG', 'DM-IDM']);
const KERTAJATI_WARNING =
  'Layanan DAMRI Bandara Kertajati (03:00–21:00 WIB; tarif estimasi per rute) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.';

const DAMRI_WARNINGS = Object.freeze({
  'DM-KNO-PMF': 'Jarak bus KNO adalah estimasi garis lurus, bukan jarak jalan. Konfirmasi jadwal dan tarif di DAMRI Apps.',
  'DM-BIZAM': 'Hanya Pool Mataram → BIZAM (WITA). Keberangkatan katalog operator perlu dikonfirmasi; waktu tempuh ~40 menit dan tarif Rp35.000 merupakan estimasi, bukan jaminan boarding atau tiba tepat waktu. Titik peta mewakili fasilitas penumpang; jarak garis lurus dan garis skematis bukan jarak atau jalan sebenarnya.',
  'DM-BSH': 'DAMRI Bandara Sultan Hasanuddin–Pantai Losari (WITA): jam dan tarif perkiraan; konfirmasi keberangkatan di DAMRI Apps.',
  'DM-PRE': 'DAMRI Daya–Parepare (WITA): jadwal terbatas belum terverifikasi per perjalanan; konfirmasi keberangkatan dan tarif di DAMRI Apps.',
  'DM-PND':
    'Layanan DAMRI Stasiun Banjar – Pangandaran (05:00–19:00 WIB; tarif acuan Rp80.000) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.',
  'DM-SMD':
    'Layanan DAMRI Bandung (Leuwipanjang) – Sumedang (Ciakar) via Tol Cisumdawu (05:00–20:00 WIB; tarif acuan Rp40.000) — cek jadwal keberangkatan & pesan tiket resmi di DAMRI Apps.',
});

/**
 * Collects deduplicated service-hour warnings, assumed-hours status, scheduled local-rail
 * notices, and optional TransJakarta transit fare uncertainty notice from route legs.
 */
export function collectRouteWarnings(legs: RouteLeg[], { tjTransitFareUncertain = false } = {}) {
  const warnings: string[] = [];
  const seenWarnings = new Set();
  const pushWarning = (msg: string | null | undefined) => {
    if (msg && !seenWarnings.has(msg)) {
      seenWarnings.add(msg);
      warnings.push(msg);
    }
  };

  let hasAssumedHours = false;
  for (const [index, leg] of legs.entries()) {
    if (leg.type === 'transfer') {
      if (isAirportRailDamriTransfer(leg, legs[index - 1], legs[index + 1])) {
        pushWarning(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);
      }
      continue;
    }
    const routeCode = String(leg.route_code || '').trim().toUpperCase();
    const scheduledNotice =
      leg.mode === 'ka_lokal'
        ? lookup(SCHEDULED_RAIL_WARNINGS, routeCode) || null
        : leg.mode === 'whoosh'
          ? lookup(WHOOSH_WARNINGS, routeCode) || null
          : leg.mode === 'damri'
            ? lookup(DAMRI_WARNINGS, routeCode) || (leg.region_code === 'bandung_raya' && KERTAJATI_ROUTE_CODES.has(routeCode) ? KERTAJATI_WARNING : DAMRI_DEFAULT_WARNING)
            : null;
    if (scheduledNotice && !leg.service_warning) {
      leg.service_warning = scheduledNotice;
    }
    if (leg.service_warning) {
      pushWarning(`${leg.route_name}: ${leg.service_warning}`);
    }
    if (scheduledNotice && leg.service_warning !== scheduledNotice) {
      pushWarning(`${leg.route_name}: ${scheduledNotice}`);
    }
    const headwayNotice = lookup(ESTIMATED_HEADWAY_WARNINGS, routeCode);
    if (headwayNotice) {
      pushWarning(`${leg.route_name}: ${headwayNotice}`);
    }
    if (leg.hours_assumed) {
      hasAssumedHours = true;
    }
    if (leg.mode === 'trans_manado') {
      pushWarning('Tarif Trans Manado dan integrasi 90 menit merupakan estimasi; acuan waktu naik digunakan karena aturan pembayaran resmi belum terverifikasi. Konfirmasi ke operator.');
    }
  }
  if (hasAssumedHours) {
    pushWarning(ASSUMED_HOURS_WARNING);
  }
  if (tjTransitFareUncertain) {
    pushWarning(TJ_TRANSIT_UNCERTAIN_WARNING);
  }

  return { warnings, hasAssumedHours };
}
