import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { areRegionsConnected } from '../src/services/region.service.js';

const app = createApp();
const MIGRATION_072 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/072_add_kalimantan_interregional_connectivity.sql'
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
    [
      [
        'kalsel:damri:gambut',
        'kaltim:bacitra:batu-ampar',
        'kaltim:damri:samarinda',
        'kaltara:speedboat:tengkayu-1',
      ],
    ]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.6G — Kalimantan Interregional Connectivity (DM-BJM-BPN)', () => {
  it('connects kalbar-kalteng-kalsel-kaltim while keeping kaltara isolated, routes Gambut <-> Batu Ampar (Rp310.000), and keeps DM-BJM inactive', async () => {
    expect(areRegionsConnected('kalsel', 'kaltim')).toBe(true);
    expect(areRegionsConnected('kalbar', 'kaltim')).toBe(true);
    expect(areRegionsConnected('kaltara', 'kaltim')).toBe(false);

    const gambut = stopIdByExt.get('kalsel:damri:gambut');
    const batuAmpar = stopIdByExt.get('kaltim:bacitra:batu-ampar');
    const tarakan = stopIdByExt.get('kaltara:speedboat:tengkayu-1');
    expect(gambut).toBeDefined();
    expect(batuAmpar).toBeDefined();
    expect(tarakan).toBeDefined();

    // Outbound Gambut -> Batu Ampar (09:30 WITA -> 10:00 departure, 30m wait, 780m ride, Rp310.000)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: gambut, to: batuAmpar, depart_at: '2026-12-18T09:30:00+08:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WITA');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('DM-BJM-BPN');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(780);
    expect(out.body.routes[0].total_est_fare_idr).toBe(310000);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Inbound Batu Ampar -> Gambut (12:30 WITA -> 13:00 departure, 30m wait, 780m overnight ride, Rp310.000)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: batuAmpar, to: gambut, depart_at: '2026-12-18T12:30:00+08:00' })
      .expect(200);
    expect(rev.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(rev.body.routes[0].legs[0].route_code).toBe('DM-BJM-BPN');
    expect(rev.body.routes[0].legs[0].est_ride_minutes).toBe(780);
    expect(rev.body.routes[0].total_est_fare_idr).toBe(310000);

    // Kaltara remains isolated from Kaltim (HTTP 400)
    await request(app)
      .get('/api/routes/plan')
      .query({ from: tarakan, to: batuAmpar, depart_at: '2026-12-18T09:30:00+08:00' })
      .expect(400);

    // Historical DM-BJM remains inactive
    const dmBjm = await pool.query<{ is_active: boolean }>(
      "SELECT is_active FROM routes WHERE code = 'DM-BJM'"
    );
    expect(dmBjm.rows[0]?.is_active).toBe(false);
  });

  it('keeps migration 072 idempotent (2-pass)', async () => {
    const sql = await readFile(MIGRATION_072, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_stops) rs, (SELECT count(*)::int FROM route_trip_stops) rts, (SELECT count(*)::int FROM data_sources) ds"
    );
    await pool.query(sql);
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_stops) rs, (SELECT count(*)::int FROM route_trip_stops) rts, (SELECT count(*)::int FROM data_sources) ds"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
