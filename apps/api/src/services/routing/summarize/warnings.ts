import { lookup } from '@transit/shared';
import { formatMinuteOfDayWib, type ServiceEvaluationResult } from '../../../utils/wibTime.js';
import type { NetworkRoute, PathStep, RideLeg, RouteLeg } from '../types.js';

const ASSUMED_HOURS_WARNING =
  'Sebagian layanan memakai jam perkiraan — cek aplikasi operator sebelum berangkat.';

export const TJ_TRANSIT_UNCERTAIN_WARNING =
  'Tarif transit TransJakarta perkiraan; cek aturan tap-out di halte';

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
}

/**
 * Collects deduplicated service-hour warnings, assumed-hours status, database-driven
 * route/window/transfer notices, and optional TransJakarta transit fare uncertainty notice.
 */
export function collectRouteWarnings(
  legs: RouteLeg[],
  { tjTransitFareUncertain = false, routesById, pathEdges }: CollectRouteWarningsOptions = {}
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
  for (let legIdx = 0; legIdx < legs.length; legIdx++) {
    const leg = legs[legIdx];
    if (leg.type === 'transfer') {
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
  }
  if (hasAssumedHours) {
    pushWarning(ASSUMED_HOURS_WARNING);
  }
  if (tjTransitFareUncertain) {
    pushWarning(TJ_TRANSIT_UNCERTAIN_WARNING);
  }

  return { warnings, hasAssumedHours };
}
