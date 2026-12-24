import type { NetworkData, DepartInfo } from './types.js';
import { DEFAULT_SERVICE_HOURS, env } from '../../config/env.js';
import { evaluateRouteService, getZoneParts, zoneOffsetMinutes } from '../../utils/wibTime.js';
import { regionTimeZone } from '../region.service.js';
import { runDijkstra } from './pathfinder.js';

function addDaysIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yr = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const da = String(dt.getUTCDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

/**
 * When no routes operate at `departInfo`, compute the next time the
 * physical route becomes available (based on official route_service_windows).
 */
export function findNextServiceInfo(fromStopId: number, toStopId: number, network: NetworkData, allowedModes: Set<string> | null, departInfo: DepartInfo) {
  const originNotice = network.stopsById.get(fromStopId)?.metadata.routing_origin_unavailable_reason;
  if (typeof originNotice === 'string' && originNotice.trim()) {
    return { service_notice: originNotice, next_service_at: null, next_service_depart_at: null };
  }
  for (const stopId of [fromStopId, toStopId]) {
    const notice = network.stopsById.get(stopId)?.metadata.routing_unavailable_reason;
    if (typeof notice === 'string' && notice.trim()) {
      return { service_notice: notice, next_service_at: null, next_service_depart_at: null };
    }
  }
  const timeZone = departInfo.timeZone || 'Asia/Jakarta';
  const zoneLabel = departInfo.zoneLabel || 'WIB';
  const unconstrained = runDijkstra(fromStopId, toStopId, network, new Map(), {
    allowedModes,
    departInfo,
    enforceServiceHours: false,
  });
  if (!unconstrained) {
    return { service_notice: null, next_service_at: null, next_service_depart_at: null };
  }

  const scheduled = unconstrained.find((step) => step.edge.tripCode);
  if (scheduled && scheduled.edge.kind === 'ride') {
    const scheduledRoute = network.routesById.get(scheduled.edge.routeId);
    const scheduleZone = scheduledRoute?.timezone ?? regionTimeZone(scheduledRoute?.region_code);
    const offset = `+${String(zoneOffsetMinutes(scheduleZone) / 60).padStart(2, '0')}:00`;
    const baseMs = departInfo.date.getTime();
    const lastSearchDate = getZoneParts(new Date(baseMs + 7 * 86_400_000), timeZone).isoDate;
    for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
      const candidate = getZoneParts(new Date(baseMs + dayOffset * 24 * 60 * 60 * 1000), timeZone);
      const serviceDate = candidate;
      const serviceStart = new Date(`${serviceDate.isoDate}T00:00:00${offset}`);
      const nextPath = runDijkstra(fromStopId, toStopId, network, new Map(), {
        allowedModes,
        departInfo: { ...getZoneParts(serviceStart, timeZone), date: serviceStart },
      });
      const firstScheduledStep = nextPath?.find((step) => step.edge.tripCode);
      if (nextPath && firstScheduledStep && firstScheduledStep.edge.kind === 'ride' && typeof firstScheduledStep.edge.departure === 'number') {
        const boardingMinutes = nextPath.slice(0, nextPath.indexOf(firstScheduledStep))
          .reduce((minutes, step) => minutes + step.waitMin + step.edge.minutes, firstScheduledStep.waitMin);
        const boardDate = getZoneParts(
          new Date(serviceStart.getTime() + boardingMinutes * 60_000),
          timeZone
        );
        if (boardDate.isoDate > lastSearchDate) continue;
        const hhmm = boardDate.hhmm;
        const mode = network.routesById.get(firstScheduledStep.edge.routeId)?.mode;
        const vehicle = mode === 'kapal_feri' ? 'feri'
          : ['krl', 'ka_lokal', 'ka_bandara', 'ka_yia', 'krl_diy', 'whoosh', 'mrt', 'lrt'].includes(mode || '') ? 'kereta' : 'bus';
        return {
          service_notice: firstScheduledStep.edge.departureEstimated
            ? `Perkiraan perjalanan ${vehicle} berikutnya menurut katalog operator ${boardDate.isoDate} pukul ${hhmm} ${zoneLabel}; konfirmasi keberangkatan, bukan jaminan boarding.`
            : `Perjalanan ${vehicle} berikutnya tersedia ${boardDate.isoDate} pukul ${hhmm} ${zoneLabel} (cek jadwal operator).`,
          next_service_at: hhmm,
          next_service_depart_at: boardDate.isoWib,
        };
      }
    }
    return { service_notice: `Tidak ada keberangkatan terjadwal yang terkonfirmasi dalam 7 hari berikutnya (${zoneLabel}); cek jadwal operator.`, next_service_at: null, next_service_depart_at: null };
  }

  const routeIds = [
    ...new Set(unconstrained.filter((s) => s.edge.kind === 'ride').map((s) => s.edge.routeId)),
  ];
  let latestOpeningAt: number | null = null;

  for (const rid of routeIds) {
    const windows = network.serviceWindowsByRouteId?.get(rid!) || [];
    if (windows.length === 0) continue;
    const route = network.routesById.get(rid!);
    const routeZone = route?.timezone ?? regionTimeZone(route?.region_code);
    const local = getZoneParts(departInfo.date, routeZone);
    const krlTol =
      env.serviceHours?.krlToleranceMin ?? DEFAULT_SERVICE_HOURS.krlToleranceMin;
    const toleranceMinutes = route?.mode === 'krl' ? krlTol : 0;
    const evalRes = evaluateRouteService(
      windows,
      { dayOfWeek: local.dayOfWeek, minuteOfDay: local.minuteOfDay },
      route?.avg_headway_minutes || 10,
      { toleranceMinutes }
    );
    if (!evalRes.operating && evalRes.nextServiceMinute !== null) {
      const offsetMinutes = zoneOffsetMinutes(routeZone);
      const openingAt = Date.parse(`${local.isoDate}T00:00:00Z`) - offsetMinutes * 60_000 + evalRes.nextServiceMinute * 60_000;
      if (latestOpeningAt === null || openingAt > latestOpeningAt) {
        latestOpeningAt = openingAt;
      }
    }
  }

  if (latestOpeningAt === null) {
    return {
      service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} ${zoneLabel} untuk rute ini. Coba pilih jam keberangkatan lain.`,
      next_service_at: null,
      next_service_depart_at: null,
    };
  }

  const nextOrigin = getZoneParts(new Date(latestOpeningAt), timeZone);
  const nextHhmm = nextOrigin.hhmm;
  const tomorrowIso = addDaysIsoDate(departInfo.isoDate, 1);
  const dayHint =
    nextOrigin.isoDate === departInfo.isoDate
      ? ''
      : nextOrigin.isoDate === tomorrowIso
        ? ' besok'
        : ` pada ${nextOrigin.isoDate}`;
  return {
    service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} ${zoneLabel}. Layanan pertama untuk rute ini tersedia sekitar ${nextHhmm} ${zoneLabel}${dayHint} (perkiraan, cek aplikasi operator).`,
    next_service_at: nextHhmm,
    next_service_depart_at: nextOrigin.isoWib,
  };
}
