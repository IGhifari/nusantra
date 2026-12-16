import type { NetworkData, DepartInfo } from './types.js';
import { DEFAULT_SERVICE_HOURS, env } from '../../config/env.js';
import { evaluateRouteService, formatMinuteOfDayWib, getZoneParts } from '../../utils/wibTime.js';
import { regionTimeZone } from '../region.service.js';
import { runDijkstra } from './pathfinder.js';

/**
 * When no routes operate at `departInfo`, compute the next time the
 * physical route becomes available (based on official route_service_windows).
 */
export function findNextServiceInfo(fromStopId: number, toStopId: number, network: NetworkData, allowedModes: Set<string> | null, departInfo: DepartInfo) {
  for (const stopId of [fromStopId, toStopId]) {
    const notice = network.stopsById.get(stopId)?.metadata.routing_unavailable_reason;
    if (typeof notice === 'string' && notice.trim()) {
      return { service_notice: notice, next_service_at: null };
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
    return { service_notice: null, next_service_at: null };
  }

  const scheduled = unconstrained.find((step) => step.edge.tripCode);
  if (scheduled) {
    const offset = timeZone === 'Asia/Makassar' ? '+08:00' : '+07:00';
    const baseMs = departInfo.date.getTime();
    for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
      const candidate = getZoneParts(new Date(baseMs + dayOffset * 24 * 60 * 60 * 1000), timeZone);
      const serviceDate = candidate.isoDate < scheduled.edge.validFrom!
        ? getZoneParts(new Date(`${scheduled.edge.validFrom!}T00:00:00${offset}`), timeZone)
        : candidate;
      const serviceStart = new Date(`${serviceDate.isoDate}T00:00:00${offset}`);
      const nextPath = runDijkstra(fromStopId, toStopId, network, new Map(), {
        allowedModes,
        departInfo: { ...serviceDate, date: serviceStart, minuteOfDay: 0 },
      });
      const firstTrainStep = nextPath?.find((step) => step.edge.tripCode);
      if (firstTrainStep) {
        const boardDate = getZoneParts(
          new Date(serviceStart.getTime() + firstTrainStep.waitMin * 60_000),
          timeZone
        );
        const hhmm = formatMinuteOfDayWib(firstTrainStep.edge.departure!);
        return {
          service_notice: `Perjalanan kereta berikutnya tersedia ${boardDate.isoDate} pukul ${hhmm} ${zoneLabel} (cek jadwal operator).`,
          next_service_at: hhmm,
        };
      }
      if (serviceDate.isoDate !== candidate.isoDate) break;
    }
  }

  const routeIds = [
    ...new Set(unconstrained.filter((s) => s.edge.kind === 'ride').map((s) => s.edge.routeId)),
  ];
  let latestOpeningAt: number | null = null;

  for (const rid of routeIds) {
    const windows = network.serviceWindowsByRouteId?.get(rid!) || [];
    if (windows.length === 0) continue;
    const route = network.routesById.get(rid!);
    const routeZone = regionTimeZone((route?.region_code));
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
      const offsetMinutes = routeZone === 'Asia/Makassar' ? 480 : 420;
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
    };
  }

  const nextOrigin = getZoneParts(new Date(latestOpeningAt), timeZone);
  const nextHhmm = nextOrigin.hhmm;
  const isNextDay = nextOrigin.isoDate > departInfo.isoDate;
  const dayHint = isNextDay ? ' besok' : '';
  return {
    service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} ${zoneLabel}. Layanan pertama untuk rute ini tersedia sekitar ${nextHhmm} ${zoneLabel}${dayHint} (perkiraan, cek aplikasi operator).`,
    next_service_at: nextHhmm,
  };
}
