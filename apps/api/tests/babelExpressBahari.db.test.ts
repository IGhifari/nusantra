import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { areRegionsConnected, regionTimeZone } from '../src/services/region.service.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('babelExpressBahari.db.test.ts');
const MIGRATION_088 = new URL('../../../db/migrations/088_add_babel_express_bahari_connectivity.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Bangka Belitung (babel, WIB) — Express Bahari Pangkalbalam–Tanjung Pandan (migration 088)', () => {
  let app: DbRouteTestHarness['app'];
  let plan: DbRouteTestHarness['plan'];

  beforeAll(async () => {
    ({ app, plan } = await createDbRouteTestHarness(dbUrl));
  });

  afterAll(async () => {
    await pool.end();
  });

  it('activates babel as isolated WIB region #31 discovered via regions=all and rejects cross-region routing', async () => {
    expect(regionTimeZone('babel')).toBe('Asia/Jakarta');
    expect(areRegionsConnected('babel', 'sumbagsel')).toBe(false);
    expect(areRegionsConnected('babel', 'kepri')).toBe(false);
    expect(areRegionsConnected('babel', 'jabodetabek')).toBe(false);

    const regRes = await request(app).get('/api/regions').expect(200);
    expect(regRes.body.regions.filter((r: { status: string }) => r.status === 'active')).toHaveLength(31);
    const babel = regRes.body.regions.find((r: { code: string }) => r.code === 'babel');
    expect(babel).toBeTruthy();
    expect(babel.name).toBe('Bangka Belitung');
    expect(babel.timezone).toBe('Asia/Jakarta');
    expect(babel.coverage).toMatchObject({
      classification: 'limited_corridor',
      served_active_routes: 1,
      served_stops: 2,
    });

    // Automatically discoverable through national regions=all beyond 30-region CSV limit
    const searchRes = await request(app).get('/api/stops').query({ regions: 'all', q: 'Pangkalbalam', limit: 10 }).expect(200);
    expect(searchRes.body.stops.some((s: { external_id: string }) => s.external_id === 'babel:feri:pangkalbalam')).toBe(true);

    // Strict cross-region isolation -> HTTP 400
    expect((await plan('babel:feri:pangkalbalam', 'sumbagsel:lrt:DJKA', '2026-12-23T12:30:00+07:00')).status).toBe(400);
    expect((await plan('babel:feri:tanjung-pandan', 'kepri:feri:telaga-punggur', '2026-12-23T06:30:00+07:00')).status).toBe(400);
    expect((await plan('babel:feri:pangkalbalam', 'krl:B09', '2026-12-23T12:30:00+07:00')).status).toBe(400);
  });

  it('plans bidirectional Mon/Wed/Fri/Sun schedules (PGK 13:00->17:30, TJQ 07:00->11:30 WIB, 270m, unavailable fare, warnings)', async () => {
    // Direction 0: Pangkalbalam -> Tanjung Pandan (Wed 2026-12-23 12:59 WIB -> 13:00 dep, 17:30 arr)
    const outBefore = await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-23T12:59:00+07:00').expect(200);
    expect(outBefore.body.depart_zone_label).toBe('WIB');
    expect(outBefore.body.routes).toHaveLength(1);
    const r0 = outBefore.body.routes[0];
    expect(r0).toMatchObject({
      total_est_fare_idr: 260000,
      fare_estimated: true,
      est_arrival_local: '17:30',
      est_arrival_at: '2026-12-23T17:30:00+07:00',
      arrival_zone_label: 'WIB',
      transfer_count: 0,
    });
    expect(r0.fare_unavailable).toBeUndefined();
    expect(r0.legs[0]).toMatchObject({
      route_code: 'EB-PGK-TJQ',
      mode: 'kapal_feri',
      est_wait_minutes: 1,
      est_ride_minutes: 270,
    });
    expect(r0.legs[0].distance_km).toBeGreaterThan(178);
    expect(r0.legs[0].distance_km).toBeLessThan(185);
    expect(r0.warnings.join(' ')).toContain('4,5–5 jam');
    expect(r0.warnings.join(' ')).toContain('Express Bahari Mobile');
    expect(r0.warnings.join(' ')).toContain('estimasi garis lurus');

    // Exact 13:00 WIB boarding (06:00Z)
    const outExact = await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-23T06:00:00Z').expect(200);
    expect(outExact.body.routes).toHaveLength(1);
    expect(outExact.body.routes[0].legs[0].est_wait_minutes).toBe(0);

    // 13:01 WIB missed on Wed -> next active day Fri 2026-12-25 13:00 WIB
    const outMissed = await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-23T13:01:00+07:00').expect(200);
    expect(outMissed.body.routes).toEqual([]);
    expect(outMissed.body.next_service_at).toBe('13:00');
    expect(outMissed.body.service_notice).toContain('2026-12-25');

    // Direction 1: Tanjung Pandan -> Pangkalbalam (Sun 2026-12-27 06:59/07:00 WIB -> 11:30 WIB, 07:01 missed -> Mon 2026-12-28)
    const revBefore = await plan('babel:feri:tanjung-pandan', 'babel:feri:pangkalbalam', '2026-12-27T06:59:00+07:00').expect(200);
    expect(revBefore.body.routes).toHaveLength(1);
    expect(revBefore.body.routes[0]).toMatchObject({
      total_est_fare_idr: 260000,
      fare_estimated: true,
      est_arrival_local: '11:30',
      est_arrival_at: '2026-12-27T11:30:00+07:00',
    });
    expect(revBefore.body.routes[0].fare_unavailable).toBeUndefined();
    const revExact = await plan('babel:feri:tanjung-pandan', 'babel:feri:pangkalbalam', '2026-12-27T00:00:00Z').expect(200);
    expect(revExact.body.routes[0].legs[0].est_wait_minutes).toBe(0);
    const revMissed = await plan('babel:feri:tanjung-pandan', 'babel:feri:pangkalbalam', '2026-12-27T07:01:00+07:00').expect(200);
    expect(revMissed.body.routes).toEqual([]);
    expect(revMissed.body.next_service_at).toBe('07:00');
    expect(revMissed.body.service_notice).toContain('2026-12-28');
  });

  it('enforces Mon/Wed/Fri/Sun calendar (excludes Tue/Thu/Sat) and valid_from=2026-12-01 boundary', async () => {
    // Active Mon & Fri
    expect((await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-21T12:30:00+07:00').expect(200)).body.routes).toHaveLength(1);
    expect((await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-25T12:30:00+07:00').expect(200)).body.routes).toHaveLength(1);

    // Inactive Tue (2026-12-22), Thu (2026-12-24), Sat (2026-12-26)
    const tue = await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-22T12:00:00+07:00').expect(200);
    expect(tue.body.routes).toEqual([]);
    expect(tue.body.service_notice).toContain('2026-12-23');
    expect((await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-24T12:00:00+07:00').expect(200)).body.routes).toEqual([]);
    expect((await plan('babel:feri:tanjung-pandan', 'babel:feri:pangkalbalam', '2026-12-26T06:30:00+07:00').expect(200)).body.routes).toEqual([]);

    // valid_from=2026-12-01 boundary (first active Wed 2026-12-02 active; prior Mon 2026-11-30 inactive)
    expect((await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-02T12:30:00+07:00').expect(200)).body.routes).toHaveLength(1);
    expect((await plan('babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-11-30T12:30:00+07:00').expect(200)).body.routes).toEqual([]);
  });

  it('prices babel with its own estimated fare without borrowing Kepri/Sorong/Maluku ferry fares', async () => {
    const { rows: ferryFares } = await pool.query("SELECT * FROM fares WHERE mode = 'kapal_feri' AND is_active = TRUE");
    expect(
      computeFare('kapal_feri', 181.43, ferryFares, {
        regionCode: 'babel',
        routeCode: 'EB-PGK-TJQ',
        fareCode: 'BABEL-EXPRESS-BAHARI-EXEC',
      })
    ).toEqual({ fareIdr: 260000, estimated: true, unavailable: false, ruleCode: 'BABEL-EXPRESS-BAHARI-EXEC' });

    expect(
      computeFare('kapal_feri', 10.38, ferryFares, {
        regionCode: 'kepri',
        routeCode: 'FERI-BATAM-BINTAN',
        fareCode: 'KEPRI-ASDP-BATAM-BINTAN',
      })
    ).toMatchObject({ fareIdr: 27000, ruleCode: 'KEPRI-ASDP-BATAM-BINTAN' });
  });

  it('keeps migration 088 idempotent with zero artificial transfers and real data_sources records', async () => {
    const snapshot = async () => {
      const { rows } = await pool.query(`
        SELECT
          (SELECT count(*)::int FROM stops WHERE region_code = 'babel' AND is_active = TRUE) AS stops,
          (SELECT count(*)::int FROM routes WHERE region_code = 'babel' AND is_active = TRUE) AS routes,
          (SELECT count(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.external_id = 'babel:feri:express-bahari-pgk-tjq') AS route_stops,
          (SELECT count(*)::int FROM route_trip_stops ts JOIN routes r ON r.id = ts.route_id WHERE r.external_id = 'babel:feri:express-bahari-pgk-tjq') AS trip_stops,
          (SELECT count(*)::int FROM data_sources WHERE region_code = 'babel') AS sources,
          (SELECT count(*)::int FROM transfers t JOIN stops s ON s.id IN (t.from_stop_id, t.to_stop_id) WHERE s.region_code = 'babel') AS transfers
      `);
      return rows[0];
    };

    const before = await snapshot();
    expect(before).toEqual({
      stops: 2,
      routes: 1,
      route_stops: 4,
      trip_stops: 4,
      sources: 2,
      transfers: 0,
    });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query((await readFile(MIGRATION_088, 'utf8')).replace(/^(?:BEGIN|COMMIT);\r?$/gm, ''));
      const after = await client.query(`
        SELECT
          (SELECT count(*)::int FROM stops WHERE region_code = 'babel' AND is_active = TRUE) AS stops,
          (SELECT count(*)::int FROM routes WHERE region_code = 'babel' AND is_active = TRUE) AS routes,
          (SELECT count(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.external_id = 'babel:feri:express-bahari-pgk-tjq') AS route_stops,
          (SELECT count(*)::int FROM route_trip_stops ts JOIN routes r ON r.id = ts.route_id WHERE r.external_id = 'babel:feri:express-bahari-pgk-tjq') AS trip_stops,
          (SELECT count(*)::int FROM data_sources WHERE region_code = 'babel') AS sources,
          (SELECT count(*)::int FROM transfers t JOIN stops s ON s.id IN (t.from_stop_id, t.to_stop_id) WHERE s.region_code = 'babel') AS transfers
      `);
      expect(after.rows[0]).toEqual(before);
    } finally {
      await client.query('ROLLBACK').catch(() => {});
      client.release();
    }
  });
});
