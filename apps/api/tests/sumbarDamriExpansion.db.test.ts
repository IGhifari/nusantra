import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';

const app = createApp();
const MIGRATION_076 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/076_add_sumbar_damri_expansion.sql'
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
    [['sumbar:damri:bim', 'sumbar:damri:bukittinggi', 'sumbar:ka:PD', 'sumbar:ka:BIM']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.7E — Sumbar DAMRI Expansion (DM-BIM-BKT)', () => {
  it('routes BIM <-> Bukittinggi (09:00 out / 14:00 in WIB, 240m, Rp25.000), connects Padang rail -> Bukittinggi via 0m BIM transfer, and isolates unmapped fares', async () => {
    const bim = stopIdByExt.get('sumbar:damri:bim');
    const bkt = stopIdByExt.get('sumbar:damri:bukittinggi');
    const padang = stopIdByExt.get('sumbar:ka:PD');
    expect(bim).toBeDefined();
    expect(bkt).toBeDefined();
    expect(padang).toBeDefined();

    // Outbound BIM -> Bukittinggi (08:30 WIB -> 09:00 departure, 30m wait, 240m ride, Rp25.000)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: bim, to: bkt, region: 'sumbar', depart_at: '2026-12-19T08:30:00+07:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('DM-BIM-BKT');
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(240);
    expect(out.body.routes[0].total_est_fare_idr).toBe(25000);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Inbound Bukittinggi -> BIM (13:30 WIB -> 14:00 departure, 30m wait, 240m ride, Rp25.000)
    const rev = await request(app)
      .get('/api/routes/plan')
      .query({ from: bkt, to: bim, region: 'sumbar', depart_at: '2026-12-19T13:30:00+07:00' })
      .expect(200);
    expect(rev.body.routes[0].legs[0].route_code).toBe('DM-BIM-BKT');
    expect(rev.body.routes[0].total_est_fare_idr).toBe(25000);

    // Missed 09:05 WIB -> provisional next_service_at 09:00
    const missed = await request(app)
      .get('/api/routes/plan')
      .query({ from: bim, to: bkt, region: 'sumbar', depart_at: '2026-12-19T09:05:00+07:00' })
      .expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('09:00');

    // Multimodal Padang (SB-M) -> BIM -> Bukittinggi (DM-BIM-BKT) via 0m hub transfer
    const multimodal = await request(app)
      .get('/api/routes/plan')
      .query({ from: padang, to: bkt, region: 'sumbar', depart_at: '2026-12-19T06:00:00+07:00' })
      .expect(200);
    expect(multimodal.body.routes.length).toBeGreaterThanOrEqual(1);
    const rideCodes = multimodal.body.routes[0].legs
      .filter((l: { route_code?: string }) => Boolean(l.route_code))
      .map((l: { route_code: string }) => l.route_code);
    expect(rideCodes).toContain('SB-M');
    expect(rideCodes).toContain('DM-BIM-BKT');

    // Narrow route-specific fare isolation (data-driven routes.fare_code)
    const { rows: sumbarFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'sumbar' AND is_active = TRUE");
    const { rows: [routeRow] } = await pool.query("SELECT fare_code FROM routes WHERE code = 'DM-BIM-BKT' AND is_active = TRUE");
    const mapped = computeFare('damri', 85, sumbarFares, {
      regionCode: 'sumbar',
      routeCode: 'DM-BIM-BKT',
      fareCode: routeRow?.fare_code ?? null,
    });
    expect(mapped.fareIdr).toBe(25000);
    expect(mapped.ruleCode).toBe('SUMBAR-DAMRI-BIM-BKT');
    const unmapped = computeFare('damri', 85, sumbarFares, { regionCode: 'sumbar', routeCode: 'DM-SB-UNMAPPED', fareCode: null });
    expect(unmapped.fareIdr).toBeNull();
    expect(unmapped.unavailable).toBe(true);
  });

  it('keeps migration 076 idempotent (2-pass)', async () => {
    const sql = await readFile(MIGRATION_076, 'utf8');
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
