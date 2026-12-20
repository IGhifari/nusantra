import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { isWitaRegion, regionTimeZone, areRegionsConnected } from '../src/services/region.service.js';

const app = createApp();
const MIGRATION_073 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/073_add_jambi_damri_connectivity.sql'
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
    [['sumbagsel:damri:alang-alang-lebar', 'jambi:damri:alam-barajo']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.7B — Jambi DAMRI Connectivity (jambi / DM-PLM-JMB)', () => {
  it('activates jambi as 24th WIB region, routes Palembang -> Jambi (20:00 WIB overnight, 540m, Rp150.000), defers reverse, and isolates unmapped fares', async () => {
    expect(isWitaRegion('jambi')).toBe(false);
    expect(regionTimeZone('jambi')).toBe('Asia/Jakarta');
    expect(areRegionsConnected('sumbagsel', 'jambi')).toBe(true);
    expect(areRegionsConnected('jambi', 'kaltim')).toBe(false);

    const palembang = stopIdByExt.get('sumbagsel:damri:alang-alang-lebar');
    const jambi = stopIdByExt.get('jambi:damri:alam-barajo');
    expect(palembang).toBeDefined();
    expect(jambi).toBeDefined();

    // Outbound Palembang -> Jambi (19:30 WIB -> 20:00 departure, 30m wait, 540m overnight ride, Rp150.000)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: palembang, to: jambi, depart_at: '2026-12-18T19:30:00+07:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('DM-PLM-JMB');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(540);
    expect(out.body.routes[0].total_est_fare_idr).toBe(150000);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Exact boundary 20:00 WIB -> 0m wait
    const exact = await request(app)
      .get('/api/routes/plan')
      .query({ from: palembang, to: jambi, depart_at: '2026-12-18T20:00:00+07:00' })
      .expect(200);
    expect(exact.body.routes[0].legs[0].est_wait_minutes).toBe(0);

    // Missed 20:05 WIB -> provisional next_service_at 20:00
    const missed = await request(app)
      .get('/api/routes/plan')
      .query({ from: palembang, to: jambi, depart_at: '2026-12-18T20:05:00+07:00' })
      .expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('20:00');

    // Deferred reverse Jambi -> Palembang -> routes: []
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: jambi, to: palembang, depart_at: '2026-12-18T19:30:00+07:00' })
      .expect(200);
    expect(rev.body.routes).toEqual([]);

    // Narrow route-specific fare isolation (data-driven routes.fare_code)
    const { rows: jambiFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'jambi' AND is_active = TRUE");
    const { rows: [routeRow] } = await pool.query("SELECT fare_code FROM routes WHERE code = 'DM-PLM-JMB' AND is_active = TRUE");
    const mapped = computeFare('damri', 260, jambiFares, {
      regionCode: 'jambi',
      routeCode: 'DM-PLM-JMB',
      fareCode: routeRow?.fare_code ?? null,
    });
    expect(mapped.fareIdr).toBe(150000);
    expect(mapped.ruleCode).toBe('JAMBI-DAMRI-PLM-JMB');
    const unmapped = computeFare('damri', 260, jambiFares, { regionCode: 'jambi', routeCode: 'DM-JMB-UNMAPPED', fareCode: null });
    expect(unmapped.fareIdr).toBeNull();
    expect(unmapped.unavailable).toBe(true);
  });

  it('keeps migration 073 idempotent (2-pass)', async () => {
    const sql = await readFile(MIGRATION_073, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM regions WHERE status = 'active') regions, (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_trip_stops) rts, (SELECT count(*)::int FROM fares WHERE is_active) fares, (SELECT count(*)::int FROM data_sources) ds"
    );
    await pool.query(sql);
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM regions WHERE status = 'active') regions, (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_trip_stops) rts, (SELECT count(*)::int FROM fares WHERE is_active) fares, (SELECT count(*)::int FROM data_sources) ds"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
