import { lookup } from '@transit/shared';
import { formatMinuteOfDayWib, getWibParts, type ServiceEvaluationResult } from '../../../utils/wibTime.js';
import type { DepartInfo, NetworkRoute, PathStep, RideLeg, RouteLeg } from '../types.js';

const ASSUMED_HOURS_WARNING =
  'Sebagian layanan memakai jam perkiraan — cek aplikasi operator sebelum berangkat.';

export const TJ_TRANSIT_UNCERTAIN_WARNING =
  'Tarif transit TransJakarta perkiraan; cek aturan tap-out di halte';

export const NATARU_RP1_PROMO_DATES: ReadonlySet<string> = new Set([
  '2026-12-24',
  '2026-12-25',
  '2026-12-31',
  '2027-01-01',
]);

export const NATARU_RP1_PROMO_WARNING =
  'Promo tarif khusus Rp1 Pemprov DKI Jakarta berlaku pada 24–25 Des 2026 & 31 Des 2026–1 Jan 2027 (00.00–23.59 WIB) untuk layanan berbayar Transjakarta, MRT Jakarta, dan LRT Jakarta (Mikrotrans tetap Rp0; tap-in/tap-out wajib). Total tarif perencana rute tidak memperhitungkan promo ini.';

export const TJ_2027_TARIFF_UNAVAILABLE_WARNING =
  'Tarif reguler Transjakarta & Transjabodetabek mulai 1 Jan 2027 belum tersedia karena nominal penyesuaian resmi Pemprov DKI Jakarta belum ditetapkan.';

export const TJ_2027_PAGI_UNCERTAIN_WARNING =
  'Tarif pagi Transjakarta Rp2.000 (05.00–07.00 WIB) mulai 1 Jan 2027 bersifat perkiraan; kebijakan tarif pagi setelah penyesuaian tarif 2027 Pemprov DKI Jakarta belum dikonfirmasi resmi.';

export const TJ_2027_PERGUB31_INTEGRATION_WARNING =
  'Tarif integrasi intramoda 3 jam Transjakarta Pergub DKI No. 31/2026 (berlaku 2 Jan 2027) bersifat perkiraan; perhitungan batas waktu, pindah moda, masuk ulang, dan lintas tengah malam mengikuti aturan tap-in/tap-out resmi dengan kartu yang sama.';

function isFreeTransJakartaServiceLeg(leg: RideLeg, prevRideLeg: RideLeg | null): boolean {
  if (leg.mode !== 'transjakarta') return false;
  const code = String(leg.route_code || '').trim().toUpperCase();
  if (/^JAK\d|^MIKRO/i.test(code) || /mikrotrans/i.test(leg.route_name || '')) return true;
  // A standalone Rp0 Transjakarta leg (not a free internal transfer from a prior paid TJ leg) is a free service.
  return leg.est_fare_idr === 0 && prevRideLeg?.mode !== 'transjakarta';
}

function isJakartaNataruRp1EligibleLeg(leg: RideLeg, prevRideLeg: RideLeg | null): boolean {
  if (leg.region_code && leg.region_code !== 'jabodetabek') return false;
  if (leg.mode === 'transjakarta') return !isFreeTransJakartaServiceLeg(leg, prevRideLeg);
  if (leg.mode === 'mrt') return true;
  return leg.mode === 'lrt' && String(leg.route_code || '').trim().toUpperCase() === 'LJ';
}

export const AIRPORT_INTERCHANGE_UNCERTAIN_WARNING =
  'Waktu pindah antara kereta dan DAMRI di bandara hanya perkiraan. Jarak jalan kaki belum terukur. Siapkan waktu tambahan.';

export const GENERIC_TRANSFER_UNCERTAIN_WARNING =
  'Waktu dan jarak pindah di titik transit ini hanya perkiraan. Siapkan waktu tambahan.';

const RAIL_MODES = new Set(['krl', 'ka_lokal', 'ka_bandara', 'ka_yia', 'krl_diy', 'mrt', 'lrt', 'whoosh']);

function isAirportRailDamriTransfer(legs: RouteLeg[], index: number): boolean {
  const leg = legs[index];
  if (!leg || leg.type !== 'transfer') return false;
  const prev = legs[index - 1];
  const next = legs[index + 1];
  const prevMode = prev?.type === 'ride' ? prev.mode : null;
  const nextMode = next?.type === 'ride' ? next.mode : null;
  if (prevMode && nextMode) {
    return (prevMode === 'damri' && RAIL_MODES.has(nextMode)) ||
      (nextMode === 'damri' && RAIL_MODES.has(prevMode));
  }
  const singleMode = prevMode || nextMode;
  if (!singleMode || (singleMode !== 'damri' && !RAIL_MODES.has(singleMode))) return false;
  const stopText = `${leg.from_stop?.name || ''} ${leg.to_stop?.name || ''}`;
  return /bandara|damri/i.test(stopText);
}

const SCHEDULED_RAIL_WARNINGS = Object.freeze({
  LM: 'Jadwal terbatas (~7 perjalanan PP/hari, 05:05–23:10 WIB) — cek jadwal pasti & pesan tiket di Access by KAI.',
  PG: 'Jadwal terbatas (~4 perjalanan PP/hari, 05:10–21:40 WIB; tarif Ekonomi mulai Rp45.000 / Eksekutif lebih tinggi) — cek jadwal & kelas di Access by KAI.',
  LW: 'Jadwal terbatas (~5 perjalanan PP/hari, 05:05–20:20 WIB) — cek jadwal pasti & pesan tiket di Access by KAI.',
  SL: 'Jadwal terbatas (~3 perjalanan PP/hari, 05:15–21:45 WIB; tarif zona PSO Rp2.000–Rp5.000) — cek jadwal pasti & pesan tiket di Access by KAI.',
  CG: 'Jadwal terbatas (~2–3 perjalanan PP/hari, 04:25–22:15 WIB; tarif acuan Rp7.000–Rp8.000) — cek jadwal pasti & pesan tiket di Access by KAI.',
  GR: 'Jadwal terbatas (~2–3 perjalanan PP/hari, 05:35–22:15 WIB; tarif acuan Rp6.000, kisaran Rp6.000–Rp14.000 tergantung relasi) — cek jadwal pasti & pesan tiket di Access by KAI.',
  GJ: 'KA Gunungjati / Cakrabuana (~4–5 perjalanan PP/hari, 05:40–22:00 WIB; tarif acuan Ekonomi mulai Rp150.000) — cek kelas, jadwal pasti, & pesan tiket di Access by KAI.',
  'bandung_raya/PN': 'KA Pangandaran (09:00–22:30 WIB; tarif acuan Ekonomi ruas Bandung–Banjar mulai Rp100.000) — cek kelas, jadwal pasti, & pesan tiket di Access by KAI.',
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

function formatEstimatedHeadwayWarning(
  leg: RideLeg,
  serviceEval: ServiceEvaluationResult
): string | null {
  if (!serviceEval.headwayEstimated) return null;
  const hw = Math.round(serviceEval.headwayMinutes);
  const startLabel =
    typeof serviceEval.windowStartMinute === 'number'
      ? formatMinuteOfDayWib(serviceEval.windowStartMinute)
      : null;
  const endLabel =
    typeof serviceEval.windowEndMinute === 'number'
      ? formatMinuteOfDayWib(serviceEval.windowEndMinute, { formatEndBoundary: true })
      : null;
  const zoneLabel = serviceEval.windowZoneLabel || 'WIB';
  const hoursPart =
    startLabel && endLabel ? `; jam operasional ${startLabel}–${endLabel} ${zoneLabel}` : '';
  const isSpeedboat = leg.mode === 'kapal_feri' && /speedboat/i.test(leg.route_name);
  const suffix = isSpeedboat ? ' — konfirmasi jadwal speedboat di pelabuhan.' : '.';
  return `Interval keberangkatan ~${hw} menit merupakan estimasi${hoursPart}${suffix}`;
}

export interface CollectRouteWarningsOptions {
  tjTransitFareUncertain?: boolean;
  routesById?: Map<number, NetworkRoute>;
  pathEdges?: PathStep[];
  departInfo?: DepartInfo | null;
}

/**
 * Collects deduplicated service-hour warnings, assumed-hours status, database-driven
 * route/window/transfer notices, and optional TransJakarta transit fare uncertainty notice.
 */
export function collectRouteWarnings(
  legs: RouteLeg[],
  { tjTransitFareUncertain = false, routesById, pathEdges, departInfo }: CollectRouteWarningsOptions = {}
) {
  const warnings: string[] = [];
  const seenWarnings = new Set<string>();
  const pushWarning = (msg: string | null | undefined) => {
    if (msg && !seenWarnings.has(msg)) {
      seenWarnings.add(msg);
      warnings.push(msg);
    }
  };

  // Pre-index applicable window evaluations and uncertain transfer edges from pathSteps.
  const uncertainTransferPairs = new Set<string>();
  const evalsByRouteId = new Map<number, ServiceEvaluationResult[]>();
  if (pathEdges) {
    for (const step of pathEdges) {
      if (step.edge.kind === 'transfer' && step.edge.transferUncertain === true) {
        uncertainTransferPairs.add(`${step.fromStopId}:${step.edge.toStopId}`);
      } else if (step.edge.kind === 'ride' && step.serviceEval?.headwayEstimated) {
        const list = evalsByRouteId.get(step.edge.routeId);
        if (list) list.push(step.serviceEval);
        else evalsByRouteId.set(step.edge.routeId, [step.serviceEval]);
      }
    }
  }

  let hasAssumedHours = false;
  let elapsedMinutes = 0;
  let prevRideLeg: RideLeg | null = null;
  let seenTj2027Leg = false;
  for (let legIdx = 0; legIdx < legs.length; legIdx++) {
    const leg = legs[legIdx];
    if (leg.type === 'transfer') {
      elapsedMinutes += Number(leg.est_minutes) || 0;
      let isUncertain = leg.transfer_uncertain === true;
      if (!isUncertain && uncertainTransferPairs.size > 0 && Array.isArray(leg.stops)) {
        for (let i = 1; i < leg.stops.length; i++) {
          if (uncertainTransferPairs.has(`${leg.stops[i - 1].id}:${leg.stops[i].id}`)) {
            isUncertain = true;
            break;
          }
        }
      }
      if (isUncertain) {
        pushWarning(
          isAirportRailDamriTransfer(legs, legIdx)
            ? AIRPORT_INTERCHANGE_UNCERTAIN_WARNING
            : GENERIC_TRANSFER_UNCERTAIN_WARNING
        );
      }
      continue;
    }
    const routeCode = String(leg.route_code || '').trim().toUpperCase();
    const dbServiceWarning = routesById?.get(leg.route_id)?.service_warning?.trim() || null;
    const scheduledNotice =
      leg.mode === 'ka_lokal'
        ? dbServiceWarning || lookup(SCHEDULED_RAIL_WARNINGS, routeCode === 'PN' ? `${leg.region_code}/PN` : routeCode) || null
        : leg.mode === 'whoosh'
          ? dbServiceWarning || lookup(WHOOSH_WARNINGS, routeCode) || null
          : leg.mode === 'damri'
            ? dbServiceWarning || DAMRI_DEFAULT_WARNING
            : dbServiceWarning;
    if (scheduledNotice && !leg.service_warning) {
      leg.service_warning = scheduledNotice;
    }
    if (leg.service_warning) {
      pushWarning(`${leg.route_name}: ${leg.service_warning}`);
    }
    if (scheduledNotice && leg.service_warning !== scheduledNotice) {
      pushWarning(`${leg.route_name}: ${scheduledNotice}`);
    }
    const matchedEvals = evalsByRouteId.get(leg.route_id);
    if (matchedEvals) {
      for (const serviceEval of matchedEvals) {
        const headwayNotice = formatEstimatedHeadwayWarning(leg, serviceEval);
        if (headwayNotice) {
          pushWarning(`${leg.route_name}: ${headwayNotice}`);
        }
      }
    }
    if (leg.hours_assumed) {
      hasAssumedHours = true;
    }
    if (leg.mode === 'trans_manado') {
      pushWarning('Tarif Trans Manado dan integrasi 90 menit merupakan estimasi; acuan waktu naik digunakan karena aturan pembayaran resmi belum terverifikasi. Konfirmasi ke operator.');
    }
    if (departInfo?.date) {
      const boardingDate = new Date(departInfo.date.getTime() + Math.round(elapsedMinutes * 60_000));
      const legWib = getWibParts(boardingDate);
      const legWibDate = legWib.isoDate;
      if (isJakartaNataruRp1EligibleLeg(leg, prevRideLeg) && NATARU_RP1_PROMO_DATES.has(legWibDate)) {
        pushWarning(NATARU_RP1_PROMO_WARNING);
      }
      if (
        leg.mode === 'transjakarta' &&
        (!leg.region_code || leg.region_code === 'jabodetabek') &&
        legWibDate >= '2027-01-01'
      ) {
        if (leg.est_fare_idr === null) {
          pushWarning(TJ_2027_TARIFF_UNAVAILABLE_WARNING);
        } else if (leg.est_fare_idr === 2000 && legWib.hour >= 5 && legWib.hour < 7) {
          pushWarning(TJ_2027_PAGI_UNCERTAIN_WARNING);
        } else if (legWibDate >= '2027-01-02') {
          if (seenTj2027Leg || /^P\d+/i.test(String(leg.route_code || '').trim())) {
            pushWarning(TJ_2027_PERGUB31_INTEGRATION_WARNING);
          }
          seenTj2027Leg = true;
        }
      }
    }
    prevRideLeg = leg;
    elapsedMinutes += (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
  }
  if (hasAssumedHours) {
    pushWarning(ASSUMED_HOURS_WARNING);
  }
  if (tjTransitFareUncertain) {
    pushWarning(TJ_TRANSIT_UNCERTAIN_WARNING);
  }

  return { warnings, hasAssumedHours };
}
