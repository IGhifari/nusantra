import { DEFAULT_SERVICE_HOURS, env } from '../../config/env.js';
import { evaluateRouteService, formatMinuteOfDayWib, getZoneParts } from '../../utils/wibTime.js';
import { runDijkstra } from './pathfinder.js';

/**
 * When no routes operate at `departInfo`, compute the earliest WIB time the
 * physical route becomes available (based on official route_service_windows).
 */
export function findNextServiceInfo(fromStopId, toStopId, network, allowedModes, departInfo) {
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
    const tomorrow = new Date(departInfo.date.getTime() + 24 * 60 * 60 * 1000);
    const nextDay = getZoneParts(tomorrow, timeZone);
    const serviceDate = nextDay.isoDate < scheduled.edge.validFrom
      ? getZoneParts(new Date(`${scheduled.edge.validFrom}T00:00:00${timeZone === 'Asia/Makassar' ? '+08:00' : '+07:00'}`), timeZone)
      : nextDay;
    const nextPath = runDijkstra(fromStopId, toStopId, network, new Map(), {
      allowedModes,
      departInfo: { ...serviceDate, minuteOfDay: 0 },
    });
    const firstTrain = nextPath?.find((step) => step.edge.tripCode)?.edge;
    if (firstTrain) {
      const hhmm = formatMinuteOfDayWib(firstTrain.departure);
      return {
        service_notice: `Perjalanan kereta berikutnya tersedia ${serviceDate.isoDate} pukul ${hhmm} ${zoneLabel} (cek jadwal operator).`,
        next_service_at: hhmm,
      };
    }
  }

  const routeIds = [
    ...new Set(unconstrained.filter((s) => s.edge.kind === 'ride').map((s) => s.edge.routeId)),
  ];
  let latestOpeningMinute = null;

  for (const rid of routeIds) {
    const windows = network.serviceWindowsByRouteId?.get(rid) || [];
    if (windows.length === 0) continue;
    const route = network.routesById.get(rid);
    const krlTol =
      env.serviceHours?.krlToleranceMin ?? DEFAULT_SERVICE_HOURS.krlToleranceMin;
    const toleranceMinutes = route?.mode === 'krl' ? krlTol : 0;
    const evalRes = evaluateRouteService(
      windows,
      { dayOfWeek: departInfo.dayOfWeek, minuteOfDay: departInfo.minuteOfDay },
      route?.avg_headway_minutes || 10,
      { toleranceMinutes }
    );
    if (!evalRes.operating && evalRes.nextServiceMinute !== null) {
      if (latestOpeningMinute === null || evalRes.nextServiceMinute > latestOpeningMinute) {
        latestOpeningMinute = evalRes.nextServiceMinute;
      }
    }
  }

  if (latestOpeningMinute === null) {
    return {
      service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} ${zoneLabel} untuk rute ini. Coba pilih jam keberangkatan lain.`,
      next_service_at: null,
    };
  }

  const nextHhmm = formatMinuteOfDayWib(latestOpeningMinute);
  const isNextDay = latestOpeningMinute >= 1440;
  const dayHint = isNextDay ? ' besok' : '';
  return {
    service_notice: `Tidak ada layanan beroperasi pada pukul ${departInfo.hhmm} ${zoneLabel}. Layanan pertama untuk rute ini tersedia sekitar ${nextHhmm} ${zoneLabel}${dayHint} (perkiraan, cek aplikasi operator).`,
    next_service_at: nextHhmm,
  };
}
