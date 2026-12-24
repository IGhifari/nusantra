import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const TEST_DB_URL = process.env.DATABASE_URL_TEST?.trim();
const describeDb = TEST_DB_URL ? describe : describe.skip;
const DAYTIME_DEPART = '09:00';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_028_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/028_add_damri_kertajati.sql'
);

describeDb('Paket C Jawa Barat — DAMRI Bandara Kertajati (BIJB) DB integration tests', () => {
  let pool;
  let app;
  let stopIds = {};

  beforeAll(async () => {
    assertTestDatabaseUrl(TEST_DB_URL);
    process.env.DATABASE_URL = TEST_DB_URL;
    process.env.RATE_LIMIT_GLOBAL_PER_MIN = '1000';
    process.env.RATE_LIMIT_PLAN_PER_MIN = '1000';

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const { invalidateNetworkCache } = await import('../src/services/routing.js');
    invalidateNetworkCache();

    const { createApp } = await import('../src/app.js');
    app = createApp();

    const lookupRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
      [
        [
          'bdg:damri:DM01',          // Bandara Kertajati (BIJB)
          'bdg:damri:DM02',          // Terminal Leuwipanjang (DAMRI)
          'bdg:damri:DM03',          // Terminal Harjamukti (DAMRI)
          'bdg:damri:DM04',          // Terminal Kertawangunan (DAMRI)
          'bdg:damri:DM05',          // Terminal Sindang Indramayu (DAMRI)
          'bdg:mjt:node:3797907525', // Dipatiukur (MJT K4 -> Terminal Leuwipanjang)
          'bdg:tc:node:13098046314', // Grage Mall (TC-K2 -> Terminal Harjamukti)
          'bdg:tc:node:13098046294', // Keraton Kacirebonan (TC-K2 -> Terminal Harjamukti)
          'diy:krl:YK',              // Yogyakarta (DIY-Solo control)
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('plans Terminal Leuwipanjang -> Bandara Kertajati (DM-BDG, Rp80.000) and all 4 DAMRI routes with per-route estimated fares & DAMRI Apps warning', async () => {
    const cases = [
      ['bdg:damri:DM02', 'DM-BDG', 80000],
      ['bdg:damri:DM03', 'DM-CRB', 80000],
      ['bdg:damri:DM04', 'DM-KNG', 100000],
      ['bdg:damri:DM05', 'DM-IDM', 60000],
    ];

    for (const [originExt, expectedCode, expectedFare] of cases) {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds[originExt]}&to=${stopIds['bdg:damri:DM01']}&modes=damri&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status).toBe(200);
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rides = best.legs.filter((l) => l.type === 'ride');
      expect(rides).toHaveLength(1);
      expect(rides[0].mode).toBe('damri');
      expect(rides[0].route_code).toBe(expectedCode);
      expect(rides[0].est_fare_idr).toBe(expectedFare);
      expect(best.total_est_fare_idr).toBe(expectedFare);
      expect(best.fare_estimated).toBe(true);
      expect(best.jaklingko.applied).toBe(false);
      expect(best.warnings.some((w) => /DAMRI Apps/i.test(w))).toBe(true);
    }
  });

  it('plans multimodal Bandung (MJT K4 Dipatiukur) -> Bandara Kertajati (MJT Rp4.900 + DM-BDG Rp80.000 = Rp84.900; non-JakLingko & non-MJT 120-min on DAMRI leg)', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:mjt:node:3797907525']}&to=${stopIds['bdg:damri:DM01']}&modes=mjt,damri&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rides = best.legs.filter((l) => l.type === 'ride');
    const mjtLeg = rides.find((l) => l.mode === 'mjt');
    const damriLeg = rides.find((l) => l.mode === 'damri');

    expect(mjtLeg).toBeTruthy();
    expect(damriLeg).toBeTruthy();
    expect(mjtLeg.est_fare_idr).toBe(4900);
    expect(damriLeg.route_code).toBe('DM-BDG');
    expect(damriLeg.est_fare_idr).toBe(80000);
    expect(best.total_est_fare_idr).toBe(84900);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /DAMRI Apps/i.test(w))).toBe(true);
  });

  it('plans multimodal Terminal Leuwipanjang -> Kuningan via BIJB Kertajati (DM-BDG + DM-KNG = Rp180.000) and Cirebon (TC-K2) -> BIJB Kertajati (Rp85.000)', async () => {
    // 1. Terminal Leuwipanjang -> Terminal Kertawangunan Kuningan via BIJB Kertajati
    const kngRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:damri:DM02']}&to=${stopIds['bdg:damri:DM04']}&modes=damri&depart_at=${DAYTIME_DEPART}`
    );
    expect(kngRes.status).toBe(200);
    expect(kngRes.body.routes.length).toBeGreaterThanOrEqual(1);

    const kngBest = kngRes.body.routes[0];
    const kngRides = kngBest.legs.filter((l) => l.type === 'ride');
    expect(kngRides.map((l) => l.route_code)).toEqual(['DM-BDG', 'DM-KNG']);
    expect(kngRides[0].est_fare_idr).toBe(80000);
    expect(kngRides[1].est_fare_idr).toBe(100000);
    expect(kngBest.total_est_fare_idr).toBe(180000);
    expect(kngBest.fare_estimated).toBe(true);
    expect(kngBest.jaklingko.applied).toBe(false);

    // 2. Cirebon (Keraton Kacirebonan TC-K2 -> Terminal Harjamukti -> DM-CRB -> BIJB Kertajati = Rp85.000)
    const crbRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:tc:node:13098046294']}&to=${stopIds['bdg:damri:DM01']}&modes=trans_cirebon,damri&depart_at=${DAYTIME_DEPART}`
    );
    expect(crbRes.status).toBe(200);
    expect(crbRes.body.routes.length).toBeGreaterThanOrEqual(1);

    const crbBest = crbRes.body.routes[0];
    const crbRides = crbBest.legs.filter((l) => l.type === 'ride');
    expect(crbRides.map((l) => l.mode)).toEqual(['trans_cirebon', 'damri']);
    expect(crbRides[0].est_fare_idr).toBe(5000);
    expect(crbRides[1].route_code).toBe('DM-CRB');
    expect(crbRides[1].est_fare_idr).toBe(80000);
    expect(crbBest.total_est_fare_idr).toBe(85000);
    expect(crbBest.fare_estimated).toBe(true);
    expect(crbBest.jaklingko.applied).toBe(false);
  });

  it('enforces strict <= 450m PostGIS transfers (no artificial transfers at BIJB/Kuningan/Indramayu), routes to diy_solo via Java spine, and keeps migration 028 idempotent', async () => {
    const distCheck = await pool.query(`
      SELECT
        sf.external_id AS from_ext,
        st.external_id AS to_ext,
        sf.mode AS from_mode,
        st.mode AS to_mode,
        t.walk_distance_m,
        ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
      FROM transfers t
      JOIN stops sf ON sf.id = t.from_stop_id
      JOIN stops st ON st.id = t.to_stop_id
      WHERE sf.mode = 'damri' OR st.mode = 'damri'
    `);
    expect(distCheck.rowCount).toBe(23);
    for (const row of distCheck.rows) {
      expect(row.actual_m).toBeLessThanOrEqual(450);
      expect(row.walk_distance_m).toBeLessThanOrEqual(450);
      expect([
        'bdg:damri:DM02',
        'bdg:damri:DM03',
        'bdg:damri:DM06',
        'sumbagsel:damri:14136699501',
        'sumbagsel:damri:154318847',
        'kalsel:damri:km6',
        'kalsel:damri:gambut',
        'kalsel:damri:siring',
        'sumbar:damri:bim',
        'sumut:damri:kno',
        'sulsel:damri:bandara-hasanuddin',
        'sulsel:damri:pantai-losari',
      ]).toContain(row.from_mode === 'damri' ? row.from_ext : row.to_ext);
    }

    // Connected Java spine: BIJB Kertajati -> Yogyakarta now routes via Bandung + KA Lodaya
    const linked = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:damri:DM01']}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(linked.status).toBe(200);
    expect(linked.body.routes.length).toBeGreaterThanOrEqual(1);

    // Idempotency of migration 028
    const queryCounts = () =>
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM stops WHERE mode = 'damri' AND is_active = TRUE) AS stops,
          (SELECT COUNT(*)::int FROM routes WHERE mode = 'damri' AND is_active = TRUE) AS routes,
          (SELECT COUNT(*)::int FROM fares WHERE mode = 'damri' AND is_active = TRUE) AS fares,
          (SELECT COUNT(*)::int FROM data_sources WHERE mode = 'damri') AS sources
      `);

    const before = await queryCounts();
    await pool.query(fs.readFileSync(MIGRATION_028_PATH, 'utf8'));
    const after = await queryCounts();

    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0]).toEqual({ stops: 35, routes: 23, fares: 23, sources: 14 });
  });
});
