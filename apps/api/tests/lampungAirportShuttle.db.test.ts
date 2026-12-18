import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';

const app = createApp();
const MIGRATION_074 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/074_add_lampung_airport_shuttle.sql'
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
    [['sumbagsel:bus:radin-inten-2', 'sumbagsel:damri:154318847', 'sumbagsel:ka:TNK']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.7C — Lampung Airport Shuttle (TLP-TKG)', () => {
  it('routes Radin Inten II <-> Tanjung Karang (04:30-21:00 WIB, 30m wait, 55m ride, Rp25.000), enforces closing boundary, connects to KAI TNK, and isolates unmapped fares', async () => {
    const airport = stopIdByExt.get('sumbagsel:bus:radin-inten-2');
    const tkg = stopIdByExt.get('sumbagsel:damri:154318847');
    const kaTnk = stopIdByExt.get('sumbagsel:ka:TNK');
    expect(airport).toBeDefined();
    expect(tkg).toBeDefined();
    expect(kaTnk).toBeDefined();

    // Outbound Airport -> Tanjung Karang (09:00 WIB -> 30m wait, 55m ride, Rp25.000)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: airport, to: tkg, region: 'sumbagsel', depart_at: '2026-12-18T09:00:00+07:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('TLP-TKG');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(55);
    expect(out.body.routes[0].total_est_fare_idr).toBe(25000);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Reverse Tanjung Karang -> Airport (14:00 WIB)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: tkg, to: airport, region: 'sumbagsel', depart_at: '2026-12-18T14:00:00+07:00' })
      .expect(200);
    expect(rev.body.routes[0].legs[0].route_code).toBe('TLP-TKG');
    expect(rev.body.routes[0].total_est_fare_idr).toBe(25000);

    // Onward multimodal Airport -> Stasiun Tanjungkarang (via existing <=205m walking transfer)
    const toRail = await request(app)
      .get('/api/routes/plan')
      .query({ from: airport, to: kaTnk, region: 'sumbagsel', depart_at: '2026-12-18T09:00:00+07:00' })
      .expect(200);
    expect(toRail.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(toRail.body.routes[0].legs[0].route_code).toBe('TLP-TKG');

    // Strict boarding boundary: 20:30 + 30m = 21:00 (open), 20:31 + 30m = 21:01 > 21:00 (closed -> next 04:30)
    const lastValid = await request(app)
      .get('/api/routes/plan')
      .query({ from: airport, to: tkg, region: 'sumbagsel', depart_at: '2026-12-18T20:30:00+07:00' })
      .expect(200);
    expect(lastValid.body.routes.length).toBeGreaterThanOrEqual(1);

    for (const closedTime of ['2026-12-18T04:00:00+07:00', '2026-12-18T20:31:00+07:00', '2026-12-18T22:00:00+07:00']) {
      const closed = await request(app)
        .get('/api/routes/plan')
        .query({ from: airport, to: tkg, region: 'sumbagsel', depart_at: closedTime })
        .expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('04:30');
    }

    // Narrow route-specific fare isolation
    const { rows: sumbagselFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'sumbagsel' AND is_active = TRUE");
    const mapped = computeFare('bus_antarkota', 25, sumbagselFares, { regionCode: 'sumbagsel', routeCode: 'TLP-TKG' });
    expect(mapped.fareIdr).toBe(25000);
    expect(mapped.ruleCode).toBe('SUMBAGSEL-BUS-BANDARA-TKG');
    const unmapped = computeFare('bus_antarkota', 25, sumbagselFares, { regionCode: 'sumbagsel', routeCode: 'TLP-UNMAPPED' });
    expect(unmapped.fareIdr).toBeNull();
    expect(unmapped.unavailable).toBe(true);
  });

  it('keeps migration 074 idempotent (2-pass)', async () => {
    const sql = await readFile(MIGRATION_074, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_service_windows) rsw, (SELECT count(*)::int FROM fares WHERE is_active) fares, (SELECT count(*)::int FROM data_sources) ds"
    );
    await pool.query(sql);
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_service_windows) rsw, (SELECT count(*)::int FROM fares WHERE is_active) fares, (SELECT count(*)::int FROM data_sources) ds"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
