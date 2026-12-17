import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();
const MIGRATION_069 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/069_add_kalsel_airport_damri.sql'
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
        'kalsel:damri:syamsudin-noor',
        'kalsel:damri:gambut',
        'kalsel:damri:siring',
        'kalsel:bbk:km6',
        'kalsel:bbk:syamsudin-noor',
      ],
    ]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.6D — Kalimantan Selatan Airport DAMRI (DM-BDJ)', () => {
  it('routes Airport <-> Gambut <-> Siring in WITA with Rp75.000 estimated fare, missed-service notices, and preserves deferred BBK airport stop', async () => {
    const airport = stopIdByExt.get('kalsel:damri:syamsudin-noor');
    const gambut = stopIdByExt.get('kalsel:damri:gambut');
    const siring = stopIdByExt.get('kalsel:damri:siring');
    const bbkAirport = stopIdByExt.get('kalsel:bbk:syamsudin-noor');
    expect(airport).toBeDefined();
    expect(gambut).toBeDefined();
    expect(siring).toBeDefined();
    expect(bbkAirport).toBeDefined();

    // Airport -> Siring (09:00 WITA -> 09:30 departure, 30m wait, 60m ride, Rp75.000)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: airport, to: siring, region: 'kalsel', depart_at: '2026-12-18T09:00:00+08:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WITA');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('DM-BDJ');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(60);
    expect(out.body.routes[0].total_est_fare_idr).toBe(75000);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Siring -> Airport (06:30 WITA -> 07:00 departure, 30m wait, 60m ride, Rp75.000)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: siring, to: airport, region: 'kalsel', depart_at: '2026-12-18T06:30:00+08:00' })
      .expect(200);
    expect(rev.body.depart_zone_label).toBe('WITA');
    expect(rev.body.routes[0].legs[0].route_code).toBe('DM-BDJ');
    expect(rev.body.routes[0].legs[0].est_ride_minutes).toBe(60);
    expect(rev.body.routes[0].total_est_fare_idr).toBe(75000);

    // Recovered intermediate stop Gambut -> Airport (07:30 WITA -> 07:40 departure, 20m ride)
    const fromGambut = await request(app)
      .get('/api/routes/plan')
      .query({ from: gambut, to: airport, region: 'kalsel', depart_at: '2026-12-18T07:30:00+08:00' })
      .expect(200);
    expect(fromGambut.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(fromGambut.body.routes[0].legs[0].route_code).toBe('DM-BDJ');
    expect(fromGambut.body.routes[0].legs[0].est_ride_minutes).toBe(20);

    // Missed Airport -> Siring (19:05 WITA) -> provisional next_service_at 09:30
    const missedOut = await request(app)
      .get('/api/routes/plan')
      .query({ from: airport, to: siring, region: 'kalsel', depart_at: '2026-12-18T19:05:00+08:00' })
      .expect(200);
    expect(missedOut.body.routes).toEqual([]);
    expect(missedOut.body.next_service_at).toBe('09:30');

    // Deferred Trans Banjarbakula airport stop must remain unavailable
    const deferredBbk = await request(app)
      .get('/api/routes/plan')
      .query({ from: bbkAirport, to: siring, region: 'kalsel', depart_at: '2026-12-18T09:00:00+08:00' })
      .expect(200);
    expect(deferredBbk.body.routes).toEqual([]);
    expect(deferredBbk.body.service_notice).toContain('belum terverifikasi');
  });

  it('connects Airport -> Terminal KM 6 via Gambut/Siring transfers, keeps DM-BJM inactive, and keeps migration 069 idempotent (2-pass)', async () => {
    const airport = stopIdByExt.get('kalsel:damri:syamsudin-noor');
    const km6 = stopIdByExt.get('kalsel:bbk:km6');
    expect(airport).toBeDefined();
    expect(km6).toBeDefined();

    const multimodal = await request(app)
      .get('/api/routes/plan')
      .query({ from: airport, to: km6, region: 'kalsel', depart_at: '2026-12-18T09:00:00+08:00' })
      .expect(200);
    expect(multimodal.body.depart_zone_label).toBe('WITA');
    expect(multimodal.body.routes.length).toBeGreaterThanOrEqual(1);
    const rideCodes = multimodal.body.routes[0].legs
      .filter((l: { route_code?: string }) => Boolean(l.route_code))
      .map((l: { route_code: string }) => l.route_code);
    expect(rideCodes[0]).toBe('DM-BDJ');
    expect(rideCodes.length).toBeGreaterThanOrEqual(2);

    const dmBjm = await pool.query<{ is_active: boolean }>(
      "SELECT is_active FROM routes WHERE code = 'DM-BJM'"
    );
    expect(dmBjm.rows[0]?.is_active).toBe(false);

    const sql = await readFile(MIGRATION_069, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM transfers) transfers, (SELECT count(*)::int FROM route_trip_stops) rts, (SELECT count(*)::int FROM fares WHERE is_active) fares"
    );
    await pool.query(sql);
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops, (SELECT count(*)::int FROM transfers) transfers, (SELECT count(*)::int FROM route_trip_stops) rts, (SELECT count(*)::int FROM fares WHERE is_active) fares"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
