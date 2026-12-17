import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();
const MIGRATION_065 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/065_add_timor_kupang_transit.sql'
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
    [['timor:feri:tenau', 'timor:feri:baa', 'lombok:feri:lembar']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.5F — Timor & Kupang Express Bahari Transit', () => {
  it('routes Kupang (Tenau) <-> Rote (Ba\'a) in both directions in WITA with estimated fare and provisional timing', async () => {
    const tenau = stopIdByExt.get('timor:feri:tenau');
    const baa = stopIdByExt.get('timor:feri:baa');
    expect(tenau).toBeDefined();
    expect(baa).toBeDefined();

    // Forward: 08:30 WITA -> boards EB-KPG-09 (09:00 -> 11:15, 30m wait, 135m ride)
    const fwd = await request(app)
      .get('/api/routes/plan')
      .query({ from: tenau, to: baa, region: 'timor', depart_at: '2026-12-18T08:30:00+08:00' })
      .expect(200);
    expect(fwd.body.depart_zone_label).toBe('WITA');
    expect(fwd.body.routes.length).toBeGreaterThanOrEqual(1);
    const fwdBest = fwd.body.routes[0];
    expect(fwdBest.total_est_fare_idr).toBe(187000);
    expect(fwdBest.fare_estimated).toBe(true);
    expect(fwdBest.legs[0].route_code).toBe('EB-KPG');
    expect(fwdBest.legs[0].est_wait_minutes).toBe(30);
    expect(fwdBest.legs[0].est_ride_minutes).toBe(135);

    // Reverse: 11:30 WITA -> boards EB-BAA-12 (12:00 -> 14:15, 30m wait, 135m ride)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: baa, to: tenau, region: 'timor', depart_at: '2026-12-18T11:30:00+08:00' })
      .expect(200);
    expect(rev.body.depart_zone_label).toBe('WITA');
    expect(rev.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(rev.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(rev.body.routes[0].legs[0].est_ride_minutes).toBe(135);

    // Missed departure (09:05 WITA from Tenau) -> provisional next-service 09:00 next day
    const missed = await request(app)
      .get('/api/routes/plan')
      .query({ from: tenau, to: baa, region: 'timor', depart_at: '2026-12-18T09:05:00+08:00' })
      .expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('09:00');
  });

  it('keeps timor isolated from lombok (HTTP 400) and keeps migration 065 idempotent', async () => {
    const cross = await request(app)
      .get('/api/routes/plan')
      .query({
        from: stopIdByExt.get('timor:feri:tenau'),
        to: stopIdByExt.get('lombok:feri:lembar'),
        depart_at: '2026-12-18T08:30:00+08:00',
      });
    expect(cross.status).toBe(400);

    const sql = await readFile(MIGRATION_065, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops"
    );
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
