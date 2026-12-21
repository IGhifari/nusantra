import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { isWitRegion, regionTimeZone } from '../src/services/region.service.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('sorongBelibis.db.test.ts');
const MIGRATION_084 = new URL('../../../db/migrations/084_add_sorong_waisai_belibis_service.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Papua / Sorong–Raja Ampat (sorong, WIT) — PT Belibis Papua Mandiri (migration 084)', () => {
  let app: DbRouteTestHarness['app'];
  let plan: DbRouteTestHarness['plan'];

  beforeAll(async () => {
    ({ app, plan } = await createDbRouteTestHarness(dbUrl));
  });

  afterAll(async () => {
    await pool.end();
  });

  it('activates sorong as an independent WIT (Asia/Jayapura) region with limited_corridor coverage and isolates it from Maluku/Jabodetabek', async () => {
    expect(isWitRegion('sorong')).toBe(true);
    expect(regionTimeZone('sorong')).toBe('Asia/Jayapura');

    const res = await request(app).get('/api/regions').expect(200);
    const sorong = res.body.regions.find((r: { code: string }) => r.code === 'sorong');
    expect(sorong).toBeTruthy();
    expect(sorong.name).toBe('Sorong–Raja Ampat');
    expect(sorong.timezone).toBe('Asia/Jayapura');
    expect(sorong.coverage).toMatchObject({
      classification: 'limited_corridor',
      served_active_routes: 1,
      served_stops: 2,
    });

    // Strict cross-region isolation vs Malut, Maluku, Jabodetabek -> HTTP 400
    expect((await plan('sorong:feri:waisai', 'malut:feri:ahmad-yani', '2026-12-21T13:30:00+09:00')).status).toBe(400);
    expect((await plan('sorong:feri:pelabuhan-rakyat', 'maluku:feri:hunimua', '2026-12-21T08:30:00+09:00')).status).toBe(400);
    expect((await plan('sorong:feri:waisai', 'krl:B09', '2026-12-21T13:30:00+09:00')).status).toBe(400);
  });

  it('plans Waisai -> Sorong daily at 14:00 WIT (13:59/14:00 boardable, 14:01 missed, UTC 05:00->07:00Z, est. 16:00 WIT, Rp175.000)', async () => {
    // 13:59 WIT -> boards 14:00 WIT (05:00Z), arrives est. 16:00 WIT (07:00Z)
    const before = await plan('sorong:feri:waisai', 'sorong:feri:pelabuhan-rakyat', '2026-12-21T13:59:00+09:00').expect(200);
    expect(before.body.depart_zone_label).toBe('WIT');
    expect(before.body.depart_at).toBe('2026-12-21T13:59:00+09:00');
    expect(before.body.routes).toHaveLength(1);
    const route = before.body.routes[0];
    expect(route).toMatchObject({
      total_est_fare_idr: 175000,
      fare_estimated: true,
      est_arrival_local: '16:00',
      est_arrival_at: '2026-12-21T16:00:00+09:00',
      arrival_zone_label: 'WIT',
      transfer_count: 0,
    });
    expect(new Date(route.est_arrival_at).toISOString()).toBe('2026-12-21T07:00:00.000Z');
    expect(route.legs[0]).toMatchObject({
      route_code: 'BELIBIS-WAI-SOQ',
      mode: 'kapal_feri',
      est_wait_minutes: 1,
      est_ride_minutes: 120,
    });
    expect(route.legs[0].distance_km).toBeGreaterThan(70);
    expect(route.legs[0].distance_km).toBeLessThan(75);
    expect(route.warnings.join(' ')).toContain('2–3 jam');
    expect(route.warnings.join(' ')).toContain('domestik umum');
    expect(route.warnings.join(' ')).toContain('estimasi garis lurus');

    // Exact 14:00 WIT boarding (05:00Z)
    const exact = await plan('sorong:feri:waisai', 'sorong:feri:pelabuhan-rakyat', '2026-12-21T05:00:00Z').expect(200);
    expect(exact.body.routes).toHaveLength(1);
    expect(exact.body.routes[0].legs[0].est_wait_minutes).toBe(0);
    expect(exact.body.routes[0].est_arrival_at).toBe('2026-12-21T16:00:00+09:00');

    // 14:01 WIT missed -> next service tomorrow 14:00 WIT
    const missed = await plan('sorong:feri:waisai', 'sorong:feri:pelabuhan-rakyat', '2026-12-21T14:01:00+09:00').expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('14:00');
    expect(missed.body.service_notice).toContain('2026-12-22');
    expect(missed.body.service_notice).toContain('WIT');

    // Daily service_days=127 verified on Sunday too
    const sun = await plan('sorong:feri:waisai', 'sorong:feri:pelabuhan-rakyat', '2026-12-27T13:30:00+09:00').expect(200);
    expect(sun.body.routes).toHaveLength(1);
    expect(sun.body.routes[0].est_arrival_local).toBe('16:00');
  });

  it('plans Sorong -> Waisai daily at 09:00 WIT (08:59/09:00 boardable, 09:01 missed, est. 11:00 WIT) and enforces valid_from=2026-09-01', async () => {
    const before = await plan('sorong:feri:pelabuhan-rakyat', 'sorong:feri:waisai', '2026-12-21T08:59:00+09:00').expect(200);
    expect(before.body.routes).toHaveLength(1);
    expect(before.body.routes[0]).toMatchObject({
      total_est_fare_idr: 175000,
      fare_estimated: true,
      est_arrival_local: '11:00',
      est_arrival_at: '2026-12-21T11:00:00+09:00',
      arrival_zone_label: 'WIT',
    });
    expect(before.body.routes[0].legs[0]).toMatchObject({
      route_code: 'BELIBIS-WAI-SOQ',
      est_wait_minutes: 1,
      est_ride_minutes: 120,
    });

    // Exact 09:00 WIT (00:00Z)
    const exact = await plan('sorong:feri:pelabuhan-rakyat', 'sorong:feri:waisai', '2026-12-21T00:00:00Z').expect(200);
    expect(exact.body.routes).toHaveLength(1);
    expect(exact.body.routes[0].legs[0].est_wait_minutes).toBe(0);
    expect(exact.body.routes[0].est_arrival_at).toBe('2026-12-21T11:00:00+09:00');

    // 09:01 WIT missed -> no fabricated 14:00 Sorong->Waisai trip; next service tomorrow 09:00 WIT
    const missed = await plan('sorong:feri:pelabuhan-rakyat', 'sorong:feri:waisai', '2026-12-21T09:01:00+09:00').expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('09:00');
    expect(missed.body.service_notice).toContain('2026-12-22');

    // Inclusive valid_from boundary: 2026-09-01 active, 2026-08-31 inactive
    const onValidFrom = await plan('sorong:feri:pelabuhan-rakyat', 'sorong:feri:waisai', '2026-09-01T08:30:00+09:00').expect(200);
    expect(onValidFrom.body.routes).toHaveLength(1);

    const beforeValidFrom = await plan('sorong:feri:pelabuhan-rakyat', 'sorong:feri:waisai', '2026-08-31T08:30:00+09:00').expect(200);
    expect(beforeValidFrom.body.routes).toEqual([]);
  });

  it('isolates SORONG-BELIBIS-DOMESTIC fare without leaking into Cantika or ASDP ferries', async () => {
    const { rows: sorongFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'sorong' AND is_active = TRUE");
    const sorongRes = computeFare('kapal_feri', 72.37, sorongFares, {
      regionCode: 'sorong',
      routeCode: 'BELIBIS-WAI-SOQ',
      fareCode: 'SORONG-BELIBIS-DOMESTIC',
      now: new Date('2026-12-21T14:00:00+09:00'),
    });
    expect(sorongRes).toMatchObject({
      fareIdr: 175000,
      estimated: true,
      unavailable: false,
      ruleCode: 'SORONG-BELIBIS-DOMESTIC',
    });

    // Existing Maluku fares remain untouched
    const cantika = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-21T06:50:00+09:00').expect(200);
    expect(cantika.body.routes[0].total_est_fare_idr).toBe(65000);
    const hunimua = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T08:00:00+09:00').expect(200);
    expect(hunimua.body.routes[0].total_est_fare_idr).toBe(27500);
  });

  it('keeps migration 084 idempotent (2-pass) with stable counts and zero unsupported transfers', async () => {
    const sql = await readFile(MIGRATION_084, 'utf8');
    const snapshot = async () =>
      (
        await pool.query(`
          SELECT
            (SELECT count(*)::int FROM regions WHERE status = 'active') AS regions,
            (SELECT count(*)::int FROM routes WHERE is_active) AS routes,
            (SELECT count(*)::int FROM stops WHERE is_active) AS stops,
            (SELECT count(*)::int FROM route_trip_stops) AS rts,
            (SELECT count(*)::int FROM fares WHERE is_active) AS fares,
            (SELECT count(*)::int FROM data_sources) AS ds,
            (SELECT count(*)::int FROM transfers t JOIN stops s ON s.id IN (t.from_stop_id, t.to_stop_id) WHERE s.region_code = 'sorong') AS sorong_transfers
        `)
      ).rows[0];
    const before = await snapshot();
    expect(before.sorong_transfers).toBe(0);
    await pool.query(sql);
    await pool.query(sql);
    expect(await snapshot()).toEqual(before);
  });
});
