import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { isWitRegion, regionTimeZone } from '../src/services/region.service.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('cenderawasihAsdp.db.test.ts');
const MIGRATION_085 = new URL('../../../db/migrations/085_add_cenderawasih_asdp_masirei_service.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Papua / Teluk Cenderawasih (cenderawasih, WIT) — ASDP KMP Masirei (migration 085)', () => {
  let app: DbRouteTestHarness['app'];
  let plan: DbRouteTestHarness['plan'];

  beforeAll(async () => {
    ({ app, plan } = await createDbRouteTestHarness(dbUrl));
  });

  afterAll(async () => {
    await pool.end();
  });

  it('activates cenderawasih as an independent WIT (Asia/Jayapura) region with limited_corridor coverage and isolates it from Sorong/Maluku/Jabodetabek', async () => {
    expect(isWitRegion('cenderawasih')).toBe(true);
    expect(regionTimeZone('cenderawasih')).toBe('Asia/Jayapura');

    const res = await request(app).get('/api/regions').expect(200);
    const cenderawasih = res.body.regions.find((r: { code: string }) => r.code === 'cenderawasih');
    expect(cenderawasih).toBeTruthy();
    expect(cenderawasih.name).toBe('Teluk Cenderawasih');
    expect(cenderawasih.timezone).toBe('Asia/Jayapura');
    expect(cenderawasih.coverage).toMatchObject({
      classification: 'limited_corridor',
      served_active_routes: 1,
      served_stops: 3,
    });

    // Strict cross-region isolation vs Sorong, Maluku, Jabodetabek -> HTTP 400
    expect((await plan('cenderawasih:feri:serui', 'sorong:feri:waisai', '2026-12-22T12:30:00+09:00')).status).toBe(400);
    expect((await plan('cenderawasih:feri:nabire-asdp', 'maluku:feri:hunimua', '2026-12-22T12:30:00+09:00')).status).toBe(400);
    expect((await plan('cenderawasih:feri:serui', 'krl:B09', '2026-12-22T12:30:00+09:00')).status).toBe(400);
  });

  it('plans Tuesday Serui -> Waren (13:00->16:00 WIT), Waren -> Nabire overnight (19:00->06:00+1 WIT), and through-trip Serui -> Nabire with 3h Waren dwell', async () => {
    // 1. Serui -> Waren (Tuesday 2026-12-22 12:30 WIT -> boards 13:00, arrives 16:00 WIT / 07:00Z)
    const seruiWaren = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:waren', '2026-12-22T12:30:00+09:00').expect(200);
    expect(seruiWaren.body.depart_zone_label).toBe('WIT');
    expect(seruiWaren.body.routes).toHaveLength(1);
    const sw = seruiWaren.body.routes[0];
    expect(sw).toMatchObject({
      total_est_fare_idr: null,
      fare_unavailable: true,
      fare_estimated: true,
      est_arrival_local: '16:00',
      est_arrival_at: '2026-12-22T16:00:00+09:00',
      arrival_zone_label: 'WIT',
      transfer_count: 0,
    });
    expect(new Date(sw.est_arrival_at).toISOString()).toBe('2026-12-22T07:00:00.000Z');
    expect(sw.legs[0]).toMatchObject({
      route_code: 'ASDP-MASIREI',
      mode: 'kapal_feri',
      est_wait_minutes: 30,
      est_ride_minutes: 180,
    });
    expect(sw.legs[0].distance_km).toBeGreaterThan(38);
    expect(sw.legs[0].distance_km).toBeLessThan(42);
    expect(sw.warnings.join(' ')).toContain('KMP Masirei');
    expect(sw.warnings.join(' ')).toContain('Tarif resmi 2026 belum tersedia');
    expect(sw.warnings.join(' ')).toContain('estimasi garis lurus');

    // 2. Waren -> Nabire overnight (Tuesday 2026-12-22 18:30 WIT -> boards 19:00 WIT, arrives Wednesday 2026-12-23 06:00 WIT / 2026-12-22T21:00Z)
    const warenNabire = await plan('cenderawasih:feri:waren', 'cenderawasih:feri:nabire-asdp', '2026-12-22T18:30:00+09:00').expect(200);
    expect(warenNabire.body.routes).toHaveLength(1);
    const wn = warenNabire.body.routes[0];
    expect(wn).toMatchObject({
      total_est_fare_idr: null,
      fare_unavailable: true,
      est_arrival_local: '06:00',
      est_arrival_at: '2026-12-23T06:00:00+09:00',
      arrival_zone_label: 'WIT',
      transfer_count: 0,
    });
    expect(new Date(wn.est_arrival_at).toISOString()).toBe('2026-12-22T21:00:00.000Z');
    expect(wn.legs[0]).toMatchObject({
      route_code: 'ASDP-MASIREI',
      est_wait_minutes: 30,
      est_ride_minutes: 660,
    });
    expect(wn.legs[0].distance_km).toBeGreaterThan(145);
    expect(wn.legs[0].distance_km).toBeLessThan(150);

    // 3. Through-trip Serui -> Nabire (exact 13:00 WIT / 04:00Z -> Wednesday 06:00 WIT, 1020 min incl. 3h Waren dwell)
    const through = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:nabire-asdp', '2026-12-22T04:00:00Z').expect(200);
    expect(through.body.routes).toHaveLength(1);
    expect(through.body.routes[0]).toMatchObject({
      total_est_fare_idr: null,
      fare_unavailable: true,
      est_arrival_local: '06:00',
      est_arrival_at: '2026-12-23T06:00:00+09:00',
      total_est_minutes: 1020,
      transfer_count: 0,
    });
  });

  it('enforces Tuesday-only calendar, departure boundaries, valid_from=2026-11-01, and unsupported reverse direction', async () => {
    // Missed 13:01 WIT on Tuesday -> no route, next service next Tuesday 2026-12-29 13:00 WIT
    const missed = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:waren', '2026-12-22T13:01:00+09:00').expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('13:00');
    expect(missed.body.service_notice).toContain('2026-12-29');

    // Non-Tuesday (Monday 2026-12-21 & Wednesday 2026-12-23) -> no route
    const mon = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:waren', '2026-12-21T12:00:00+09:00').expect(200);
    expect(mon.body.routes).toEqual([]);
    expect(mon.body.service_notice).toContain('2026-12-22');

    const wed = await plan('cenderawasih:feri:waren', 'cenderawasih:feri:nabire-asdp', '2026-12-23T18:00:00+09:00').expect(200);
    expect(wed.body.routes).toEqual([]);

    // valid_from=2026-11-01 boundary (first Tuesday 2026-11-03 active; prior Tuesday 2026-10-27 inactive)
    const onValid = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:waren', '2026-11-03T12:30:00+09:00').expect(200);
    expect(onValid.body.routes).toHaveLength(1);
    const beforeValid = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:waren', '2026-10-27T12:30:00+09:00').expect(200);
    expect(beforeValid.body.routes).toEqual([]);

    // Unsupported reverse direction (Nabire -> Serui and Waren -> Serui) -> empty routes
    const rev1 = await plan('cenderawasih:feri:nabire-asdp', 'cenderawasih:feri:serui', '2026-12-22T08:00:00+09:00').expect(200);
    expect(rev1.body.routes).toEqual([]);
    const rev2 = await plan('cenderawasih:feri:waren', 'cenderawasih:feri:serui', '2026-12-22T08:00:00+09:00').expect(200);
    expect(rev2.body.routes).toEqual([]);
  });

  it('keeps cenderawasih fare unavailable without borrowing Sorong Belibis or Maluku ASDP fares', async () => {
    const { rows: allFerryFares } = await pool.query("SELECT * FROM fares WHERE mode = 'kapal_feri' AND is_active = TRUE");
    const cendRes = computeFare('kapal_feri', 39.79, allFerryFares, {
      regionCode: 'cenderawasih',
      routeCode: 'ASDP-MASIREI',
      fareCode: null,
    });
    expect(cendRes).toEqual({
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    });

    // Sorong Belibis Rp175.000 remains intact
    const sorongRes = computeFare('kapal_feri', 72.37, allFerryFares, {
      regionCode: 'sorong',
      routeCode: 'BELIBIS-WAI-SOQ',
      fareCode: 'SORONG-BELIBIS-DOMESTIC',
    });
    expect(sorongRes).toMatchObject({
      fareIdr: 175000,
      estimated: true,
      unavailable: false,
      ruleCode: 'SORONG-BELIBIS-DOMESTIC',
    });
  });

  it('keeps migration 085 idempotent with zero artificial transfers and real data_sources records', async () => {
    const snapshot = async () => {
      const { rows } = await pool.query(`
        SELECT
          (SELECT count(*)::int FROM stops WHERE region_code = 'cenderawasih' AND is_active = TRUE) AS stops,
          (SELECT count(*)::int FROM routes WHERE region_code = 'cenderawasih' AND is_active = TRUE) AS routes,
          (SELECT count(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.external_id = 'cenderawasih:feri:asdp-masirei-sru-wrn-nbx') AS route_stops,
          (SELECT count(*)::int FROM route_trip_stops ts JOIN routes r ON r.id = ts.route_id WHERE r.external_id = 'cenderawasih:feri:asdp-masirei-sru-wrn-nbx') AS trip_stops,
          (SELECT count(*)::int FROM data_sources WHERE region_code = 'cenderawasih') AS sources,
          (SELECT count(*)::int FROM transfers t JOIN stops s ON s.id IN (t.from_stop_id, t.to_stop_id) WHERE s.region_code = 'cenderawasih') AS transfers
      `);
      return rows[0];
    };

    const before = await snapshot();
    expect(before).toEqual({
      stops: 3,
      routes: 1,
      route_stops: 3,
      trip_stops: 3,
      sources: 2,
      transfers: 0,
    });

    await pool.query(await readFile(MIGRATION_085, 'utf8'));
    expect(await snapshot()).toEqual(before);
  });
});
