import { describe, expect, it } from 'vitest';
import { computeFare } from '../src/services/fare.service.js';
import { priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import { compareRoutes } from '../src/services/routing/sorting.js';
import { getZoneParts } from '../src/utils/wibTime.js';
import type { FareRow } from '../src/types/db.js';
import type { NetworkStop, RideLeg, RouteSummary } from '../src/services/routing/types.js';

function mkFare(overrides: Partial<FareRow>): FareRow {
  return {
    id: '1',
    code: 'TEST-FARE',
    mode: 'bus_bodetabek',
    region_code: 'jabodetabek',
    service_name: 'Test Service',
    scheme: 'flat',
    base_fare_idr: 5000,
    base_distance_km: null,
    step_fare_idr: null,
    step_distance_km: null,
    max_fare_idr: 5000,
    pricing_details: {},
    active_hours: '05:00-21:00',
    valid_from: '2026-01-01',
    valid_to: null,
    is_active: true,
    notes: null,
    ...overrides,
  };
}

function mkStop(id: number, regionCode: string, mode: string): NetworkStop {
  return { id, code: `S${id}`, name: `Stop ${id}`, mode, region_code: regionCode, latitude: 0, longitude: 0, metadata: {} };
}

function mkRideLeg(id: number, regionCode: string, mode: string, routeCode: string, rideMin = 20): RideLeg {
  const s1 = { id, code: `S${id}`, name: `Stop ${id}`, latitude: 0, longitude: 0 };
  const s2 = { id: id + 1, code: `S${id + 1}`, name: `Stop ${id + 1}`, latitude: 0, longitude: 0 };
  return {
    type: 'ride', mode, region_code: regionCode, route_id: id, direction_id: 0,
    route_code: routeCode, route_name: routeCode, color_hex: '#000',
    from_stop: s1, to_stop: s2, stops: [s1, s2], stop_count: 1,
    distance_km: 5, est_wait_minutes: 5, est_ride_minutes: rideMin,
    hours_assumed: false, service_warning: null,
  };
}

describe('Phase 16.3A: Fare validity enforcement and promotional tariffs', () => {
  it('enforces inclusive valid_from/valid_to boundaries and rejects expired or future bus_bodetabek promos without Rp0 leakage', () => {
    const expiredPromo = [
      mkFare({ code: 'BODETABEK-DEPOK', base_fare_idr: 0, max_fare_idr: 0, valid_from: '2024-07-14', valid_to: '2026-12-31' }),
    ];

    // Before valid_from -> unavailable
    const before = computeFare('bus_bodetabek', 5, expiredPromo, { now: new Date('2024-07-13T05:00:00+07:00'), routeCode: 'TD-K1', warn: () => {} });
    expect(before.unavailable).toBe(true);
    expect(before.fareIdr).toBeNull();

    // Exactly on valid_from -> Rp0 valid
    const onFrom = computeFare('bus_bodetabek', 5, expiredPromo, { now: new Date('2024-07-14T05:00:00+07:00'), routeCode: 'TD-K1', warn: () => {} });
    expect(onFrom).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BODETABEK-DEPOK' });

    // Exactly on valid_to -> Rp0 valid
    const onTo = computeFare('bus_bodetabek', 5, expiredPromo, { now: new Date('2026-12-31T20:00:00+07:00'), routeCode: 'TD-K1', warn: () => {} });
    expect(onTo).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BODETABEK-DEPOK' });

    // After valid_to with NO replacement -> unavailable (NEVER silent Rp0!)
    const after = computeFare('bus_bodetabek', 5, expiredPromo, { now: new Date('2027-01-01T06:00:00+07:00'), routeCode: 'TD-K1', warn: () => {} });
    expect(after.unavailable).toBe(true);
    expect(after.fareIdr).toBeNull();
  });

  it('supports multi-period promotional transition (BODETABEK-DEPOK -> BODETABEK-DEPOK-2027) without matching unrelated Bekasi codes', () => {
    const rules = [
      mkFare({ code: 'BODETABEK-DEPOK', base_fare_idr: 0, max_fare_idr: 0, valid_from: '2024-07-14', valid_to: '2026-12-31' }),
      mkFare({ code: 'BODETABEK-DEPOK-2027', base_fare_idr: 6000, max_fare_idr: 6000, valid_from: '2027-01-01', valid_to: null }),
      mkFare({ code: 'BODETABEK-BEKASI', base_fare_idr: 6000, max_fare_idr: 6000, valid_from: '2026-01-01', valid_to: '2026-06-30' }),
      mkFare({ code: 'BODETABEK-BEKASI-TB', base_fare_idr: 4500, max_fare_idr: 4500, valid_from: '2026-01-01', valid_to: null }),
    ];

    const dec31 = computeFare('bus_bodetabek', 5, rules, { now: new Date('2026-12-31T18:00:00+07:00'), routeCode: 'TD-K1', warn: () => {} });
    expect(dec31).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BODETABEK-DEPOK' });

    const jan1 = computeFare('bus_bodetabek', 5, rules, { now: new Date('2027-01-01T06:00:00+07:00'), routeCode: 'TD-K1', warn: () => {} });
    expect(jan1).toEqual({ fareIdr: 6000, estimated: false, unavailable: false, ruleCode: 'BODETABEK-DEPOK-2027' });

    // Expired BODETABEK-BEKASI must NOT accidentally match BODETABEK-BEKASI-TB
    const bekasiExpired = computeFare('bus_bodetabek', 5, rules, { now: new Date('2026-12-21T09:00:00+07:00'), routeCode: 'BK-K1', warn: () => {} });
    expect(bekasiExpired.unavailable).toBe(true);
    expect(bekasiExpired.fareIdr).toBeNull();
  });

  it('evaluates fare validity in region local timezone (WIB vs WITA vs WIT) at UTC midnight boundary', () => {
    // 2026-12-31T16:30:00Z = 2026-12-31 23:30 WIB, 2027-01-01 00:30 WITA, 2027-01-01 01:30 WIT
    const instant = new Date('2026-12-31T16:30:00Z');
    const rules = [
      mkFare({ code: 'BALI-TS1', mode: 'trans_sarbagita', region_code: 'bali', base_fare_idr: 0, max_fare_idr: 0, valid_from: '2026-11-09', valid_to: '2026-12-31' }),
      mkFare({ code: 'SORONG-TEST', mode: 'kapal_feri', region_code: 'sorong', base_fare_idr: 175000, max_fare_idr: 175000, valid_from: '2027-01-01', valid_to: null }),
    ];

    // In WITA it is already 2027-01-01 -> BALI-TS1 (valid_to 2026-12-31) is expired -> unavailable
    const baliRes = computeFare('trans_sarbagita', 5, rules, { now: instant, regionCode: 'bali', routeCode: 'TS1', warn: () => {} });
    expect(baliRes.unavailable).toBe(true);
    expect(baliRes.fareIdr).toBeNull();

    // In WIT it is already 2027-01-01 -> SORONG-TEST (valid_from 2027-01-01) is active!
    const sorongRes = computeFare('kapal_feri', 5, rules, { now: instant, regionCode: 'sorong', routeCode: 'BELIBIS', fareCode: 'SORONG-TEST', warn: () => {} });
    expect(sorongRes.unavailable).toBe(false);
    expect(sorongRes.fareIdr).toBe(175000);
  });

  it('marks totalFareIdr null (never Rp0) in priceRouteLegs when BALI-TS1 is expired or before valid_from', () => {
    const baliRules = [
      mkFare({ code: 'BALI-TS1', mode: 'trans_sarbagita', region_code: 'bali', base_fare_idr: 0, max_fare_idr: 0, valid_from: '2026-11-09', valid_to: '2026-12-31' }),
    ];
    const stopsById = new Map([[1, mkStop(1, 'bali', 'trans_sarbagita')], [2, mkStop(2, 'bali', 'trans_sarbagita')]]);
    const leg = mkRideLeg(1, 'bali', 'trans_sarbagita', 'TS1');
    const expiredDate = new Date('2027-01-01T08:00:00+08:00');
    const priced = priceRouteLegs([leg], stopsById, baliRules, { ...getZoneParts(expiredDate, 'Asia/Makassar'), date: expiredDate }, 'bali');
    expect(priced.fareUnavailable).toBe(true);
    expect(priced.totalFareIdr).toBeNull();
    expect(leg.est_fare_idr).toBeNull();
  });

  it('prices post-midnight boarding legs using elapsed boarding date rather than initial departure date', () => {
    const rules = [
      mkFare({ code: 'BODETABEK-DEPOK', base_fare_idr: 0, max_fare_idr: 0, valid_from: '2024-07-14', valid_to: '2026-12-31' }),
      mkFare({ code: 'BODETABEK-DEPOK-2027', base_fare_idr: 6000, max_fare_idr: 6000, valid_from: '2027-01-01', valid_to: null }),
    ];
    const stopsById = new Map([
      [1, mkStop(1, 'jabodetabek', 'bus_bodetabek')],
      [2, mkStop(2, 'jabodetabek', 'bus_bodetabek')],
      [3, mkStop(3, 'jabodetabek', 'bus_bodetabek')],
    ]);
    // Depart 2026-12-31 23:30 WIB: leg 1 boards 23:30 (Rp0), takes 45m -> leg 2 boards 2027-01-01 00:15 (Rp6.000)
    const depart = new Date('2026-12-31T23:30:00+07:00');
    const leg1 = mkRideLeg(1, 'jabodetabek', 'bus_bodetabek', 'TD-K1', 40);
    const leg2 = mkRideLeg(2, 'jabodetabek', 'bus_bodetabek', 'TD-K1', 20);
    const priced = priceRouteLegs([leg1, leg2], stopsById, rules, { ...getZoneParts(depart, 'Asia/Jakarta'), date: depart }, 'jabodetabek');
    expect(leg1.est_fare_idr).toBe(0);
    expect(leg2.est_fare_idr).toBe(6000);
    expect(priced.totalFareIdr).toBe(6000);
  });

  it('rejects expired generic regional rules instead of silently falling back and ranks unavailable routes after priced ones', () => {
    const expiredRegional = [
      mkFare({ code: 'SBY-SUROBOYO-BUS', mode: 'suroboyo_bus', region_code: 'surabaya_raya', base_fare_idr: 5000, valid_from: '2026-01-01', valid_to: '2026-06-30' }),
    ];
    const res = computeFare('suroboyo_bus', 5, expiredRegional, { now: new Date('2026-12-21T09:00:00+07:00'), regionCode: 'surabaya_raya', warn: () => {} });
    expect(res.unavailable).toBe(true);
    expect(res.fareIdr).toBeNull();

    const makeSummary = (fare: number | null, minutes: number): RouteSummary => ({
      label: 'estimasi', total_est_minutes: minutes, total_est_fare_idr: fare, normal_est_fare_idr: fare,
      jaklingko: { applied: false, fare_idr: null, normal_eligible_fare_idr: 0, savings_idr: 0, modes: [], distance_km: 0, duration_minutes: 0, max_duration_minutes: 180 },
      fare_estimated: fare === null, ...(fare === null ? { fare_unavailable: true } : {}),
      has_assumed_hours: false, warnings: [], est_arrival_wib: null, est_arrival_local: null,
      est_arrival_at: null, arrival_zone_label: null, total_distance_km: 5, transfer_count: 0, legs: [],
    });
    const pricedRoute = makeSummary(5000, 30);
    const unpricedRoute = makeSummary(null, 15);
    expect([unpricedRoute, pricedRoute].sort((a, b) => compareRoutes(a, b, 'cheapest'))[0]).toBe(pricedRoute);
  });
});
