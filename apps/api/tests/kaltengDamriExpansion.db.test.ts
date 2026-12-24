import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();
const MIGRATION_068 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/068_add_kalteng_damri_expansion.sql'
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
        'kalteng:damri:wagara',
        'kalteng:damri:pangkalan-bun',
        'kalteng:damri:sampit',
        'kalsel:bbk:gambut-barakat',
      ],
    ]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.6C — Kalimantan Tengah DAMRI Expansion (DM-PR-PKB)', () => {
  it('routes W.A. Gara <-> Pangkalan Bun with direction-specific WIB schedules, 630m ride, and isolated unavailable fare', async () => {
    const wagara = stopIdByExt.get('kalteng:damri:wagara');
    const pkb = stopIdByExt.get('kalteng:damri:pangkalan-bun');
    expect(wagara).toBeDefined();
    expect(pkb).toBeDefined();

    // Outbound: W.A. Gara -> Pangkalan Bun (07:30 WIB -> 08:00 departure, 30m wait, 630m ride, fare_unavailable)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: wagara, to: pkb, region: 'kalteng', depart_at: '2026-12-18T07:30:00+07:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    const outLeg = out.body.routes[0].legs[0];
    expect(outLeg.route_code).toBe('DM-PR-PKB');
    expect(outLeg.est_wait_minutes).toBe(30);
    expect(outLeg.est_ride_minutes).toBe(630);
    expect(outLeg.est_fare_idr).toBe(220000);
    expect(out.body.routes[0].total_est_fare_idr).toBe(220000);
    expect(out.body.routes[0].fare_estimated).toBe(true);
    expect(out.body.routes[0].fare_unavailable).toBeUndefined();

    // Exact boundary 08:00 WIB -> 0m wait
    const outExact = await request(app)
      .get('/api/routes/plan')
      .query({ from: wagara, to: pkb, region: 'kalteng', depart_at: '2026-12-18T08:00:00+07:00' })
      .expect(200);
    expect(outExact.body.routes[0].legs[0].est_wait_minutes).toBe(0);

    // Missed outbound after all daily departures (20:05 WIB) -> provisional next_service_at 08:00
    const outMissed = await request(app)
      .get('/api/routes/plan')
      .query({ from: wagara, to: pkb, region: 'kalteng', depart_at: '2026-12-18T20:05:00+07:00' })
      .expect(200);
    expect(outMissed.body.routes).toEqual([]);
    expect(outMissed.body.next_service_at).toBe('08:00');

    // Inbound: Pangkalan Bun -> W.A. Gara (18:30 WIB -> 19:00 departure, 30m wait, 630m overnight ride)
    const inbound = await request(app)
      .get('/api/routes/plan')
      .query({ from: pkb, to: wagara, region: 'kalteng', depart_at: '2026-12-18T18:30:00+07:00' })
      .expect(200);
    expect(inbound.body.depart_zone_label).toBe('WIB');
    expect(inbound.body.routes.length).toBeGreaterThanOrEqual(1);
    const inLeg = inbound.body.routes[0].legs[0];
    expect(inLeg.route_code).toBe('DM-PR-PKB');
    expect(inLeg.est_wait_minutes).toBe(30);
    expect(inLeg.est_ride_minutes).toBe(630);
    expect(inLeg.est_fare_idr).toBe(220000);
    expect(inbound.body.routes[0].fare_estimated).toBe(true);
    expect(inbound.body.routes[0].fare_unavailable).toBeUndefined();

    // Missed inbound 19:05 WIB -> provisional next_service_at 19:00
    const inMissed = await request(app)
      .get('/api/routes/plan')
      .query({ from: pkb, to: wagara, region: 'kalteng', depart_at: '2026-12-18T19:05:00+07:00' })
      .expect(200);
    expect(inMissed.body.routes).toEqual([]);
    expect(inMissed.body.next_service_at).toBe('19:00');
  });

  it('connects Pangkalan Bun -> Banjarmasin (WIB -> WITA) via shared W.A. Gara and keeps migration 068 idempotent (2-pass)', async () => {
    const pkb = stopIdByExt.get('kalteng:damri:pangkalan-bun');
    const gambut = stopIdByExt.get('kalsel:bbk:gambut-barakat');
    expect(pkb).toBeDefined();
    expect(gambut).toBeDefined();

    // Pangkalan Bun (19:00 WIB) -> W.A. Gara (05:30+1 WIB) -> DM-PR-BJM (08:00+1 WIB -> 14:30+1 WITA)
    const onward = await request(app)
      .get('/api/routes/plan')
      .query({ from: pkb, to: gambut, depart_at: '2026-12-18T18:30:00+07:00' })
      .expect(200);
    expect(onward.body.depart_zone_label).toBe('WIB');
    expect(onward.body.routes.length).toBeGreaterThanOrEqual(1);
    const rideCodes = onward.body.routes[0].legs
      .filter((l: { type?: string; route_code?: string }) => l.type === 'ride' || Boolean(l.route_code))
      .map((l: { route_code: string }) => l.route_code);
    expect(rideCodes.slice(0, 2)).toEqual(['DM-PR-PKB', 'DM-PR-BJM']);

    const sql = await readFile(MIGRATION_068, 'utf8');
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
