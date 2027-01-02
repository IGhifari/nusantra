import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../src/config/db.js';
import { calculateJakLingkoIntegration, computeFare } from '../src/services/fare.service.js';
import { priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import {
  collectRouteWarnings,
  TJ_2027_PAGI_UNCERTAIN_WARNING,
  TJ_2027_PERGUB31_INTEGRATION_WARNING,
} from '../src/services/routing/summarize/warnings.js';
import { getWibParts } from '../src/utils/wibTime.js';
import type { FareRow } from '../src/types/db.js';
import type { NetworkStop, RideLeg, TransferLeg } from '../src/services/routing/types.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const MIGRATION_095 = new URL('../../../db/migrations/095_add_jakarta_2027_pergub31_fares.sql', import.meta.url);
const MIGRATION_098 = new URL('../../../db/migrations/098_expire_tj_pagi_pergub31_2026.sql', import.meta.url);

function mkStop(id: number, code: string, mode = 'transjakarta'): NetworkStop {
  return { id, code, name: code, mode, region_code: 'jabodetabek', latitude: -6.2, longitude: 106.8, metadata: {} };
}

function mkRide(id: number, routeCode: string, mode = 'transjakarta', waitMin = 5, rideMin = 20): RideLeg {
  return {
    type: 'ride',
    mode,
    region_code: 'jabodetabek',
    route_id: id,
    direction_id: 0,
    route_code: routeCode,
    route_name: `${mode.toUpperCase()} ${routeCode}`,
    color_hex: '#000',
    from_stop: { id, code: `S${id}`, name: `Stop ${id}`, latitude: -6.2, longitude: 106.8 },
    to_stop: { id: id + 1, code: `S${id + 1}`, name: `Stop ${id + 1}`, latitude: -6.2, longitude: 106.8 },
    stops: [],
    stop_count: 1,
    distance_km: 5,
    est_wait_minutes: waitMin,
    est_ride_minutes: rideMin,
    hours_assumed: false,
    service_warning: null,
  };
}

function mkWalk(minutes: number): TransferLeg {
  return {
    type: 'transfer',
    mode: 'walk',
    from_stop: { id: 1, code: 'S1', name: 'Stop 1', latitude: -6.2, longitude: 106.8 },
    to_stop: { id: 2, code: 'S2', name: 'Stop 2', latitude: -6.2, longitude: 106.8 },
    walk_distance_m: 120,
    est_minutes: minutes,
    notes: 'Transfer TransJakarta',
  };
}

describeDb('Phase 16.7A-C: Jakarta 2027 Pergub 31/2026 fare policy & 3-hour intramodal integration (FARE-01..24)', () => {
  let fares: FareRow[] = [];
  const stopsById = new Map<number, NetworkStop>([
    [1, mkStop(1, 'S1')],
    [2, mkStop(2, 'S2')],
    [3, mkStop(3, 'S3')],
    [4, mkStop(4, 'S4')],
    [5, mkStop(5, 'M01', 'mrt')],
    [6, mkStop(6, 'M05', 'mrt')],
  ]);

  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    fares = (await pool.query<FareRow>(`SELECT * FROM fares WHERE is_active = TRUE`)).rows;
  });

  it('FARE-01..06: enforces exact 2026, Jan 1 2027 transitional, and Jan 2 2027 Pergub 31/2026 standalone fares & WIB midnight boundary', () => {
    const warn = () => {};
    // FARE-01 & FARE-02: Historical 2026
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2026-12-31T10:00:00+07:00'), routeCode: '1', warn })).toEqual({
      fareIdr: 3500, estimated: false, ruleCode: 'TJ-REG',
    });
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2026-12-31T10:00:00+07:00'), routeCode: 'JAK01', warn })).toEqual({
      fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'TJ-MIKRO',
    });

    // FARE-03: Jan 1, 2027 transitional (TJ-REG unavailable, TJ-MIKRO still Rp0)
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2027-01-01T10:00:00+07:00'), routeCode: '1', warn })).toEqual({
      fareIdr: null, estimated: true, unavailable: true, ruleCode: null,
    });
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2027-01-01T10:00:00+07:00'), routeCode: 'JAK01', warn })).toEqual({
      fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'TJ-MIKRO',
    });

    // FARE-04: Exact WIB midnight boundary 2027-01-01 23:59 WIB vs 2027-01-02 00:00 WIB
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2027-01-01T16:59:00Z'), routeCode: '1', warn }).unavailable).toBe(true);
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2027-01-01T17:00:00Z'), routeCode: '1', warn })).toEqual({
      fareIdr: 5000, estimated: false, ruleCode: 'TJ-REG-2027',
    });
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2027-01-01T16:59:00Z'), routeCode: 'JAK01', warn }).fareIdr).toBe(0);
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2027-01-01T17:00:00Z'), routeCode: 'JAK01', warn })).toEqual({
      fareIdr: 2000, estimated: false, unavailable: false, ruleCode: 'TJ-MIKRO-2027',
    });

    // FARE-05 & FARE-06: Standalone on Jan 2, 2027 (BRT Rp5.000, Mikrotrans Rp2.000, Transjabodetabek P11 Rp10.000 estimated)
    const jan2 = new Date('2027-01-02T10:00:00+07:00');
    expect(computeFare('transjakarta', 5, fares, { now: jan2, routeCode: '1', warn }).fareIdr).toBe(5000);
    expect(computeFare('transjakarta', 5, fares, { now: jan2, routeCode: 'JAK01', warn }).fareIdr).toBe(2000);
    expect(computeFare('transjakarta', 5, fares, { now: jan2, routeCode: 'P11', warn })).toEqual({
      fareIdr: 10000, estimated: true, unavailable: false, ruleCode: 'TJ-TRANSJABODETABEK-2027',
    });
  });

  it('FARE-07..14: enforces 3-hour (180 min) intramodal integration across BRT, Non-BRT, Mikrotrans, and Transjabodetabek', () => {
    const jan2 = new Date('2027-01-02T09:00:00+07:00');
    const dep = { ...getWibParts(jan2), date: jan2 };

    // Standalone single-leg TJ-REG-2027 (Rp5.000) and TJ-MIKRO-2027 (Rp2.000) stay exact (fareEstimated: false)
    const soloBrt = mkRide(1, '1', 'transjakarta', 5, 25);
    const pSoloBrt = priceRouteLegs([soloBrt], stopsById, fares, dep);
    expect(pSoloBrt.totalFareIdr).toBe(5000);
    expect(pSoloBrt.fareEstimated).toBe(false);
    expect(collectRouteWarnings([soloBrt], { departInfo: dep }).warnings).not.toContain(TJ_2027_PERGUB31_INTEGRATION_WARNING);

    const soloMikro = mkRide(1, 'JAK01', 'transjakarta', 5, 15);
    const pSoloMikro = priceRouteLegs([soloMikro], stopsById, fares, dep);
    expect(pSoloMikro.totalFareIdr).toBe(2000);
    expect(pSoloMikro.fareEstimated).toBe(false);
    expect(collectRouteWarnings([soloMikro], { departInfo: dep }).warnings).not.toContain(TJ_2027_PERGUB31_INTEGRATION_WARNING);

    // FARE-07: BRT -> BRT within 180 min = Rp5.000 (estimated: true due to unverified intramodal edge clauses)
    const brt1 = mkRide(1, '1', 'transjakarta', 5, 25);
    const brt2 = mkRide(2, '6B', 'transjakarta', 5, 20);
    const p7 = priceRouteLegs([brt1, mkWalk(4), brt2], stopsById, fares, dep);
    expect(p7.totalFareIdr).toBe(5000);
    expect(p7.fareEstimated).toBe(true);
    expect([brt1.est_fare_idr, brt2.est_fare_idr]).toEqual([5000, 0]);

    // FARE-08: BRT -> Transjabodetabek P11 within 180 min = Rp10.000 cap (+Rp5.000 delta)
    const b1 = mkRide(1, '1', 'transjakarta', 5, 25);
    const p11 = mkRide(2, 'P11', 'transjakarta', 5, 45);
    const p8 = priceRouteLegs([b1, mkWalk(3), p11], stopsById, fares, dep);
    expect(p8.totalFareIdr).toBe(10000);
    expect([b1.est_fare_idr, p11.est_fare_idr]).toEqual([5000, 5000]);

    // FARE-09: BRT (5k) -> Mikrotrans (2k) within 180 min = Rp5.000 (0 delta)
    const b2 = mkRide(1, '1', 'transjakarta', 5, 25);
    const m1 = mkRide(2, 'JAK01', 'transjakarta', 5, 15);
    const p9 = priceRouteLegs([b2, mkWalk(3), m1], stopsById, fares, dep);
    expect(p9.totalFareIdr).toBe(5000);
    expect([b2.est_fare_idr, m1.est_fare_idr]).toEqual([5000, 0]);

    // FARE-10: Reverse Mikrotrans (2k) -> BRT (5k) within 180 min = Rp5.000 (+Rp3.000 top-up)
    const m2 = mkRide(1, 'JAK01', 'transjakarta', 5, 15);
    const b3 = mkRide(2, '1', 'transjakarta', 5, 25);
    const p10 = priceRouteLegs([m2, mkWalk(3), b3], stopsById, fares, dep);
    expect(p10.totalFareIdr).toBe(5000);
    expect([m2.est_fare_idr, b3.est_fare_idr]).toEqual([2000, 3000]);

    // FARE-11 & FARE-12: Exactly at 180-minute boundary (inclusive) stays integrated at Rp5.000, marked estimated
    const at180A = mkRide(1, '1', 'transjakarta', 10, 165); // 175m
    const at180B = mkRide(2, '6', 'transjakarta', 5, 20);
    const p12 = priceRouteLegs([at180A, mkWalk(5), at180B], stopsById, fares, dep); // elapsed = 180m
    expect(p12.totalFareIdr).toBe(5000);
    expect(p12.fareEstimated).toBe(true);
    expect([at180A.est_fare_idr, at180B.est_fare_idr]).toEqual([5000, 0]);

    // FARE-13: Beyond 180 minutes (181m) starts a new fare window -> Rp5.000 + Rp5.000 = Rp10.000, marked estimated
    const overA = mkRide(1, '1', 'transjakarta', 10, 166); // 176m
    const overB = mkRide(2, '6', 'transjakarta', 5, 20);
    const p13 = priceRouteLegs([overA, mkWalk(5), overB], stopsById, fares, dep); // elapsed = 181m
    expect(p13.totalFareIdr).toBe(10000);
    expect(p13.fareEstimated).toBe(true);
    expect([overA.est_fare_idr, overB.est_fare_idr]).toEqual([5000, 5000]);

    // FARE-14: Three eligible legs (Mikrotrans -> BRT -> BRT) within 180 min = Rp5.000 total
    const t1 = mkRide(1, 'JAK01', 'transjakarta', 5, 15);
    const t2 = mkRide(2, '1', 'transjakarta', 5, 25);
    const t3 = mkRide(3, '6', 'transjakarta', 5, 20);
    const p14 = priceRouteLegs([t1, mkWalk(3), t2, mkWalk(3), t3], stopsById, fares, dep);
    expect(p14.totalFareIdr).toBe(5000);
    expect([t1.est_fare_idr, t2.est_fare_idr, t3.est_fare_idr]).toEqual([2000, 3000, 0]);
  });

  it('FARE-15..19 & FARE-23: checks cross-operator JakLingko, morning Policy A3, midnight crossing, disclosure & idempotency', async () => {
    const jan2 = new Date('2027-01-02T09:00:00+07:00');
    const depJan2 = { ...getWibParts(jan2), date: jan2 };

    // FARE-15: Non-TJ mode (KRL) breaks TJ intramodal window -> marked estimated + integration disclosure
    const tjA = mkRide(1, '1', 'transjakarta', 5, 20);
    const krl = mkRide(2, 'B', 'krl', 5, 20);
    const tjB = mkRide(3, '6', 'transjakarta', 5, 20);
    const p15 = priceRouteLegs([tjA, krl, tjB], stopsById, fares, depJan2);
    expect(tjA.est_fare_idr).toBe(5000);
    expect(tjB.est_fare_idr).toBe(5000);
    expect(p15.totalFareIdr).toBe(13000);
    expect(p15.fareEstimated).toBe(true);
    expect(collectRouteWarnings([tjA, krl, tjB], { departInfo: depJan2 }).warnings).toContain(TJ_2027_PERGUB31_INTEGRATION_WARNING);

    // Cross-midnight multi-leg TJ on 2027-01-02 23:50 -> 2027-01-03 00:15 WIB -> marked estimated + disclosure
    const lateJan2 = new Date('2027-01-02T23:50:00+07:00');
    const depLateJan2 = { ...getWibParts(lateJan2), date: lateJan2 };
    const midA = mkRide(1, '1', 'transjakarta', 5, 20);
    const midB = mkRide(2, '6', 'transjakarta', 5, 15);
    const pMid = priceRouteLegs([midA, midB], stopsById, fares, depLateJan2);
    expect(pMid.totalFareIdr).toBe(5000);
    expect(pMid.fareEstimated).toBe(true);
    expect(collectRouteWarnings([midA, midB], { departInfo: depLateJan2 }).warnings).toContain(TJ_2027_PERGUB31_INTEGRATION_WARNING);

    // FARE-16: JakLingko cross-operator (TJ BRT Rp5.000 + MRT Rp7.000 = Rp12.000 -> capped <= Rp10.000)
    const tjJk = mkRide(1, '1', 'transjakarta', 5, 20);
    const mrtJk = mkRide(5, 'M', 'mrt', 5, 20);
    mrtJk.from_stop = { id: 5, code: 'M01', name: 'Lebak Bulus', latitude: -6.289, longitude: 106.774 };
    mrtJk.to_stop = { id: 6, code: 'M05', name: 'Blok A', latitude: -6.255, longitude: 106.797 };
    const p16 = priceRouteLegs([tjJk, mrtJk], stopsById, fares, depJan2);
    expect(p16.totalFareIdr).toBe(12000);
    const jk = calculateJakLingkoIntegration([tjJk, mrtJk]);
    expect(jk.applied).toBe(true);
    expect(jk.fare_idr).toBeLessThanOrEqual(10000);

    // FARE-17 (Phase 25A): Pergub 31/2026 Pasal 12 abolished TJ-PAGI -> 06:00 WIB on Jan 2, 2027 is flat Rp5.000 (exact)
    const jan2Pagi = new Date('2027-01-02T06:00:00+07:00');
    const pagiLeg = mkRide(1, '1', 'transjakarta', 5, 15);
    const p17 = priceRouteLegs([pagiLeg], stopsById, fares, { ...getWibParts(jan2Pagi), date: jan2Pagi });
    expect(p17.totalFareIdr).toBe(5000);
    expect(p17.fareEstimated).toBe(false);
    const w17 = collectRouteWarnings([pagiLeg], { departInfo: { ...getWibParts(jan2Pagi), date: jan2Pagi } });
    expect(w17.warnings).not.toContain(TJ_2027_PAGI_UNCERTAIN_WARNING);

    // Phase 25A.3: Full 9 WIB time-boundary matrix across 2026-12-31, 2027-01-01, 2027-01-02, and 2027-03-15
    const warn = () => {};
    const timeMatrix: Array<[string, number | null, string | null, boolean]> = [
      // Historical 2026-12-31 (AMARI 00:00-04:59 Rp3.500, TJ-PAGI 05:00-06:59 Rp2.000, regular 07:00-23:59 Rp3.500)
      ['2026-12-31T00:00:00+07:00', 3500, 'TJ-REG', false],
      ['2026-12-31T04:59:59+07:00', 3500, 'TJ-REG', false],
      ['2026-12-31T05:00:00+07:00', 2000, 'TJ-PAGI', false],
      ['2026-12-31T05:00:01+07:00', 2000, 'TJ-PAGI', false],
      ['2026-12-31T06:59:59+07:00', 2000, 'TJ-PAGI', false],
      ['2026-12-31T07:00:00+07:00', 3500, 'TJ-REG', false],
      ['2026-12-31T23:59:59+07:00', 3500, 'TJ-REG', false],
      // Transitional 2027-01-01 (Nataru Rp1 holiday; both TJ-REG and TJ-PAGI expired -> unavailable all day)
      ['2027-01-01T00:00:00+07:00', null, null, true],
      ['2027-01-01T05:00:00+07:00', null, null, true],
      ['2027-01-01T06:59:59+07:00', null, null, true],
      ['2027-01-01T23:59:59+07:00', null, null, true],
      // Pergub 31/2026 effective 2027-01-02 & later 2027-03-15 (flat 24h Rp5.000 incl. AMARI & morning)
      ['2027-01-02T00:00:00+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T00:00:01+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T04:59:59+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T05:00:00+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T05:00:01+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T06:59:59+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T07:00:00+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-01-02T07:00:01+07:00', 5000, 'TJ-REG-2027', false],
      ['2027-03-15T06:15:00+07:00', 5000, 'TJ-REG-2027', false],
    ];
    for (const [iso, expectedFare, expectedRule, expectedEst] of timeMatrix) {
      const res = computeFare('transjakarta', 5, fares, { now: new Date(iso), routeCode: '1', warn });
      expect(res.fareIdr, `fare at ${iso}`).toBe(expectedFare);
      expect(res.ruleCode, `rule at ${iso}`).toBe(expectedRule);
      expect(res.estimated, `estimated at ${iso}`).toBe(expectedEst);
    }

    // Phase 25A.5: 179m vs 180m vs 181m minute-precision integration boundary
    const at179A = mkRide(1, '1', 'transjakarta', 10, 164); // 174m + 5m walk = 179m
    const at179B = mkRide(2, '6', 'transjakarta', 5, 20);
    const p179 = priceRouteLegs([at179A, mkWalk(5), at179B], stopsById, fares, depJan2);
    expect(p179.totalFareIdr).toBe(5000);
    expect(p179.fareEstimated).toBe(true);

    // Migration 098 idempotency replay
    const sql098 = await readFile(MIGRATION_098, 'utf8');
    await pool.query(sql098);
    await pool.query(sql098);
    const { rows: [pagiRow] } = await pool.query<{ valid_to: string; active_hours: string }>(
      `SELECT to_char(valid_to, 'YYYY-MM-DD') AS valid_to, active_hours FROM fares WHERE code = 'TJ-PAGI'`
    );
    expect(pagiRow.valid_to).toBe('2026-12-31');

    // FARE-18: Midnight crossing Jan 1 23:50 WIB -> Jan 2 00:10 WIB (first leg unavailable on Jan 1, second leg Jan 2)
    const lateJan1 = new Date('2027-01-01T23:50:00+07:00');
    const legBefore = mkRide(1, '1', 'transjakarta', 5, 15);
    const legAfter = mkRide(2, '6', 'transjakarta', 5, 15);
    const p18 = priceRouteLegs([legBefore, legAfter], stopsById, fares, { ...getWibParts(lateJan1), date: lateJan1 });
    expect(legBefore.est_fare_idr).toBeNull();
    expect(p18.fareUnavailable).toBe(true);

    // FARE-23: Pergub 31/2026 integration disclosure on >=2 TJ legs on 2027-01-02
    const d1 = mkRide(1, '1', 'transjakarta', 5, 20);
    const d2 = mkRide(2, '6', 'transjakarta', 5, 20);
    priceRouteLegs([d1, d2], stopsById, fares, depJan2);
    const w23 = collectRouteWarnings([d1, d2], { departInfo: depJan2 });
    expect(w23.warnings).toContain(TJ_2027_PERGUB31_INTEGRATION_WARNING);

    // Migration 095 idempotency replay
    const sql095 = await readFile(MIGRATION_095, 'utf8');
    await pool.query(sql095);
    await pool.query(sql095);
    const { rows } = await pool.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM fares WHERE code IN ('TJ-REG-2027','TJ-MIKRO-2027','TJ-TRANSJABODETABEK-2027')`
    );
    expect(rows[0].cnt).toBe(3);
  });
});
