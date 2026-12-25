import { describe, expect, it } from 'vitest';
import { ROUTING_ASSUMPTIONS_TEXT } from '../src/services/routing/index.js';
import { findNextServiceInfo } from '../src/services/routing/serviceInfo.js';
import { buildRouteLegs } from '../src/services/routing/summarize/buildLegs.js';
import { collectRouteWarnings } from '../src/services/routing/summarize/warnings.js';
import { computeFare } from '../src/services/fare.service.js';
import { getZoneParts } from '../src/utils/wibTime.js';
import type { NetworkData, NetworkRoute, NetworkStop, PathStep, TransferEdge } from '../src/services/routing/types.js';
import type { FareRow } from '../src/types/db.js';

function makeStop(id: number, name: string, mode: string, regionCode: string, timezone = 'Asia/Jakarta'): NetworkStop {
  return { id, code: `S${id}`, name, mode, region_code: regionCode, latitude: 0, longitude: 0, metadata: {}, timezone };
}

function makeRoute(id: number, code: string, name: string, mode: string, regionCode: string, timezone = 'Asia/Jakarta'): NetworkRoute {
  return { id, code, name, mode, region_code: regionCode, color_hex: '#000', avg_headway_minutes: '15', avg_stop_minutes: '5', timezone };
}

describe('C-02: next-service date propagation and multi-day dayHint', () => {
  it('emits explicit date (not "besok") and offset ISO for weekday-only continuous route across weekend', () => {
    const s1 = makeStop(1, 'Terminal A', 'bus_antarkota', 'jabodetabek', 'Asia/Jakarta');
    const s2 = makeStop(2, 'Terminal B', 'bus_antarkota', 'jabodetabek', 'Asia/Jakarta');
    const r1 = makeRoute(10, 'WD1', 'Weekday Bus', 'bus_antarkota', 'jabodetabek', 'Asia/Jakarta');
    const network: NetworkData = {
      regionCode: 'jabodetabek',
      stopsById: new Map([[1, s1], [2, s2]]),
      intercityStopIds: new Set(),
      routesById: new Map([[10, r1]]),
      serviceWindowsByRouteId: new Map([[10, [{
        route_id: '10', day_type: 'weekday', start_minute: 360, end_minute: 1200,
        headway_minutes: '20', is_assumed: false, headway_estimated: false,
        source_name: 'test', notes: null,
      }]]]),
      adj: new Map([[1, [{ kind: 'ride', toStopId: 2, routeId: 10, directionId: 0, minutes: 20, distanceKm: 5 }]]]),
      fareRules: [],
    };

    // Saturday 2026-12-26 09:00 WIB -> next operating day is Monday 2026-12-28 06:00 WIB
    const sat = new Date('2026-12-26T09:00:00+07:00');
    const info = findNextServiceInfo(1, 2, network, null, { ...getZoneParts(sat, 'Asia/Jakarta'), date: sat });
    expect(info.next_service_at).toBe('06:00');
    expect(info.next_service_depart_at).toBe('2026-12-28T06:00:00+07:00');
    expect(info.service_notice).toContain('2026-12-28');
    expect(info.service_notice).not.toContain('besok');
  });

  it('uses "besok" across month/year boundary when next service is exactly the next calendar day (WITA)', () => {
    const s1 = makeStop(1, 'Halte A', 'trans_sulsel', 'sulsel', 'Asia/Makassar');
    const s2 = makeStop(2, 'Halte B', 'trans_sulsel', 'sulsel', 'Asia/Makassar');
    const r1 = makeRoute(10, 'TS', 'Trans Sulsel', 'trans_sulsel', 'sulsel', 'Asia/Makassar');
    const network: NetworkData = {
      regionCode: 'sulsel',
      stopsById: new Map([[1, s1], [2, s2]]),
      intercityStopIds: new Set(),
      routesById: new Map([[10, r1]]),
      serviceWindowsByRouteId: new Map([[10, [{
        route_id: '10', day_type: 'all', start_minute: 330, end_minute: 1260,
        headway_minutes: '15', is_assumed: false, headway_estimated: false,
        source_name: 'test', notes: null,
      }]]]),
      adj: new Map([[1, [{ kind: 'ride', toStopId: 2, routeId: 10, directionId: 0, minutes: 20, distanceKm: 5 }]]]),
      fareRules: [],
    };

    // 2026-12-31 22:00 WITA -> 2027-01-01 05:30 WITA (exact next day across year boundary)
    const nye = new Date('2026-12-31T22:00:00+08:00');
    const info = findNextServiceInfo(1, 2, network, null, { ...getZoneParts(nye, 'Asia/Makassar'), date: nye });
    expect(info.next_service_at).toBe('05:30');
    expect(info.next_service_depart_at).toBe('2027-01-01T05:30:00+08:00');
    expect(info.service_notice).toContain('besok');
    expect(info.service_notice).toContain('WITA');
  });

  it('returns offset-aware next_service_depart_at for multi-day scheduled ferry in WIT', () => {
    const s1 = makeStop(1, 'Pelabuhan Serui', 'kapal_feri', 'cenderawasih', 'Asia/Jayapura');
    const s2 = makeStop(2, 'Pelabuhan Nabire', 'kapal_feri', 'cenderawasih', 'Asia/Jayapura');
    const r1 = makeRoute(10, 'ASDP-MASIREI', 'KMP Masirei', 'kapal_feri', 'cenderawasih', 'Asia/Jayapura');
    const network: NetworkData = {
      regionCode: 'cenderawasih',
      stopsById: new Map([[1, s1], [2, s2]]),
      intercityStopIds: new Set(),
      routesById: new Map([[10, r1]]),
      serviceWindowsByRouteId: new Map(),
      adj: new Map([[1, [{
        kind: 'ride', toStopId: 2, routeId: 10, directionId: 0,
        tripCode: 'MAS-1', fromCall: null, toCall: null,
        validFrom: '2026-11-01', validUntil: null, serviceDays: 4, // Tuesday only
        departure: 780, arrival: 1560, departureEstimated: true, arrivalEstimated: true,
        minutes: 780, fareDistanceKm: null, distanceKm: 120,
      }]]]),
      fareRules: [],
    };

    // Tuesday 2026-12-22 17:00 WIT -> next Tuesday 2026-12-29 13:00 WIT
    const tue = new Date('2026-12-22T17:00:00+09:00');
    const info = findNextServiceInfo(1, 2, network, null, { ...getZoneParts(tue, 'Asia/Jayapura'), date: tue });
    expect(info.next_service_at).toBe('13:00');
    expect(info.next_service_depart_at).toBe('2026-12-29T13:00:00+09:00');
    expect(info.service_notice).toContain('2026-12-29');
    expect(info.service_notice).toContain('WIT');
  });
});

describe('C-03: transfer_uncertain propagation and warning specificity', () => {
  it('propagates transfer_uncertain onto TransferLeg and uses airport vs generic warning appropriately', () => {
    const s1 = makeStop(1, 'Stasiun KNM', 'ka_bandara', 'sumut');
    const s2 = makeStop(2, 'Pool DAMRI KNO', 'damri', 'sumut');
    const s3 = makeStop(3, 'Halte Bus A', 'trans_sulsel', 'sulsel');
    const s4 = makeStop(4, 'Pelabuhan B', 'kapal_feri', 'sulsel');
    const stopsById = new Map([[1, s1], [2, s2], [3, s3], [4, s4]]);
    const rRail = makeRoute(1, 'BA', 'Railink', 'ka_bandara', 'sumut');
    const rDamri = makeRoute(2, 'DM', 'DAMRI KNO', 'damri', 'sumut');
    const rBus = makeRoute(3, 'TS', 'Trans Sulsel', 'trans_sulsel', 'sulsel');
    const rFerry = makeRoute(4, 'FR', 'Feri', 'kapal_feri', 'sulsel');
    const routesById = new Map([[1, rRail], [2, rDamri], [3, rBus], [4, rFerry]]);

    const makeTransferStep = (fromStopId: number, toStopId: number, uncertain: boolean): PathStep<TransferEdge> => ({
      prevKey: '', fromStopId, edgeSig: `t:${fromStopId}:${toStopId}`, waitMin: 0, rideMinutes: 0, boardingRide: false, serviceEval: null,
      edge: { kind: 'transfer', toStopId, routeId: null, minutes: 1, walkDistanceM: 0, notes: null, ...(uncertain ? { transferUncertain: true } : {}) },
    });

    const airportLegs = buildRouteLegs([
      { prevKey: '', fromStopId: 1, edgeSig: 'r1', waitMin: 5, rideMinutes: 30, boardingRide: true, serviceEval: null, edge: { kind: 'ride', toStopId: 1, routeId: 1, directionId: 0, minutes: 30, distanceKm: 10 } },
      makeTransferStep(1, 2, true),
      { prevKey: '', fromStopId: 2, edgeSig: 'r2', waitMin: 5, rideMinutes: 20, boardingRide: true, serviceEval: null, edge: { kind: 'ride', toStopId: 2, routeId: 2, directionId: 0, minutes: 20, distanceKm: 8 } },
    ], stopsById, routesById);
    expect(airportLegs[1].type === 'transfer' && airportLegs[1].transfer_uncertain).toBe(true);
    const airportWarn = collectRouteWarnings(airportLegs, { routesById });
    expect(airportWarn.warnings.some((w) => w.includes('kereta dan DAMRI di bandara'))).toBe(true);

    const genericLegs = buildRouteLegs([
      { prevKey: '', fromStopId: 3, edgeSig: 'r3', waitMin: 5, rideMinutes: 15, boardingRide: true, serviceEval: null, edge: { kind: 'ride', toStopId: 3, routeId: 3, directionId: 0, minutes: 15, distanceKm: 5 } },
      makeTransferStep(3, 4, true),
      { prevKey: '', fromStopId: 4, edgeSig: 'r4', waitMin: 5, rideMinutes: 40, boardingRide: true, serviceEval: null, edge: { kind: 'ride', toStopId: 4, routeId: 4, directionId: 0, minutes: 40, distanceKm: 12 } },
    ], stopsById, routesById);
    expect(genericLegs[1].type === 'transfer' && genericLegs[1].transfer_uncertain).toBe(true);
    const genericWarn = collectRouteWarnings(genericLegs, { routesById });
    expect(genericWarn.warnings.some((w) => w.includes('kereta dan DAMRI di bandara'))).toBe(false);
    expect(genericWarn.warnings.some((w) => w.toLowerCase().includes('perkiraan'))).toBe(true);

    const certainLegs = buildRouteLegs([makeTransferStep(3, 4, false)], stopsById, routesById);
    expect(certainLegs[0].type === 'transfer' && certainLegs[0].transfer_uncertain).toBeUndefined();
  });
});

describe('C-04: Sulsel KA Perintis (LNT & ACL) verified vs unavailable station-pair fares', () => {
  const sulselFares: FareRow[] = [
    {
      id: '1', code: 'SULSEL-KA-PERINTIS-SHORT', mode: 'ka_lokal', region_code: 'sulsel',
      service_name: 'KA Perintis Short', scheme: 'flat', base_fare_idr: 5000,
      base_distance_km: null, step_fare_idr: null, step_distance_km: null, max_fare_idr: 5000,
      pricing_details: {}, active_hours: null, valid_from: '2026-12-15', valid_to: null, is_active: true, notes: null,
    },
    {
      id: '2', code: 'SULSEL-KA-PERINTIS-LONG', mode: 'ka_lokal', region_code: 'sulsel',
      service_name: 'KA Perintis Long', scheme: 'flat', base_fare_idr: 10000,
      base_distance_km: null, step_fare_idr: null, step_distance_km: null, max_fare_idr: 10000,
      pricing_details: {}, active_hours: null, valid_from: '2026-12-15', valid_to: null, is_active: true, notes: null,
    },
  ];

  it('prices verified LNT/ACL pairs and marks unverified ACL Mangilu-Garongkong unavailable', () => {
    const now = new Date('2026-12-21T02:00:00Z');
    const lntFull = computeFare('ka_lokal', 60, sulselFares, { now, regionCode: 'sulsel', routeCode: 'LNT', fromCode: 'SS-MND', toCode: 'SS-GRK' });
    expect(lntFull).toEqual({ fareIdr: 10000, estimated: true, unavailable: false, ruleCode: 'SULSEL-KA-PERINTIS-LONG' });

    const aclShared = computeFare('ka_lokal', 40, sulselFares, { now, regionCode: 'sulsel', routeCode: 'ACL', fromCode: 'SS-LBK', toCode: 'SS-GRK' });
    expect(aclShared).toEqual({ fareIdr: 5000, estimated: true, unavailable: false, ruleCode: 'SULSEL-KA-PERINTIS-SHORT' });

    const aclMangilu = computeFare('ka_lokal', 45, sulselFares, { now, regionCode: 'sulsel', routeCode: 'ACL', fromCode: 'SS-MGL', toCode: 'SS-GRK' });
    expect(aclMangilu).toEqual({ fareIdr: null, estimated: true, unavailable: true, ruleCode: null });
  });
});

describe('CAL-01: Holiday disclosure matches recurring weekday/weekend engine behavior', () => {
  it('discloses that national holiday schedules are unmodeled instead of claiming automatic weekend overrides', () => {
    expect(ROUTING_ASSUMPTIONS_TEXT).not.toMatch(/libur nasional mengikuti pola akhir pekan/i);
    expect(ROUTING_ASSUMPTIONS_TEXT).toMatch(/pola hari kerja dan akhir pekan/i);
    expect(ROUTING_ASSUMPTIONS_TEXT).toMatch(/hari libur nasional belum dimodelkan/i);

    // Christmas Day 2026-12-25 (Friday) is evaluated as weekday under recurring Sat/Sun model
    const christmasFri = new Date('2026-12-25T09:00:00+07:00');
    expect(getZoneParts(christmasFri, 'Asia/Jakarta').dayType).toBe('weekday');
    expect(getZoneParts(christmasFri, 'Asia/Makassar').dayType).toBe('weekday');
    expect(getZoneParts(christmasFri, 'Asia/Jayapura').dayType).toBe('weekday');
  });
});
