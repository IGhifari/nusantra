import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();
const MIGRATION_067 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/067_add_kalbar_damri_expansion.sql'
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
    [['kalbar:damri:ambawang', 'kalbar:damri:singkawang', 'kalbar:damri:sintang', 'kalteng:damri:wagara']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.6B — Kalimantan Barat DAMRI Expansion', () => {
  it('routes Ambawang -> Singkawang (240m) and Ambawang <-> Sintang (480m) with unavailable dynamic fare and deferred reverse Singkawang', async () => {
    const ambawang = stopIdByExt.get('kalbar:damri:ambawang');
    const singkawang = stopIdByExt.get('kalbar:damri:singkawang');
    const sintang = stopIdByExt.get('kalbar:damri:sintang');
    expect(ambawang).toBeDefined();
    expect(singkawang).toBeDefined();
    expect(sintang).toBeDefined();

    // Ambawang -> Singkawang (07:30 WIB -> 08:00 departure, 30m wait, 240m ride, fare_unavailable)
    const skw = await request(app)
      .get('/api/routes/plan')
      .query({ from: ambawang, to: singkawang, region: 'kalbar', depart_at: '2026-12-18T07:30:00+07:00' })
      .expect(200);
    expect(skw.body.depart_zone_label).toBe('WIB');
    expect(skw.body.routes.length).toBeGreaterThanOrEqual(1);
    const skwLeg = skw.body.routes[0].legs[0];
    expect(skwLeg.route_code).toBe('DM-PNK-SKW');
    expect(skwLeg.est_wait_minutes).toBe(30);
    expect(skwLeg.est_ride_minutes).toBe(240);
    expect(skwLeg.est_fare_idr).toBe(110000);
    expect(skw.body.routes[0].total_est_fare_idr).toBe(110000);
    expect(skw.body.routes[0].fare_estimated).toBe(true);
    expect(skw.body.routes[0].fare_unavailable).toBeUndefined();

    // Exact boundary 08:00 WIB -> 0m wait, 240m ride
    const skwExact = await request(app)
      .get('/api/routes/plan')
      .query({ from: ambawang, to: singkawang, region: 'kalbar', depart_at: '2026-12-18T08:00:00+07:00' })
      .expect(200);
    expect(skwExact.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(skwExact.body.routes[0].legs[0].est_wait_minutes).toBe(0);
    expect(skwExact.body.routes[0].legs[0].est_ride_minutes).toBe(240);

    // Deferred reverse direction Singkawang -> Ambawang must not fabricate a route
    const skwRev = await request(app)
      .get('/api/routes/plan')
      .query({ from: singkawang, to: ambawang, region: 'kalbar', depart_at: '2026-12-18T07:30:00+07:00' })
      .expect(200);
    expect(skwRev.body.routes).toEqual([]);

    // Ambawang -> Sintang (07:30 WIB -> 08:00 departure, 30m wait, 480m ride, fare_unavailable)
    const stgOut = await request(app)
      .get('/api/routes/plan')
      .query({ from: ambawang, to: sintang, region: 'kalbar', depart_at: '2026-12-18T07:30:00+07:00' })
      .expect(200);
    expect(stgOut.body.depart_zone_label).toBe('WIB');
    expect(stgOut.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(stgOut.body.routes[0].legs[0].route_code).toBe('DM-PNK-STG');
    expect(stgOut.body.routes[0].legs[0].est_ride_minutes).toBe(480);
    expect(stgOut.body.routes[0].legs[0].est_fare_idr).toBe(160000);
    expect(stgOut.body.routes[0].total_est_fare_idr).toBe(160000);
    expect(stgOut.body.routes[0].fare_estimated).toBe(true);
    expect(stgOut.body.routes[0].fare_unavailable).toBeUndefined();

    // Sintang -> Ambawang (07:30 WIB -> 08:00 departure, 30m wait, 480m ride)
    const stgIn = await request(app)
      .get('/api/routes/plan')
      .query({ from: sintang, to: ambawang, region: 'kalbar', depart_at: '2026-12-18T07:30:00+07:00' })
      .expect(200);
    expect(stgIn.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(stgIn.body.routes[0].legs[0].route_code).toBe('DM-PNK-STG');
    expect(stgIn.body.routes[0].legs[0].est_ride_minutes).toBe(480);

    // Missed 08:00 departure (08:05 WIB) -> provisional next-day 08:00
    const missed = await request(app)
      .get('/api/routes/plan')
      .query({ from: ambawang, to: singkawang, region: 'kalbar', depart_at: '2026-12-18T08:05:00+07:00' })
      .expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('08:00');
  });

  it('connects Sintang -> Palangka Raya via shared Ambawang terminal and keeps migration 067 idempotent (2-pass)', async () => {
    const onward = await request(app)
      .get('/api/routes/plan')
      .query({
        from: stopIdByExt.get('kalbar:damri:sintang'),
        to: stopIdByExt.get('kalteng:damri:wagara'),
        depart_at: '2026-12-18T07:30:00+07:00',
      })
      .expect(200);
    expect(onward.body.depart_zone_label).toBe('WIB');
    expect(onward.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(onward.body.routes[0].legs.map((l: { route_code: string }) => l.route_code)).toEqual([
      'DM-PNK-STG',
      'DM-PNK-PR',
    ]);

    const sql = await readFile(MIGRATION_067, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_stops) rs, (SELECT count(*)::int FROM route_trip_stops) rts"
    );
    await pool.query(sql);
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM route_stops) rs, (SELECT count(*)::int FROM route_trip_stops) rts"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
