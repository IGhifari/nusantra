import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';

const app = createApp();
const MIGRATION_070 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/070_add_kaltim_kariangau_penajam_ferry.sql'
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
        'kaltim:feri:kariangau',
        'kaltim:feri:penajam',
        'kaltim:bacitra:batu-ampar',
        'kaltim:bacitra:melawai',
      ],
    ]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.6E — Kalimantan Timur ASDP Ferry (FERI-KPN)', () => {
  it('routes Kariangau <-> Penajam 24h in WITA (including overnight) with Rp19.600 estimated foot-passenger fare and no synthetic land transfers', async () => {
    const kariangau = stopIdByExt.get('kaltim:feri:kariangau');
    const penajam = stopIdByExt.get('kaltim:feri:penajam');
    const batuAmpar = stopIdByExt.get('kaltim:bacitra:batu-ampar');
    expect(kariangau).toBeDefined();
    expect(penajam).toBeDefined();
    expect(batuAmpar).toBeDefined();

    // Midday Kariangau -> Penajam (12:00 WITA, 60m crossing, Rp19.600 estimated)
    const out = await request(app)
      .get('/api/routes/plan')
      .query({ from: kariangau, to: penajam, region: 'kaltim', depart_at: '2026-12-18T12:00:00+08:00' })
      .expect(200);
    expect(out.body.depart_zone_label).toBe('WITA');
    expect(out.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(out.body.routes[0].legs[0].route_code).toBe('FERI-KPN');
    expect(out.body.routes[0].legs[0].est_ride_minutes).toBe(60);
    expect(out.body.routes[0].legs[0].est_wait_minutes).toBe(30);
    expect(out.body.routes[0].total_est_fare_idr).toBe(19600);
    expect(out.body.routes[0].fare_estimated).toBe(true);

    // Narrow route-specific fare isolation: unmapped Kaltim ferry must NOT inherit Rp19.600
    const { rows: kaltimFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'kaltim' AND is_active = TRUE");
    const mappedFare = computeFare('kapal_feri', 6, kaltimFares, { regionCode: 'kaltim', routeCode: 'FERI-KPN' });
    expect(mappedFare.fareIdr).toBe(19600);
    expect(mappedFare.ruleCode).toBe('KALTIM-ASDP-KARIANGAU-PENAJAM');
    const unmappedFare = computeFare('kapal_feri', 6, kaltimFares, { regionCode: 'kaltim', routeCode: 'FERI-UNMAPPED' });
    expect(unmappedFare.fareIdr).toBeNull();
    expect(unmappedFare.unavailable).toBe(true);

    // Late-night overnight Penajam -> Kariangau (23:30 WITA -> crosses midnight)
    const overnight = await request(app)
      .get('/api/routes/plan')
      .query({ from: penajam, to: kariangau, region: 'kaltim', depart_at: '2026-12-18T23:30:00+08:00' })
      .expect(200);
    expect(overnight.body.depart_zone_label).toBe('WITA');
    expect(overnight.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(overnight.body.routes[0].legs[0].route_code).toBe('FERI-KPN');
    expect(overnight.body.routes[0].total_est_fare_idr).toBe(19600);

    // Standalone local ferry component: no artificial transfer to Balikpapan Batu Ampar (4.87 km away)
    const noTransfer = await request(app)
      .get('/api/routes/plan')
      .query({ from: kariangau, to: batuAmpar, region: 'kaltim', depart_at: '2026-12-18T12:00:00+08:00' })
      .expect(200);
    expect(noTransfer.body.routes).toEqual([]);
  });

  it('keeps DM-BJM inactive, preserves deferred Melawai notice, and keeps migration 070 idempotent (2-pass)', async () => {
    const dmBjm = await pool.query<{ is_active: boolean }>(
      "SELECT is_active FROM routes WHERE code = 'DM-BJM'"
    );
    expect(dmBjm.rows[0]?.is_active).toBe(false);

    const melawai = await pool.query<{ reason: string | null }>(
      "SELECT metadata->>'routing_unavailable_reason' AS reason FROM stops WHERE external_id = 'kaltim:bacitra:melawai'"
    );
    expect(melawai.rows[0]?.reason).toBeTruthy();

    const sql = await readFile(MIGRATION_070, 'utf8');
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
