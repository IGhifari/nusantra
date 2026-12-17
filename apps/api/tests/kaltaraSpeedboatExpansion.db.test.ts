import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { isWitaRegion, regionTimeZone, areRegionsConnected } from '../src/services/region.service.js';

const app = createApp();
const MIGRATION_071 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/071_add_kaltara_tarakan_tanjung_selor_speedboat.sql'
);

const stopIdByExt = new Map<string, number>();

beforeAll(async () => {
  const { rows: dbRows } = await pool.query<{ db: string }>('SELECT current_database() AS db');
  const dbName = dbRows[0]?.db ?? '';
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run integration tests against database "${dbName || 'unknown'}"`);
  }
  const { rows } = await pool.query<{ id: number; external_id: string }>(
    `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
    [['kaltara:speedboat:tengkayu-1', 'kaltara:speedboat:kayan-2', 'kaltim:feri:kariangau']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.6F — Kalimantan Utara Speedboat Expansion (kaltara / SB-TRK-TJS)', () => {
  it('activates kaltara as 23rd WITA region, routes Tarakan <-> Tanjung Selor (07:00-16:10 WITA, 80m, Rp145.000), blocks after-hours, and isolates unmapped fares', async () => {
    expect(isWitaRegion('kaltara')).toBe(true);
    expect(regionTimeZone('kaltara')).toBe('Asia/Makassar');
    expect(areRegionsConnected('kaltara', 'kaltim')).toBe(false);

    const tarakan = stopIdByExt.get('kaltara:speedboat:tengkayu-1');
    const tanjungSelor = stopIdByExt.get('kaltara:speedboat:kayan-2');
    const kariangau = stopIdByExt.get('kaltim:feri:kariangau');
    expect(tarakan).toBeDefined();
    expect(tanjungSelor).toBeDefined();
    expect(kariangau).toBeDefined();

    // Daytime Tarakan -> Tanjung Selor (09:00 WITA -> 15m wait, 80m crossing, Rp145.000)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: tarakan, to: tanjungSelor, region: 'kaltara', depart_at: '2026-12-18T09:00:00+08:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WITA');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('SB-TRK-TJS');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(15);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(80);
    expect(out.body.routes[0].total_est_fare_idr).toBe(145000);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Reverse Tanjung Selor -> Tarakan (14:00 WITA -> 80m crossing, Rp145.000)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: tanjungSelor, to: tarakan, region: 'kaltara', depart_at: '2026-12-18T14:00:00+08:00' })
      .expect(200);
    expect(rev.body.routes[0].legs[0].route_code).toBe('SB-TRK-TJS');
    expect(rev.body.routes[0].total_est_fare_idr).toBe(145000);

    // Strict estimated-boarding boundary checks (07:00-16:10 WITA, 30m headway -> 15m est wait):
    // Latest valid boarding is 15:55 + 15m = 16:10 (arrives 17:30); 15:56 + 15m = 16:11 > 16:10 -> blocked.
    for (const closedTime of [
      '2026-12-18T06:30:00+08:00',
      '2026-12-18T15:56:00+08:00',
      '2026-12-18T16:00:00+08:00',
      '2026-12-18T16:09:00+08:00',
      '2026-12-18T16:10:00+08:00',
      '2026-12-18T16:11:00+08:00',
      '2026-12-18T18:00:00+08:00',
      '2026-12-18T23:30:00+08:00',
    ]) {
      const closed = await request(app)
        .get('/api/routes/plan')
        .query({ from: tarakan, to: tanjungSelor, region: 'kaltara', depart_at: closedTime })
        .expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('07:00');
    }
    for (const openTime of ['2026-12-18T07:00:00+08:00', '2026-12-18T15:50:00+08:00', '2026-12-18T15:55:00+08:00']) {
      const open = await request(app)
        .get('/api/routes/plan')
        .query({ from: tarakan, to: tanjungSelor, region: 'kaltara', depart_at: openTime })
        .expect(200);
      expect(open.body.routes.length).toBeGreaterThanOrEqual(1);
      expect(open.body.routes[0].legs[0].route_code).toBe('SB-TRK-TJS');
      expect(open.body.routes[0].legs[0].est_wait_minutes).toBe(15);
      expect(open.body.routes[0].legs[0].est_ride_minutes).toBe(80);
    }

    // Cross-region kaltara -> kaltim returns HTTP 400
    await request(app)
      .get('/api/routes/plan')
      .query({ from: tarakan, to: kariangau, depart_at: '2026-12-18T09:00:00+08:00' })
      .expect(400);

    // Narrow route-specific fare isolation
    const { rows: kaltaraFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'kaltara' AND is_active = TRUE");
    const mapped = computeFare('kapal_feri', 55, kaltaraFares, { regionCode: 'kaltara', routeCode: 'SB-TRK-TJS' });
    expect(mapped.fareIdr).toBe(145000);
    expect(mapped.ruleCode).toBe('KALTARA-SPEEDBOAT-TRK-TJS');
    const unmapped = computeFare('kapal_feri', 55, kaltaraFares, { regionCode: 'kaltara', routeCode: 'SB-UNMAPPED' });
    expect(unmapped.fareIdr).toBeNull();
    expect(unmapped.unavailable).toBe(true);
  });

  it('keeps migration 071 idempotent (2-pass)', async () => {
    const sql = await readFile(MIGRATION_071, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM regions WHERE status = 'active') regions, (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_service_windows) rsw, (SELECT count(*)::int FROM fares WHERE is_active) fares, (SELECT count(*)::int FROM data_sources) ds"
    );
    await pool.query(sql);
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM regions WHERE status = 'active') regions, (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_service_windows) rsw, (SELECT count(*)::int FROM fares WHERE is_active) fares, (SELECT count(*)::int FROM data_sources) ds"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
