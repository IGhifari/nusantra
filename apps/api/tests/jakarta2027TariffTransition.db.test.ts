import { access, readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { calculateJakLingkoIntegration, computeFare } from '../src/services/fare.service.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import { compareRoutes } from '../src/services/routing/sorting.js';
import {
  collectRouteWarnings,
  NATARU_RP1_PROMO_WARNING,
  TJ_2027_PAGI_UNCERTAIN_WARNING,
  TJ_2027_TARIFF_UNAVAILABLE_WARNING,
} from '../src/services/routing/summarize/warnings.js';
import { getWibParts } from '../src/utils/wibTime.js';
import type { FareRow } from '../src/types/db.js';
import type { NetworkStop, RideLeg, RouteSummary } from '../src/services/routing/types.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const MIGRATION_091 = new URL('../../../db/migrations/091_update_jakarta_2027_fare_validity.sql', import.meta.url);
const REPO_ROOT = new URL('../../../', import.meta.url);
const app = createApp();

function mkStop(id: number, code: string, mode: string, regionCode = 'jabodetabek'): NetworkStop {
  return { id, code, name: code, mode, region_code: regionCode, latitude: -6.2, longitude: 106.8, metadata: {} };
}

function mkRideLeg(
  id: number,
  mode: string,
  routeCode: string,
  fromCode: string,
  toCode: string,
  overrides: Partial<RideLeg> = {}
): RideLeg {
  return {
    type: 'ride',
    mode,
    region_code: 'jabodetabek',
    route_id: id,
    direction_id: 0,
    route_code: routeCode,
    route_name: `${mode.toUpperCase()} ${routeCode}`,
    color_hex: '#000',
    from_stop: { id, code: fromCode, name: fromCode, latitude: -6.2, longitude: 106.8 },
    to_stop: { id: id + 1, code: toCode, name: toCode, latitude: -6.2, longitude: 106.8 },
    stops: [],
    stop_count: 1,
    distance_km: 5,
    est_wait_minutes: 5,
    est_ride_minutes: 15,
    hours_assumed: false,
    service_warning: null,
    ...overrides,
  };
}

describeDb('Phase 16.3D / 16.3D.1: Jakarta 2027 tariff transition, Nataru Rp1 promo, & provenance (migration 091)', () => {
  const stopByExt = new Map<string, number>();
  let fares: FareRow[] = [];

  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    invalidateNetworkCache();
    const { rows } = await pool.query<{ id: string; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
      [[
        'tj:P00017', 'tj:G00016',
        'tj:B08181P', 'tj:B08174P',
        'mrt:M01', 'mrt:M05', 'mrt:M06', 'mrt:M13',
        'lrt:LJ01', 'lrt:LJ05',
        'lrt:JB01', 'lrt:JB05',
        'krl:B01', 'krl:B05',
      ]]
    );
    for (const r of rows) stopByExt.set(r.external_id, Number(r.id));
    fares = (await pool.query<FareRow>(`SELECT * FROM fares WHERE is_active = TRUE`)).rows;
  });

  const plan = (fromExt: string, toExt: string, departAt: string, extra: Record<string, string> = {}) =>
    request(app).get('/api/routes/plan').query({
      from: stopByExt.get(fromExt),
      to: stopByExt.get(toExt),
      depart_at: departAt,
      ...extra,
    });

  it('enforces Policy A2 for TJ-REG/P11 regular hours, Policy A3 for TJ-PAGI morning hours, and Nataru Rp1 date gating', async () => {
    // Dec 23, 2026: normal Rp3.500, NO Nataru Rp1 promo notice
    const dec23 = await plan('tj:P00017', 'tj:G00016', '2026-12-23T10:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(dec23.body.routes[0].total_est_fare_idr).toBe(3500);
    expect(dec23.body.routes[0].fare_unavailable).toBeUndefined();
    expect(dec23.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    // Dec 24, 25, 31, 2026: Rp3.500 + Nataru Rp1 notice (totals exclude promo)
    for (const dt of ['2026-12-24T10:00:00+07:00', '2026-12-25T10:00:00+07:00', '2026-12-31T10:00:00+07:00']) {
      const res = await plan('tj:P00017', 'tj:G00016', dt, { modes: 'transjakarta' }).expect(200);
      expect(res.body.routes[0].total_est_fare_idr).toBe(3500);
      expect(res.body.routes[0].warnings).toContain(NATARU_RP1_PROMO_WARNING);
    }

    // Dec 26 & Dec 30, 2026: intervening non-promo dates -> NO Nataru Rp1 notice
    for (const dt of ['2026-12-26T10:00:00+07:00', '2026-12-30T10:00:00+07:00']) {
      const res = await plan('tj:P00017', 'tj:G00016', dt, { modes: 'transjakarta' }).expect(200);
      expect(res.body.routes[0].total_est_fare_idr).toBe(3500);
      expect(res.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);
    }

    // Dec 31 morning (06:00 WIB) -> TJ-PAGI Rp2.000 (not uncertain yet)
    const dec31Pagi = await plan('tj:P00017', 'tj:G00016', '2026-12-31T06:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(dec31Pagi.body.routes[0].total_est_fare_idr).toBe(2000);
    expect(dec31Pagi.body.routes[0].warnings).not.toContain(TJ_2027_PAGI_UNCERTAIN_WARNING);

    // Jan 1, 2027 regular (10:00 WIB): TJ-REG unavailable (never leaks TJ-PAGI Rp2.000 or Rp0!) + transition + Nataru Rp1
    const jan1 = await plan('tj:P00017', 'tj:G00016', '2027-01-01T10:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(jan1.body.routes[0].total_est_fare_idr).toBeNull();
    expect(jan1.body.routes[0].fare_unavailable).toBe(true);
    expect(jan1.body.routes[0].warnings).toContain(NATARU_RP1_PROMO_WARNING);
    expect(jan1.body.routes[0].warnings).toContain(TJ_2027_TARIFF_UNAVAILABLE_WARNING);

    // Jan 2, 2027 regular (10:00 WIB): Pergub 31/2026 TJ-REG-2027 Rp5.000 active, NO Nataru Rp1, NO unavailable warning
    const jan2 = await plan('tj:P00017', 'tj:G00016', '2027-01-02T10:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(jan2.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(jan2.body.routes[0].fare_unavailable).toBeUndefined();
    expect(jan2.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);
    expect(jan2.body.routes[0].warnings).not.toContain(TJ_2027_TARIFF_UNAVAILABLE_WARNING);

    // Jan 2, 2027 morning (06:00 WIB): Pergub 31/2026 Pasal 12 abolished TJ-PAGI -> flat Rp5.000 (TJ-REG-2027), NOT Rp2.000
    const jan2Pagi = await plan('tj:P00017', 'tj:G00016', '2027-01-02T06:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(jan2Pagi.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(jan2Pagi.body.routes[0].fare_estimated).toBe(false);
    expect(jan2Pagi.body.routes[0].warnings).not.toContain(TJ_2027_PAGI_UNCERTAIN_WARNING);

    // Transjabodetabek P11: Rp3.500 on Dec 31, fare_unavailable on Jan 1, Pergub 31/2026 Rp10.000 (estimated) on Jan 2
    const p11Dec31 = await plan('tj:B08181P', 'tj:B08174P', '2026-12-31T10:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(p11Dec31.body.routes[0].total_est_fare_idr).toBe(3500);
    const p11Jan1 = await plan('tj:B08181P', 'tj:B08174P', '2027-01-01T10:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(p11Jan1.body.routes[0].total_est_fare_idr).toBeNull();
    expect(p11Jan1.body.routes[0].fare_unavailable).toBe(true);
    const p11Jan2 = await plan('tj:B08181P', 'tj:B08174P', '2027-01-02T10:00:00+07:00', { modes: 'transjakarta' }).expect(200);
    expect(p11Jan2.body.routes[0].total_est_fare_idr).toBe(10000);
    expect(p11Jan2.body.routes[0].fare_estimated).toBe(true);
    expect(p11Jan2.body.routes[0].fare_unavailable).toBeUndefined();
  });

  it('preserves MRT Jakarta, LRT Jakarta, LRT Jabodebek, and KRL fares on Jan 1-2 and excludes Mikrotrans & non-DKI modes from Nataru Rp1', async () => {
    const mrtJan1 = await plan('mrt:M01', 'mrt:M05', '2027-01-01T10:00:00+07:00', { modes: 'mrt' }).expect(200);
    expect(mrtJan1.body.routes[0].total_est_fare_idr).toBe(7000);
    expect(mrtJan1.body.routes[0].warnings).toContain(NATARU_RP1_PROMO_WARNING);

    const mrtJan2 = await plan('mrt:M01', 'mrt:M05', '2027-01-02T10:00:00+07:00', { modes: 'mrt' }).expect(200);
    expect(mrtJan2.body.routes[0].total_est_fare_idr).toBe(7000);
    expect(mrtJan2.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    const ljJan1 = await plan('lrt:LJ01', 'lrt:LJ05', '2027-01-01T10:00:00+07:00', { modes: 'lrt' }).expect(200);
    expect(ljJan1.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(ljJan1.body.routes[0].warnings).toContain(NATARU_RP1_PROMO_WARNING);

    const ljJan2 = await plan('lrt:LJ01', 'lrt:LJ05', '2027-01-02T10:00:00+07:00', { modes: 'lrt' }).expect(200);
    expect(ljJan2.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(ljJan2.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    const jbJan1 = await plan('lrt:JB01', 'lrt:JB05', '2027-01-01T10:00:00+07:00', { modes: 'lrt' }).expect(200);
    expect(jbJan1.body.routes[0].total_est_fare_idr).toBeGreaterThan(0);
    expect(jbJan1.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    const krlJan1 = await plan('krl:B01', 'krl:B05', '2027-01-01T10:00:00+07:00', { modes: 'krl' }).expect(200);
    expect(krlJan1.body.routes[0].total_est_fare_idr).toBe(3000);
    expect(krlJan1.body.routes[0].warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    // JT-02: Mikrotrans (JAK01) stays Rp0 and NEVER receives Nataru Rp1 promo notice
    const mikroFare = computeFare('transjakarta', 4, fares, { now: new Date('2026-12-24T10:00:00+07:00'), routeCode: 'JAK01', warn: () => {} });
    expect(mikroFare).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'TJ-MIKRO' });
    const dec24Date = new Date('2026-12-24T10:00:00+07:00');
    const mikroLeg = mkRideLeg(10, 'transjakarta', 'JAK01', 'J01', 'J02', { route_name: 'Mikrotrans JAK01', est_fare_idr: 0 });
    const mikroWarnings = collectRouteWarnings([mikroLeg], { departInfo: { ...getWibParts(dec24Date), date: dec24Date } });
    expect(mikroWarnings.warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    // Regional route on Dec 24 NEVER receives Jakarta Nataru Rp1 notice
    const regionalLeg = mkRideLeg(20, 'bus_antarkota', 'TKR-2A', 'A01', 'A02', { region_code: 'aceh', est_fare_idr: 0 });
    const regionalWarnings = collectRouteWarnings([regionalLeg], { departInfo: { ...getWibParts(dec24Date), date: dec24Date } });
    expect(regionalWarnings.warnings).not.toContain(NATARU_RP1_PROMO_WARNING);

    // Overnight WIB boarding across Dec 30 23:50 -> Dec 31 00:10 triggers Nataru Rp1 on leg 2
    const dec30Late = new Date('2026-12-30T23:50:00+07:00');
    const krlBefore = mkRideLeg(30, 'krl', 'B', 'B01', 'B05', { est_fare_idr: 3000, est_wait_minutes: 5, est_ride_minutes: 15 });
    const tjAfterMidnight = mkRideLeg(31, 'transjakarta', '1', 'P00017', 'G00016', { est_fare_idr: 3500 });
    const overnightWarnings = collectRouteWarnings([krlBefore, tjAfterMidnight], {
      departInfo: { ...getWibParts(dec30Late), date: dec30Late },
    });
    expect(overnightWarnings.warnings).toContain(NATARU_RP1_PROMO_WARNING);
  });

  it('verifies JT-04 cheapest ranking, connecting unavailable TJ legs, JakLingko before/after transition, and expired MRT/LRT isolation', async () => {
    const warn = () => {};
    // WIB midnight boundary: 2026-12-31 23:55 WIB (Rp3.500) vs 2027-01-01 00:05 WIB (unavailable)
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2026-12-31T16:55:00Z'), warn })).toEqual({
      fareIdr: 3500, estimated: false, ruleCode: 'TJ-REG',
    });
    expect(computeFare('transjakarta', 5, fares, { now: new Date('2026-12-31T17:05:00Z'), warn })).toEqual({
      fareIdr: null, estimated: true, unavailable: true, ruleCode: null,
    });

    // Live API sort=cheapest on 2027-01-01 (Blok M -> Bundaran HI): known MRT Rp8.000 outranks unavailable TJ
    const cheapestJan1 = await plan('mrt:M06', 'mrt:M13', '2027-01-01T10:00:00+07:00', { sort: 'cheapest' }).expect(200);
    expect(cheapestJan1.body.routes[0].total_est_fare_idr).toBe(8000);
    expect(cheapestJan1.body.routes[0].fare_unavailable).toBeUndefined();

    // Connecting TJ -> TJ legs on 2027-01-01 (transitional day): BOTH legs have est_fare_idr=null (second leg is NEVER 0)
    const stopsById = new Map<number, NetworkStop>([
      [1, mkStop(1, 'P00017', 'transjakarta')],
      [2, mkStop(2, 'G00016', 'transjakarta')],
      [3, mkStop(3, 'G00012', 'transjakarta')],
      [4, mkStop(4, 'M01', 'mrt')],
      [5, mkStop(5, 'M05', 'mrt')],
      [6, mkStop(6, 'LJ01', 'lrt')],
      [7, mkStop(7, 'LJ05', 'lrt')],
    ]);
    const jan1Date = new Date('2027-01-01T10:00:00+07:00');
    const jan2Date = new Date('2027-01-02T10:00:00+07:00');
    const tj1 = mkRideLeg(1, 'transjakarta', '1', 'P00017', 'G00016');
    const tj2 = mkRideLeg(2, 'transjakarta', '6', 'G00016', 'G00012');
    const tjChain = priceRouteLegs([tj1, tj2], stopsById, fares, { ...getWibParts(jan1Date), date: jan1Date });
    expect(tj1.est_fare_idr).toBeNull();
    expect(tj2.est_fare_idr).toBeNull();
    expect(tjChain.fareUnavailable).toBe(true);
    expect(tjChain.totalFareIdr).toBeNull();

    // Historical TJ BRT + MRT on 2026-12-31 -> JakLingko applies (Rp3.500 + Rp7.000 = Rp10.500 -> capped)
    const dec31Date = new Date('2026-12-31T10:00:00+07:00');
    const histMrt = mkRideLeg(4, 'mrt', 'M', 'M01', 'M05');
    const histTj = mkRideLeg(1, 'transjakarta', '1', 'P00017', 'G00016');
    const histPriced = priceRouteLegs([histMrt, histTj], stopsById, fares, { ...getWibParts(dec31Date), date: dec31Date });
    expect(histPriced.fareUnavailable).toBe(false);
    expect(histPriced.totalFareIdr).toBe(10500);
    const histJk = calculateJakLingkoIntegration([histMrt, histTj]);
    expect(histJk.applied).toBe(true);
    expect(histJk.fare_idr).toBeLessThan(10500);

    // TJ BRT + MRT on transitional 2027-01-01 -> unavailable, JakLingko NOT applied
    const jan1Mrt = mkRideLeg(4, 'mrt', 'M', 'M01', 'M05');
    const jan1Tj = mkRideLeg(1, 'transjakarta', '1', 'P00017', 'G00016');
    const jan1TjMrt = priceRouteLegs([jan1Mrt, jan1Tj], stopsById, fares, { ...getWibParts(jan1Date), date: jan1Date });
    expect(jan1TjMrt.fareUnavailable).toBe(true);
    expect(jan1TjMrt.totalFareIdr).toBeNull();
    expect(calculateJakLingkoIntegration([jan1Mrt, jan1Tj]).applied).toBe(false);

    // TJ BRT + MRT on 2027-01-02 (Pergub 31/2026 Rp5.000 + Rp7.000 = Rp12.000) -> JakLingko RESUMES
    const postMrt = mkRideLeg(4, 'mrt', 'M', 'M01', 'M05');
    const postTj = mkRideLeg(1, 'transjakarta', '1', 'P00017', 'G00016');
    const postTjMrt = priceRouteLegs([postMrt, postTj], stopsById, fares, { ...getWibParts(jan2Date), date: jan2Date });
    expect(postTjMrt.fareUnavailable).toBe(false);
    expect(postTjMrt.totalFareIdr).toBe(12000);
    expect(calculateJakLingkoIntegration([postMrt, postTj]).applied).toBe(true);

    // TJ BRT + LRT Jakarta on transitional 2027-01-01 -> unavailable, JakLingko NOT applied
    const postLj = mkRideLeg(6, 'lrt', 'LJ', 'LJ01', 'LJ05');
    const postTj2 = mkRideLeg(1, 'transjakarta', '1', 'P00017', 'G00016');
    const postTjLj = priceRouteLegs([postLj, postTj2], stopsById, fares, { ...getWibParts(jan1Date), date: jan1Date });
    expect(postTjLj.fareUnavailable).toBe(true);
    expect(postTjLj.totalFareIdr).toBeNull();
    expect(calculateJakLingkoIntegration([postLj, postTj2]).applied).toBe(false);

    // Unaffected MRT + LRT Jakarta on 2027-01-02 -> both known (Rp7.000 + Rp5.000 = Rp12.000), JakLingko STILL applies
    const mrtOk = mkRideLeg(4, 'mrt', 'M', 'M01', 'M05');
    const ljOk = mkRideLeg(6, 'lrt', 'LJ', 'LJ01', 'LJ05');
    const mrtLjPriced = priceRouteLegs([mrtOk, ljOk], stopsById, fares, { ...getWibParts(jan2Date), date: jan2Date });
    expect(mrtLjPriced.fareUnavailable).toBe(false);
    expect(mrtLjPriced.totalFareIdr).toBe(12000);
    const mrtLjJk = calculateJakLingkoIntegration([mrtOk, ljOk]);
    expect(mrtLjJk.applied).toBe(true);
    expect(mrtLjJk.fare_idr).toBeLessThan(12000);

    // Cheapest ranking comparator: known fare outranks null fare
    const mkSummary = (totalFare: number | null, totalMinutes: number): RouteSummary => ({
      label: 'estimasi',
      total_est_minutes: totalMinutes,
      total_est_fare_idr: totalFare,
      normal_est_fare_idr: totalFare,
      jaklingko: { applied: false, fare_idr: null, normal_eligible_fare_idr: 0, savings_idr: 0, modes: [], distance_km: 0, duration_minutes: 0, max_duration_minutes: 180 },
      fare_estimated: totalFare === null,
      ...(totalFare === null ? { fare_unavailable: true } : {}),
      has_assumed_hours: false,
      warnings: [],
      est_arrival_wib: null,
      est_arrival_local: null,
      est_arrival_at: null,
      arrival_zone_label: null,
      total_distance_km: 5,
      transfer_count: 0,
      legs: [],
    });
    expect(compareRoutes(mkSummary(7000, 30), mkSummary(null, 20), 'cheapest')).toBeLessThan(0);

    // Expired LRT Jakarta with active Sumatera Selatan LRT (SMB-LRT-REG) present must return unavailable (zero cross-region leak)
    expect(fares.some((f) => f.code === 'SMB-LRT-REG' && f.is_active)).toBe(true);
    const expiredLrtJkt = fares.map((f) => (f.code === 'LRT-JKT' ? { ...f, valid_to: '2026-12-31' } : f));
    expect(computeFare('lrt', 5, expiredLrtJkt, { now: jan2Date, routeCode: 'LJ', service: 'lrt_jakarta', warn }).unavailable).toBe(true);
    const expiredMrt = fares.map((f) => (f.code === 'MRT-REG' ? { ...f, valid_to: '2026-12-31' } : f));
    expect(computeFare('mrt', 5, expiredMrt, { now: jan2Date, fromCode: 'M01', toCode: 'M05', warn }).unavailable).toBe(true);
  });

  it('verifies persisted Pergub 31/2026 TJ-REG-2027 activates on 2027-01-02 while preserving 2026-12-31 Rp3.500 and 2027-01-01 unavailable', async () => {
    const { rows } = await pool.query<FareRow>(`SELECT * FROM fares WHERE is_active = TRUE`);
    expect(computeFare('transjakarta', 5, rows, { now: new Date('2026-12-31T10:00:00+07:00'), warn: () => {} })).toEqual({
      fareIdr: 3500, estimated: false, ruleCode: 'TJ-REG',
    });
    expect(computeFare('transjakarta', 5, rows, { now: new Date('2027-01-01T10:00:00+07:00'), warn: () => {} })).toEqual({
      fareIdr: null, estimated: true, unavailable: true, ruleCode: null,
    });
    expect(computeFare('transjakarta', 5, rows, { now: new Date('2027-01-02T10:00:00+07:00'), warn: () => {} })).toEqual({
      fareIdr: 5000, estimated: false, ruleCode: 'TJ-REG-2027',
    });
  });

  it('verifies JT-05 provenance registration, source document existence, and migration 091 2-pass idempotency', async () => {
    const sql = await readFile(MIGRATION_091, 'utf8');
    // Replay 091 inside a rolled-back transaction so migration 095 updates survive.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query(sql);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }

    const { rows: fareRows } = await pool.query<{ code: string; valid_to: string | null }>(
      `SELECT code, to_char(valid_to, 'YYYY-MM-DD') AS valid_to FROM fares WHERE code IN ('TJ-REG','TJ-REG-2027','TJ-PAGI','TJ-MIKRO','TJ-MIKRO-2027','TJ-TRANSJABODETABEK-2027','MRT-REG','LRT-JKT') ORDER BY code`
    );
    expect(Object.fromEntries(fareRows.map((r) => [r.code, r.valid_to]))).toEqual({
      'LRT-JKT': null,
      'MRT-REG': null,
      'TJ-MIKRO': '2027-01-01',
      'TJ-MIKRO-2027': null,
      'TJ-PAGI': '2026-12-31',
      'TJ-REG': '2026-12-31',
      'TJ-REG-2027': null,
      'TJ-TRANSJABODETABEK-2027': null,
    });

    const { rows: dsRows } = await pool.query<{ code: string; status: string; source_url: string; doc_path: string }>(
      `SELECT code, status, source_url, doc_path FROM data_sources WHERE code = 'fare-jakarta-2027-transition'`
    );
    expect(dsRows).toHaveLength(1);
    expect(dsRows[0].status).toBe('verified');
    expect(dsRows[0].source_url).toBe('https://jdih.jakarta.go.id/dokumen/detail/15203/peraturan-gubernur-nomor-31-tahun-2026tentang-tarif-layanan-angkutan-penumpang-umum-transjakarta');
    expect(dsRows[0].doc_path).toBe('data/jakarta_2027_tariff_transition_sources.md');
    await expect(access(new URL(dsRows[0].doc_path, REPO_ROOT))).resolves.toBeUndefined();
  });
});
