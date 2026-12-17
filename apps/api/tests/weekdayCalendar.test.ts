import { describe, it, expect } from 'vitest';
import {
  WEEKDAY_MASK,
  evaluateRouteService,
  isServiceDayActive,
  parseDepartAt,
} from '../src/utils/wibTime.js';
import { runDijkstra } from '../src/services/routing/pathfinder.js';
import { findNextServiceInfo } from '../src/services/routing/serviceInfo.js';
import type { NetworkData, ScheduledRideEdge } from '../src/services/routing/types.js';

function buildSyntheticScheduledNetwork(
  edges: Array<{ fromStopId: number; edge: ScheduledRideEdge }>,
  regionCode = 'sulteng'
): NetworkData {
  const stopsById = new Map([
    [1, { id: 1, code: 'S1', name: 'Stop 1', mode: 'damri', region_code: regionCode, latitude: -0.86, longitude: 119.82, metadata: {} }],
    [2, { id: 2, code: 'S2', name: 'Stop 2', mode: 'damri', region_code: regionCode, latitude: -0.90, longitude: 119.87, metadata: {} }],
    [3, { id: 3, code: 'S3', name: 'Stop 3', mode: 'damri', region_code: regionCode, latitude: 0.54, longitude: 123.06, metadata: {} }],
  ]);
  const routesById = new Map([
    [10, { id: 10, code: 'R1', name: 'Scheduled Bus 1', mode: 'damri', region_code: regionCode, color_hex: '#1E3A8A', avg_headway_minutes: 60, avg_stop_minutes: 30 }],
    [20, { id: 20, code: 'R2', name: 'Scheduled Bus 2', mode: 'damri', region_code: regionCode, color_hex: '#1E3A8A', avg_headway_minutes: 60, avg_stop_minutes: 30 }],
  ]);
  const adj = new Map<number, ScheduledRideEdge[]>();
  for (const { fromStopId, edge } of edges) {
    const list = adj.get(fromStopId) || [];
    list.push(edge);
    adj.set(fromStopId, list);
  }
  return {
    regionCode,
    stopsById,
    routesById,
    serviceWindowsByRouteId: new Map(),
    adj,
    fareRules: [],
  };
}

describe('Phase 15.2I — Weekday Calendar & Scheduled Service Hardening', () => {
  it('evaluates all 7 days of week, weekday-only, weekend-only, Tue/Thu/Sat, inactive, and validUntil bounds', () => {
    // 2026-12-13 = Sun, 14 = Mon, 15 = Tue, 16 = Wed, 17 = Thu, 18 = Fri, 19 = Sat
    const tueThuSat = WEEKDAY_MASK.TUE | WEEKDAY_MASK.THU | WEEKDAY_MASK.SAT;
    expect(isServiceDayActive('2026-12-13', tueThuSat, '2026-01-01')).toBe(false); // Sun
    expect(isServiceDayActive('2026-12-14', tueThuSat, '2026-01-01')).toBe(false); // Mon
    expect(isServiceDayActive('2026-12-15', tueThuSat, '2026-01-01')).toBe(true);  // Tue
    expect(isServiceDayActive('2026-12-16', tueThuSat, '2026-01-01')).toBe(false); // Wed
    expect(isServiceDayActive('2026-12-17', tueThuSat, '2026-01-01')).toBe(true);  // Thu
    expect(isServiceDayActive('2026-12-18', tueThuSat, '2026-01-01')).toBe(false); // Fri
    expect(isServiceDayActive('2026-12-19', tueThuSat, '2026-01-01')).toBe(true);  // Sat

    // Weekday-only vs weekend-only
    expect(isServiceDayActive('2026-12-18', WEEKDAY_MASK.WEEKDAYS, '2026-01-01')).toBe(true);
    expect(isServiceDayActive('2026-12-19', WEEKDAY_MASK.WEEKDAYS, '2026-01-01')).toBe(false);
    expect(isServiceDayActive('2026-12-19', WEEKDAY_MASK.WEEKENDS, '2026-01-01')).toBe(true);
    expect(isServiceDayActive('2026-12-20', WEEKDAY_MASK.WEEKENDS, '2026-01-01')).toBe(true);

    // Explicitly inactive mask (0) and validUntil cutoff
    expect(isServiceDayActive('2026-12-15', 0, '2026-01-01')).toBe(false);
    expect(isServiceDayActive('2026-12-20', WEEKDAY_MASK.DAILY, '2026-01-01', '2026-12-19')).toBe(false);
    expect(isServiceDayActive('2026-12-19', WEEKDAY_MASK.DAILY, '2026-01-01', '2026-12-19')).toBe(true);
  });

  it('blocks scheduled boarding on inactive weekday (Wed) and allows on active weekday (Tue)', () => {
    const tueThuSat = WEEKDAY_MASK.TUE | WEEKDAY_MASK.THU | WEEKDAY_MASK.SAT;
    const net = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride',
          routeId: 10,
          directionId: 0,
          toStopId: 2,
          minutes: 60,
          distanceKm: 50,
          tripCode: 'PG-01',
          fromCall: 1,
          toCall: 2,
          validFrom: '2026-01-01',
          serviceDays: tueThuSat,
          departure: 540, // 09:00 WITA
          arrival: 600,
          departureEstimated: false,
          arrivalEstimated: false,
          fareDistanceKm: 50,
        },
      },
    ]);

    // Tuesday 08:30 WITA -> boards 09:00 (30 min wait)
    const tueDepart = parseDepartAt('2026-12-15T08:30:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    const tueRes = runDijkstra(1, 2, net, new Map(), { departInfo: tueDepart, enforceServiceHours: true });
    expect(tueRes).toHaveLength(1);
    expect(tueRes![0].waitMin).toBe(30);

    // Wednesday 08:30 WITA -> inactive day, blocked!
    const wedDepart = parseDepartAt('2026-12-16T08:30:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    const wedRes = runDijkstra(1, 2, net, new Map(), { departInfo: wedDepart, enforceServiceHours: true });
    expect(wedRes).toBeNull();
  });

  it('enforces scheduled transfer feasibility across midnight and blocks missed connections', () => {
    const net = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride',
          routeId: 10,
          directionId: 0,
          toStopId: 2,
          minutes: 120,
          distanceKm: 80,
          tripCode: 'NIGHT-1',
          fromCall: 1,
          toCall: 2,
          validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.FRI, // Friday 23:00 -> arrives Saturday 01:00 (1500)
          departure: 1380,
          arrival: 1500,
          departureEstimated: false,
          arrivalEstimated: false,
          fareDistanceKm: 80,
        },
      },
      {
        fromStopId: 2,
        edge: {
          kind: 'ride',
          routeId: 20,
          directionId: 0,
          toStopId: 3,
          minutes: 45,
          distanceKm: 30,
          tripCode: 'SAT-EARLY',
          fromCall: 1,
          toCall: 2,
          validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.SAT, // Saturday 01:15 (75) -> feasible 15 min transfer!
          departure: 75,
          arrival: 120,
          departureEstimated: false,
          arrivalEstimated: false,
          fareDistanceKm: 30,
        },
      },
    ]);

    // Friday 22:45 WITA -> boards NIGHT-1 at 23:00, arrives 01:00 Sat, boards SAT-EARLY at 01:15 (15m wait)
    const friDepart = parseDepartAt('2026-12-18T22:45:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    const res = runDijkstra(1, 3, net, new Map(), { departInfo: friDepart, enforceServiceHours: true });
    expect(res).toHaveLength(2);
    expect(res![0].waitMin).toBe(15);
    expect(res![1].waitMin).toBe(15);

    // Equivalent instant expressed in UTC (+00:00) produces identical result regardless of host TZ
    const utcDepart = parseDepartAt('2026-12-18T14:45:00Z', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    const utcRes = runDijkstra(1, 3, net, new Map(), { departInfo: utcDepart, enforceServiceHours: true });
    expect(utcRes).toHaveLength(2);
    expect(utcRes![0].waitMin).toBe(15);
    expect(utcRes![1].waitMin).toBe(15);
  });

  it('validates invalid/fractional/out-of-range masks, null/undefined daily default, and inclusive validFrom/validUntil', () => {
    // Missing/null/undefined serviceDays defaults to DAILY (backward-compatible)
    expect(isServiceDayActive('2026-12-15', undefined, '2026-01-01')).toBe(true);
    expect(isServiceDayActive('2026-12-15', null, '2026-01-01')).toBe(true);

    // Invalid masks rejected
    expect(isServiceDayActive('2026-12-15', 0, '2026-01-01')).toBe(false);
    expect(isServiceDayActive('2026-12-15', -1, '2026-01-01')).toBe(false);
    expect(isServiceDayActive('2026-12-15', 128, '2026-01-01')).toBe(false);
    expect(isServiceDayActive('2026-12-15', 1.5, '2026-01-01')).toBe(false);
    expect(isServiceDayActive('2026-12-15', Number.NaN, '2026-01-01')).toBe(false);

    // Inclusive validFrom and validUntil bounds
    expect(isServiceDayActive('2026-12-14', WEEKDAY_MASK.DAILY, '2026-12-15', '2026-12-19')).toBe(false);
    expect(isServiceDayActive('2026-12-15', WEEKDAY_MASK.DAILY, '2026-12-15', '2026-12-19')).toBe(true);
    expect(isServiceDayActive('2026-12-19', WEEKDAY_MASK.DAILY, '2026-12-15', '2026-12-19')).toBe(true);
    expect(isServiceDayActive('2026-12-20', WEEKDAY_MASK.DAILY, '2026-12-15', '2026-12-19')).toBe(false);
  });

  it('handles departure boundaries: before first, exact, between, exact last, and after last', () => {
    const net = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 60, distanceKm: 50,
          tripCode: 'T-0800', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.TUE, departure: 480, arrival: 540,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 50,
        },
      },
      {
        fromStopId: 1,
        edge: {
          kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 60, distanceKm: 50,
          tripCode: 'T-1200', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.TUE, departure: 720, arrival: 780,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 50,
        },
      },
    ]);

    // Before first (07:30 -> boards T-0800, wait 30m)
    const before = runDijkstra(1, 2, net, new Map(), {
      departInfo: parseDepartAt('2026-12-15T07:30:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar'),
      enforceServiceHours: true,
    });
    expect(before?.[0].edge.tripCode).toBe('T-0800');
    expect(before?.[0].waitMin).toBe(30);

    // Exact at first departure (08:00 -> boards T-0800, wait 0m)
    const exactFirst = runDijkstra(1, 2, net, new Map(), {
      departInfo: parseDepartAt('2026-12-15T08:00:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar'),
      enforceServiceHours: true,
    });
    expect(exactFirst?.[0].edge.tripCode).toBe('T-0800');
    expect(exactFirst?.[0].waitMin).toBe(0);

    // Between departures (08:01 -> boards T-1200, wait 239m)
    const between = runDijkstra(1, 2, net, new Map(), {
      departInfo: parseDepartAt('2026-12-15T08:01:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar'),
      enforceServiceHours: true,
    });
    expect(between?.[0].edge.tripCode).toBe('T-1200');
    expect(between?.[0].waitMin).toBe(239);

    // Exact at last departure (12:00 -> boards T-1200, wait 0m)
    const exactLast = runDijkstra(1, 2, net, new Map(), {
      departInfo: parseDepartAt('2026-12-15T12:00:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar'),
      enforceServiceHours: true,
    });
    expect(exactLast?.[0].edge.tripCode).toBe('T-1200');
    expect(exactLast?.[0].waitMin).toBe(0);

    // After last departure on Tuesday-only service (12:01 -> null; Wed is inactive)
    const afterLast = runDijkstra(1, 2, net, new Map(), {
      departInfo: parseDepartAt('2026-12-15T12:01:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar'),
      enforceServiceHours: true,
    });
    expect(afterLast).toBeNull();
  });

  it('enforces exact minimum transfer, missed connection, transfer after final departure, and transfer into inactive day', () => {
    const baseLeg1: ScheduledRideEdge = {
      kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 60, distanceKm: 50,
      tripCode: 'L1', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
      serviceDays: WEEKDAY_MASK.TUE, departure: 540, arrival: 600, // 09:00 -> 10:00
      departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 50,
    };

    // Exact 0-minute transfer (arrives 10:00, leg 2 departs 10:00)
    const exactNet = buildSyntheticScheduledNetwork([
      { fromStopId: 1, edge: baseLeg1 },
      {
        fromStopId: 2,
        edge: {
          kind: 'ride', routeId: 20, directionId: 0, toStopId: 3, minutes: 30, distanceKm: 20,
          tripCode: 'L2-EXACT', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.TUE, departure: 600, arrival: 630,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 20,
        },
      },
    ]);
    const tue0850 = parseDepartAt('2026-12-15T08:50:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    const exactRes = runDijkstra(1, 3, exactNet, new Map(), { departInfo: tue0850, enforceServiceHours: true });
    expect(exactRes).toHaveLength(2);
    expect(exactRes![1].waitMin).toBe(0);

    // Missed connection / transfer after final departure (leg 2 departs 09:59, Tuesday-only)
    const missedNet = buildSyntheticScheduledNetwork([
      { fromStopId: 1, edge: baseLeg1 },
      {
        fromStopId: 2,
        edge: {
          kind: 'ride', routeId: 20, directionId: 0, toStopId: 3, minutes: 30, distanceKm: 20,
          tripCode: 'L2-MISSED', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.TUE, departure: 599, arrival: 629,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 20,
        },
      },
    ]);
    expect(runDijkstra(1, 3, missedNet, new Map(), { departInfo: tue0850, enforceServiceHours: true })).toBeNull();

    // Transfer into inactive operating day (leg 1 Friday 23:00 -> Saturday 01:00, leg 2 Monday-only 01:15)
    const inactiveDayNet = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 120, distanceKm: 80,
          tripCode: 'FRI-NIGHT', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.FRI, departure: 1380, arrival: 1500,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 80,
        },
      },
      {
        fromStopId: 2,
        edge: {
          kind: 'ride', routeId: 20, directionId: 0, toStopId: 3, minutes: 45, distanceKm: 30,
          tripCode: 'MON-ONLY', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.MON, departure: 75, arrival: 120,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 30,
        },
      },
    ]);
    const fri2245 = parseDepartAt('2026-12-18T22:45:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    expect(runDijkstra(1, 3, inactiveDayNet, new Map(), { departInfo: fri2245, enforceServiceHours: true })).toBeNull();
  });

  it('computes accurate next_service_at across multi-day gaps and returns null after validUntil', () => {
    // 1. Friday request for Monday-only service -> finds Monday 2026-12-21 at 09:00
    const monOnlyNet = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 60, distanceKm: 50,
          tripCode: 'MON-01', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.MON, departure: 540, arrival: 600,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 50,
        },
      },
    ]);
    const friDepart = parseDepartAt('2026-12-18T10:00:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    expect(runDijkstra(1, 2, monOnlyNet, new Map(), { departInfo: friDepart, enforceServiceHours: true })).toBeNull();
    const monNext = findNextServiceInfo(1, 2, monOnlyNet, null, friDepart);
    expect(monNext.next_service_at).toBe('09:00');
    expect(monNext.service_notice).toContain('2026-12-21');

    // 2. Sunday request for Tue/Thu/Sat service -> finds Tuesday 2026-12-15 (not Monday 2026-12-14!)
    const tueThuSatNet = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 60, distanceKm: 50,
          tripCode: 'TTS-01', fromCall: 1, toCall: 2, validFrom: '2026-01-01',
          serviceDays: WEEKDAY_MASK.TUE | WEEKDAY_MASK.THU | WEEKDAY_MASK.SAT,
          departure: 480, arrival: 540,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 50,
        },
      },
    ]);
    const sunDepart = parseDepartAt('2026-12-13T10:00:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    expect(runDijkstra(1, 2, tueThuSatNet, new Map(), { departInfo: sunDepart, enforceServiceHours: true })).toBeNull();
    const tueNext = findNextServiceInfo(1, 2, tueThuSatNet, null, sunDepart);
    expect(tueNext.next_service_at).toBe('08:00');
    expect(tueNext.service_notice).toContain('2026-12-15');

    // 3. Request after validUntil -> no valid future departure, next_service_at is null
    const expiredNet = buildSyntheticScheduledNetwork([
      {
        fromStopId: 1,
        edge: {
          kind: 'ride', routeId: 10, directionId: 0, toStopId: 2, minutes: 60, distanceKm: 50,
          tripCode: 'EXP-01', fromCall: 1, toCall: 2, validFrom: '2026-01-01', validUntil: '2026-12-15',
          serviceDays: WEEKDAY_MASK.DAILY, departure: 480, arrival: 540,
          departureEstimated: false, arrivalEstimated: false, fareDistanceKm: 50,
        },
      },
    ]);
    const afterValidUntil = parseDepartAt('2026-12-16T07:00:00+08:00', new Date('2026-12-01T00:00:00Z'), 'Asia/Makassar');
    expect(runDijkstra(1, 2, expiredNet, new Map(), { departInfo: afterValidUntil, enforceServiceHours: true })).toBeNull();
    const expiredNext = findNextServiceInfo(1, 2, expiredNet, null, afterValidUntil);
    expect(expiredNext.next_service_at).toBeNull();
  });

  it('uses regional timezone label (WIB, WITA, WIT) in evaluateRouteService near-closing warnings', () => {
    const windows = [{ day_type: 'all', start_minute: 360, end_minute: 1200, headway_minutes: 30, is_assumed: false }];
    const wib = evaluateRouteService(windows, { dayOfWeek: 3, minuteOfDay: 1185 }, 30, { zoneLabel: 'WIB' });
    const wita = evaluateRouteService(windows, { dayOfWeek: 3, minuteOfDay: 1185 }, 30, { zoneLabel: 'WITA' });
    const wit = evaluateRouteService(windows, { dayOfWeek: 3, minuteOfDay: 1185 }, 30, { zoneLabel: 'WIT' });
    expect(wib.lastServiceWarning).toContain('20:00 WIB');
    expect(wita.lastServiceWarning).toContain('20:00 WITA');
    expect(wit.lastServiceWarning).toContain('20:00 WIT');
  });
});
