import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const MIGRATION_032_PATH = path.join(
  REPO_ROOT,
  'db',
  'migrations',
  '032_add_trans_semarang_jateng.sql'
);

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

describeWithDb(
  'Semarang Raya urban & agglomeration buses (Trans Semarang K1-K2 & BRT Trans Jateng K1-K3) DB integration tests',
  () => {
    let pool;
    let app;
    const stopIds = {};
    const UNCONNECTED_FIXTURE_REGION = 'semarang_fixture';
    const UNCONNECTED_FIXTURE_STOP = 'fixture:smg-bus:semarang_fixture:1';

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
            'krl:B09',                  // Manggarai (jabodetabek)
            'bdg:ka:GJ07',              // Cirebon (bandung_raya)
            'smg:ka:JM10',              // Stasiun Semarang Tawang (JM)
            'smg:ka:KG01',              // Stasiun Cirebon (KG)
            'smg:ka:KG08',              // Stasiun Semarang Tawang (KG)
            'smg:ka:JM09',              // Stasiun Semarang Poncol (JM)
            'smg:ka:JM08',              // Stasiun Weleri (JM)
            'smg:ts:node:12064996727',  // Terminal Mangkang (TS-K1)
            'smg:ts:node:12064209964',  // Simpang Lima (TS-K1)
            'smg:ts:node:11415385011',  // Imam Bonjol / area Tugu Muda (TS-K1/K2)
            'smg:ts:node:12062872881',  // Balaikota (TS-K1/K2)
            'smg:ts:node:12062872903',  // Stasiun Tawang (TS-K2)
            'smg:tjg:node:12062872903', // Stasiun Tawang (TJG-K1)
            'smg:tjg:node:12059585279', // Terminal Bawen (TJG-K1)
            'smg:tjg:node:12064996727', // Terminal Mangkang (TJG-K2)
            'smg:tjg:node:13307646269', // Terminal Bahurekso Kendal (TJG-K2)
            'smg:tjg:node:12064996725', // Terminal Penggaron (TJG-K3)
            'smg:tjg:node:13646945873', // Terminal Gubug Grobogan (TJG-K3)
          ],
        ]
      );
      for (const row of lookup.rows) {
        stopIds[row.external_id] = Number(row.id);
      }
    });

    afterAll(async () => {
      if (pool) {
        await pool.query('DELETE FROM stops WHERE external_id = $1', [UNCONNECTED_FIXTURE_STOP]);
        await pool.query('DELETE FROM regions WHERE code = $1', [UNCONNECTED_FIXTURE_REGION]);
        await pool.end();
      }
    });

    it('plans single-mode Trans Semarang (Rp3.500, fare_estimated=false) and BRT Trans Jateng (Rp4.000, fare_estimated=false)', async () => {
      // 1. Trans Semarang K1: Terminal Mangkang -> Simpang Lima (Rp3.500 official non-tunai)
      const tsRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:ts:node:12064996727']}&to=${stopIds['smg:ts:node:12064209964']}&modes=trans_semarang&depart_at=${DAYTIME_DEPART}`
      );
      expect(tsRes.status).toBe(200);
      expect(tsRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const tsBest = tsRes.body.routes[0];
      const tsRides = tsBest.legs.filter((l) => l.type === 'ride');
      expect(tsRides).toHaveLength(1);
      expect(tsRides[0].mode).toBe('trans_semarang');
      expect(tsRides[0].route_code).toBe('TS-K1');
      expect(tsRides[0].est_fare_idr).toBe(3500);
      expect(tsBest.total_est_fare_idr).toBe(3500);
      expect(tsBest.fare_estimated).toBe(false);
      expect(tsBest.jaklingko.applied).toBe(false);

      // 2. Trans Jateng K1: Stasiun Tawang -> Terminal Bawen (Rp4.000 official umum)
      const tjgK1Res = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:tjg:node:12062872903']}&to=${stopIds['smg:tjg:node:12059585279']}&modes=trans_jateng&depart_at=${DAYTIME_DEPART}`
      );
      expect(tjgK1Res.status).toBe(200);
      expect(tjgK1Res.body.routes.length).toBeGreaterThanOrEqual(1);

      const tjgK1Best = tjgK1Res.body.routes[0];
      const tjgK1Rides = tjgK1Best.legs.filter((l) => l.type === 'ride');
      expect(tjgK1Rides.every((l) => l.mode === 'trans_jateng')).toBe(true);
      expect(tjgK1Rides[0].est_fare_idr).toBe(4000);
      expect(tjgK1Best.fare_estimated).toBe(false);
      expect(tjgK1Best.jaklingko.applied).toBe(false);

      // 3. Trans Jateng K2 (Mangkang -> Terminal Bahurekso) & K3 (Penggaron -> Terminal Gubug)
      const tjgK2Res = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:tjg:node:12064996727']}&to=${stopIds['smg:tjg:node:13307646269']}&modes=trans_jateng&depart_at=${DAYTIME_DEPART}`
      );
      expect(tjgK2Res.status).toBe(200);
      expect(tjgK2Res.body.routes[0].total_est_fare_idr).toBe(4000);
      expect(tjgK2Res.body.routes[0].fare_estimated).toBe(false);

      const tjgK3Res = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:tjg:node:12064996725']}&to=${stopIds['smg:tjg:node:13646945873']}&modes=trans_jateng&depart_at=${DAYTIME_DEPART}`
      );
      expect(tjgK3Res.status).toBe(200);
      expect(tjgK3Res.body.routes[0].total_est_fare_idr).toBe(4000);
      expect(tjgK3Res.body.routes[0].fare_estimated).toBe(false);
    });

    it('plans multimodal Semarang Tawang -> Simpang Lima & Imam Bonjol (Tugu Muda) via verified walking transfer + bus (non-JakLingko)', async () => {
      // Semarang Tawang (rail JM10) -> Simpang Lima (TS-K1)
      const slRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:ka:JM10']}&to=${stopIds['smg:ts:node:12064209964']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(slRes.status).toBe(200);
      expect(slRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const slBest = slRes.body.routes[0];
      const slRides = slBest.legs.filter((l) => l.type === 'ride');
      const slTransfers = slBest.legs.filter((l) => l.type === 'transfer');
      expect(slTransfers.length).toBeGreaterThanOrEqual(1);
      expect(slRides.some((l) => l.mode === 'trans_semarang')).toBe(true);
      expect(slBest.fare_estimated).toBe(false);
      expect(slBest.jaklingko.applied).toBe(false);
      // Must never receive MJT 120-min free Rp0 transfer across bus legs
      for (const ride of slRides) {
        expect(ride.est_fare_idr).toBeGreaterThanOrEqual(3500);
      }

      // Semarang Tawang (rail JM10) -> Imam Bonjol (area Tugu Muda, TS-K1/K2)
      const tmRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:ka:JM10']}&to=${stopIds['smg:ts:node:11415385011']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(tmRes.status).toBe(200);
      expect(tmRes.body.routes.length).toBeGreaterThanOrEqual(1);
      const tmRides = tmRes.body.routes[0].legs.filter((l) => l.type === 'ride');
      expect(tmRides.some((l) => l.mode === 'trans_semarang' || l.mode === 'trans_jateng')).toBe(true);
      expect(tmRes.body.routes[0].jaklingko.applied).toBe(false);
    });

    it('plans cross-Java multimodal journeys from Cirebon and Manggarai to Simpang Lima (Trans Semarang, non-JakLingko)', async () => {
      // 1. Cirebon (bdg:ka:GJ07) -> Simpang Lima (Trans Semarang)
      const crbRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:ka:GJ07']}&to=${stopIds['smg:ts:node:12064209964']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
      );
      expect(crbRes.status).toBe(200);
      expect(crbRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const crbBest = crbRes.body.routes[0];
      const crbRides = crbBest.legs.filter((l) => l.type === 'ride');
      expect(crbRides.some((l) => l.mode === 'ka_lokal' && l.route_code === 'KG')).toBe(true);
      expect(crbRides.some((l) => l.mode === 'trans_semarang')).toBe(true);
      expect(crbBest.jaklingko.applied).toBe(false);
      expect(crbBest.total_est_fare_idr).toBeGreaterThanOrEqual(113500);

      // 2. Manggarai (Jabodetabek) -> Simpang Lima (Trans Semarang)
      const mriRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['smg:ts:node:12064209964']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(mriRes.status).toBe(200);
      expect(mriRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const mriRoute = mriRes.body.routes[0];
      const mriRides = mriRoute.legs.filter((l) => l.type === 'ride');
      expect(mriRides.some((l) => l.mode === 'krl')).toBe(true);
      expect(mriRides.some((l) => l.mode === 'ka_lokal')).toBe(true);
      expect(mriRides.some((l) => l.mode === 'trans_semarang')).toBe(true);
      expect(mriRoute.jaklingko.applied).toBe(false);
    });

    it('enforces PostGIS transfer limits (<=450m rail, <=300m bus), migration 032 idempotency, and semarang_fixture HTTP 400 isolation', async () => {
      // 1. Strict PostGIS verification for every transfer touching trans_semarang or trans_jateng
      const txCheck = await pool.query(`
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
        WHERE sf.mode IN ('trans_semarang', 'trans_jateng')
           OR st.mode IN ('trans_semarang', 'trans_jateng')
      `);
      expect(txCheck.rowCount).toBe(127);

      for (const row of txCheck.rows) {
        const isRailLink = row.from_mode === 'ka_lokal' || row.to_mode === 'ka_lokal';
        const limitM = isRailLink ? 450 : 300;
        expect(row.actual_m).toBeLessThanOrEqual(limitM);
        expect(row.walk_distance_m).toBeLessThanOrEqual(limitM);
      }

      // Zero fake direct transfer between Semarang Poncol (JM09/KG07) and Trans Semarang (nearest TS is 483m > 450m)
      const fakePoncolTs = txCheck.rows.filter(
        (r) =>
          ((r.from_ext === 'smg:ka:JM09' || r.from_ext === 'smg:ka:KG07') && r.to_mode === 'trans_semarang') ||
          ((r.to_ext === 'smg:ka:JM09' || r.to_ext === 'smg:ka:KG07') && r.from_mode === 'trans_semarang')
      );
      expect(fakePoncolTs).toHaveLength(0);

      // 2. Unconnected dummy region semarang_fixture MUST remain rejected with HTTP 400
      await pool.query(
        `INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
         VALUES ($1, 'Semarang Fixture', 'Jawa', 'Asia/Jakarta', -6.9932, 110.4203, 12, 'beta')
         ON CONFLICT (code) DO NOTHING`,
        [UNCONNECTED_FIXTURE_REGION]
      );
      const dummyStopRes = await pool.query(
        `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active)
         VALUES ($1, 'FIXSMGB', 'Semarang Bus Fixture Isolation', 'trans_semarang', $2, -6.9903, 110.4229, '{}'::jsonb, TRUE)
         ON CONFLICT (external_id) DO UPDATE SET is_active = TRUE
         RETURNING id`,
        [UNCONNECTED_FIXTURE_STOP, UNCONNECTED_FIXTURE_REGION]
      );
      const dummyStopId = Number(dummyStopRes.rows[0].id);

      for (const [fromId, toId] of [
        [stopIds['smg:ts:node:12064209964'], dummyStopId],
        [dummyStopId, stopIds['smg:tjg:node:12059585279']],
      ]) {
        const blocked = await request(app).get(
          `/api/routes/plan?from=${fromId}&to=${toId}&depart_at=${DAYTIME_DEPART}`
        );
        expect(blocked.status).toBe(400);
        expect(blocked.body.error).toMatch(/wilayah berbeda/i);
      }

      // 3. Migration 032 idempotency check
      const queryCounts = () =>
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM stops WHERE region_code = 'semarang_raya' AND mode = 'trans_semarang' AND is_active = TRUE) AS ts_stops,
            (SELECT COUNT(*)::int FROM stops WHERE region_code = 'semarang_raya' AND mode = 'trans_jateng' AND is_active = TRUE) AS tjg_stops,
            (SELECT COUNT(*)::int FROM routes WHERE region_code = 'semarang_raya' AND mode = 'trans_semarang' AND is_active = TRUE) AS ts_routes,
            (SELECT COUNT(*)::int FROM routes WHERE region_code = 'semarang_raya' AND mode = 'trans_jateng' AND is_active = TRUE) AS tjg_routes,
            (SELECT COUNT(*)::int FROM fares WHERE code IN ('SMG-TRANS-SEMARANG', 'JTG-TRANS-JATENG') AND is_active = TRUE) AS fares,
            (SELECT COUNT(*)::int FROM data_sources WHERE code IN ('smg-trans-semarang', 'jtg-trans-jateng')) AS sources
        `);

      const before = (await queryCounts()).rows[0];
      expect(before).toEqual({
        ts_stops: 175,
        tjg_stops: 211,
        ts_routes: 2,
        tjg_routes: 3,
        fares: 2,
        sources: 2,
      });

      const sql = fs.readFileSync(MIGRATION_032_PATH, 'utf8');
      await pool.query(sql);

      const after = (await queryCounts()).rows[0];
      expect(after).toEqual(before);
    });
  }
);
