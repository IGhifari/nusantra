import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const MIGRATION_030_PATH = path.join(
  REPO_ROOT,
  'db',
  'migrations',
  '030_connect_java_diy_solo.sql'
);

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

describeWithDb('Menyatukan Pulau Jawa — KA Lodaya (LD) & KA Fajar Utama Solo (FU) DB integration tests', () => {
  let pool;
  let app;
  const stopIds = {};
  const DUMMY_REGION = 'java_unconnected_fixture';
  const DUMMY_STOP_EXT = 'fixture:java:unconnected:1';

  beforeAll(async () => {
    assertTestDatabaseUrl(rawTestDbUrl);
    process.env.DATABASE_URL = rawTestDbUrl;

    vi.resetModules();

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const rateMod = await import('../src/middleware/rateLimiters.js');
    const appMod = await import('../src/app.js');

    app = appMod.createApp({
      trustProxy: 1,
      rateLimiters: rateMod.createRateLimiters({
        global: { limit: 10_000 },
        createReport: { limit: 10_000 },
        vote: { limit: 10_000 },
        resolve: { limit: 10_000 },
        routePlan: { limit: 10_000 },
        admin: { limit: 10_000 },
      }),
    });

    const lookup = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[]) AND is_active = TRUE`,
      [
        [
          'krl:B09',                 // Manggarai
          'krl:C04',                 // Pasar Senen (KRL)
          'bdg:ka:BD',               // Bandung (CL Bandung Raya)
          'bdg:ka:LD01',             // Bandung (LD)
          'bdg:ka:LD16',             // Solo Balapan (LD)
          'bdg:ka:FU01',             // Pasar Senen (FU)
          'bdg:ka:FU12',             // Yogyakarta (FU)
          'diy:krl:YK',              // Yogyakarta (KRL DIY)
          'diy:krl:SLO',             // Solo Balapan (KRL DIY)
          'diy:tj:node:3628566583',  // Malioboro 1 (Trans Jogja)
          'diy:tj:node:3626519560',  // Terminal Ngabean (Trans Jogja)
        ],
      ]
    );
    for (const row of lookup.rows) {
      stopIds[row.external_id] = Number(row.id);
    }
  });

  afterAll(async () => {
    if (pool) {
      await pool.query('DELETE FROM stops WHERE external_id = $1', [DUMMY_STOP_EXT]);
      await pool.query('DELETE FROM regions WHERE code = $1', [DUMMY_REGION]);
      await pool.end();
    }
  });

  it('plans Bandung -> Solo Balapan via KA Lodaya (LD) with Rp270.000, fare_estimated=true, and Access by KAI warning', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['diy:krl:SLO']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    const ldLeg = rideLegs.find((l) => l.mode === 'ka_lokal' && l.route_code === 'LD');
    expect(ldLeg).toBeDefined();
    expect(ldLeg.est_fare_idr).toBe(270000);
    expect(ldLeg.est_ride_minutes).toBe(475);
    expect(best.total_est_fare_idr).toBe(270000);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans Pasar Senen -> Yogyakarta via KA Fajar Utama Solo (FU) with Rp370.000, fare_estimated=true, and Access by KAI warning', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:C04']}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    const fuLeg = rideLegs.find((l) => l.mode === 'ka_lokal' && l.route_code === 'FU');
    expect(fuLeg).toBeDefined();
    expect(fuLeg.est_fare_idr).toBe(370000);
    expect(best.total_est_fare_idr).toBe(370000);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans multimodal cross-Java routes: Manggarai -> Yogyakarta (KRL + FU, non-JakLingko) and Bandung -> Terminal Ngabean (LD + Trans Jogja)', async () => {
    // 1. Manggarai (jabodetabek) -> Yogyakarta (diy_solo): KRL + FU
    const jktYogya = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(jktYogya.status).toBe(200);
    expect(jktYogya.body.routes.length).toBeGreaterThanOrEqual(1);

    const krlFuRoute = jktYogya.body.routes.find((r) => {
      const rides = r.legs.filter((l) => l.type === 'ride');
      return (
        rides.some((l) => l.mode === 'krl') &&
        rides.some((l) => l.mode === 'ka_lokal' && l.route_code === 'FU')
      );
    });
    expect(krlFuRoute).toBeDefined();
    expect(krlFuRoute.jaklingko.applied).toBe(false);
    expect(krlFuRoute.fare_estimated).toBe(true);
    expect(krlFuRoute.total_est_fare_idr).toBeGreaterThanOrEqual(373000);

    // 2. Bandung (bandung_raya) -> Terminal Ngabean (diy_solo Trans Jogja): LD + Trans Jogja
    const bdgNgabean = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['diy:tj:node:3626519560']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(bdgNgabean.status).toBe(200);
    expect(bdgNgabean.body.routes.length).toBeGreaterThanOrEqual(1);

    const ldTjRoute = bdgNgabean.body.routes.find((r) => {
      const rides = r.legs.filter((l) => l.type === 'ride');
      return (
        rides.some((l) => l.mode === 'ka_lokal' && l.route_code === 'LD') &&
        rides.some((l) => l.mode === 'trans_jogja')
      );
    });
    expect(ldTjRoute).toBeDefined();
    expect(ldTjRoute.jaklingko.applied).toBe(false);
    expect(ldTjRoute.fare_estimated).toBe(true);
    expect(ldTjRoute.total_est_fare_idr).toBe(272700);
  });

  it('enforces <= 450m PostGIS transfers for LD/FU, keeps migration 030 idempotent, and rejects unconnected dummy regions with HTTP 400', async () => {
    // 1. All transfers touching LD / FU must be strictly <= 450m in PostGIS
    const distCheck = await pool.query(`
      SELECT
        sf.external_id AS from_ext,
        st.external_id AS to_ext,
        t.walk_distance_m,
        ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
      FROM transfers t
      JOIN stops sf ON sf.id = t.from_stop_id
      JOIN stops st ON st.id = t.to_stop_id
      WHERE sf.external_id LIKE 'bdg:ka:LD%'
         OR sf.external_id LIKE 'bdg:ka:FU%'
         OR st.external_id LIKE 'bdg:ka:LD%'
         OR st.external_id LIKE 'bdg:ka:FU%'
    `);
    expect(distCheck.rowCount).toBeGreaterThanOrEqual(40);
    for (const row of distCheck.rows) {
      expect(row.actual_m).toBeLessThanOrEqual(450);
      expect(row.walk_distance_m).toBeLessThanOrEqual(450);
    }

    // 2. Unconnected dummy region still strictly returns HTTP 400
    await pool.query(
      `INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
       VALUES ($1, 'Unconnected Fixture', 'Bali', 'Asia/Jakarta', -8.65, 115.22, 12, 'active')
       ON CONFLICT (code) DO NOTHING`,
      [DUMMY_REGION]
    );
    const dummyStopRes = await pool.query(
      `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active)
       VALUES ($1, 'FIX1', 'Dummy Unconnected Stop', 'ka_lokal', $2, -8.65, 115.22, '{}'::jsonb, TRUE)
       ON CONFLICT (external_id) DO UPDATE SET is_active = TRUE
       RETURNING id`,
      [DUMMY_STOP_EXT, DUMMY_REGION]
    );
    const dummyStopId = Number(dummyStopRes.rows[0].id);

    const blocked = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${dummyStopId}&depart_at=${DAYTIME_DEPART}`
    );
    expect(blocked.status).toBe(400);
    expect(blocked.body.error).toMatch(/wilayah berbeda/i);

    // 3. Migration 030 idempotency check
    const queryCounts = () =>
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'bdg:ka:LD%' AND is_active = TRUE) AS ld_stops,
          (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'bdg:ka:FU%' AND is_active = TRUE) AS fu_stops,
          (SELECT COUNT(*)::int FROM routes WHERE external_id IN ('bdg:ka:lodaya', 'bdg:ka:fajar_utama') AND is_active = TRUE) AS routes,
          (SELECT COUNT(*)::int FROM fares WHERE code IN ('JAVA-KA-LODAYA', 'JAVA-KA-FAJAR-UTAMA') AND is_active = TRUE) AS fares,
          (SELECT COUNT(*)::int FROM data_sources WHERE code IN ('java-ka-lodaya', 'java-ka-fajar-utama')) AS sources
      `);

    const before = await queryCounts();
    await pool.query(fs.readFileSync(MIGRATION_030_PATH, 'utf8'));
    const after = await queryCounts();

    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0]).toEqual({
      ld_stops: 16,
      fu_stops: 14,
      routes: 2,
      fares: 2,
      sources: 2,
    });
  });
});
