import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';

const app = createApp();
const MIGRATION_075 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/075_add_aceh_airport_shuttle.sql'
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
    [['aceh:bus:baiturrahman', 'aceh:bus:bandara-sim', 'aceh:bus:1301314120']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.7D — Aceh Airport Shuttle (Trans Koetaradja Koridor 2A / TKR-2A)', () => {
  it('routes Baiturrahman <-> Bandara SIM (06:00-18:00 WIB, 15m wait, 35m ride, Rp0 subsidized), enforces closing boundary, and isolates unmapped fares', async () => {
    const city = stopIdByExt.get('aceh:bus:baiturrahman');
    const sim = stopIdByExt.get('aceh:bus:bandara-sim');
    const batoh = stopIdByExt.get('aceh:bus:1301314120');
    expect(city).toBeDefined();
    expect(sim).toBeDefined();
    expect(batoh).toBeDefined();

    // Outbound City -> Bandara SIM (09:00 WIB -> 15m wait, 35m ride, Rp0 NOT fare_unavailable)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: city, to: sim, region: 'aceh', depart_at: '2026-12-19T09:00:00+07:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('TKR-2A');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(15);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(35);
    expect(out.body.routes[0].total_est_fare_idr).toBe(0);
    expect(out.body.routes[0].fare_unavailable).toBeFalsy();

    // Reverse Bandara SIM -> City (14:00 WIB)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: sim, to: city, region: 'aceh', depart_at: '2026-12-19T14:00:00+07:00' })
      .expect(200);
    expect(rev.body.routes[0].legs[0].route_code).toBe('TKR-2A');
    expect(rev.body.routes[0].total_est_fare_idr).toBe(0);

    // Strict boarding boundary: 17:45 + 15m = 18:00 (open), 17:46 + 15m = 18:01 > 18:00 (closed -> next 06:00)
    const lastValid = await request(app)
      .get('/api/routes/plan')
      .query({ from: city, to: sim, region: 'aceh', depart_at: '2026-12-19T17:45:00+07:00' })
      .expect(200);
    expect(lastValid.body.routes.length).toBeGreaterThanOrEqual(1);

    for (const closedTime of ['2026-12-19T05:30:00+07:00', '2026-12-19T17:46:00+07:00', '2026-12-19T20:00:00+07:00']) {
      const closed = await request(app)
        .get('/api/routes/plan')
        .query({ from: city, to: sim, region: 'aceh', depart_at: closedTime })
        .expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('06:00');
    }

    // No artificial transfer to Terminal Bus Batoh (2.95 km away)
    const noTransfer = await request(app)
      .get('/api/routes/plan')
      .query({ from: sim, to: batoh, region: 'aceh', depart_at: '2026-12-19T09:00:00+07:00' })
      .expect(200);
    expect(noTransfer.body.routes).toEqual([]);

    // Narrow route-specific fare isolation: TKR-2A -> Rp0, BA-M -> Rp170.000 preserved, unmapped -> unavailable
    const { rows: acehFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'aceh' AND is_active = TRUE");
    const mapped = computeFare('bus_antarkota', 12, acehFares, { regionCode: 'aceh', routeCode: 'TKR-2A' });
    expect(mapped.fareIdr).toBe(0);
    expect(mapped.unavailable).toBe(false);
    expect(mapped.ruleCode).toBe('ACEH-TKR-2A');
    const baM = computeFare('bus_antarkota', 400, acehFares, { regionCode: 'aceh', routeCode: 'BA-M' });
    expect(baM.fareIdr).toBe(170000);
    expect(baM.unavailable).toBe(false);
    expect(baM.ruleCode).toBe('ACEH-BUS-BATOH-MEDAN');
    const unmapped = computeFare('bus_antarkota', 12, acehFares, { regionCode: 'aceh', routeCode: 'TKR-UNMAPPED' });
    expect(unmapped.fareIdr).toBeNull();
    expect(unmapped.unavailable).toBe(true);
  });

  it('keeps migration 075 idempotent (2-pass)', async () => {
    const sql = await readFile(MIGRATION_075, 'utf8');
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
