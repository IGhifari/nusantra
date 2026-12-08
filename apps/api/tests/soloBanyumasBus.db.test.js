import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const MIGRATION_033_PATH = path.join(
  REPO_ROOT,
  'db',
  'migrations',
  '033_add_solo_banyumas_bus.sql'
);

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

describeWithDb(
  'Batik Solo Trans (BST K1-K5) & Trans Banyumas (TBM K2-K3) DB integration tests',
  () => {
    let pool;
    let app;
    const stopIds = {};
    const UNCONNECTED_FIXTURE_REGION = 'semarang_fixture';
    const UNCONNECTED_FIXTURE_STOP = 'fixture:solo-bms:semarang_fixture:1';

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
            'diy:krl:YK',                 // Stasiun Yogyakarta (diy_solo)
            'diy:krl:SLO',                // Stasiun Solo Balapan (diy_solo)
            'diy:bst:node:9835422249',    // Halte Balapan Utara (BST-K2)
            'diy:bst:node:3634009292',    // Terminal Palur (BST-K1/K2/K4)
            'diy:bst:node:3634009277',    // Halte Stasiun Purwosari (BST-K2)
            'bdg:ka:BD',                  // Stasiun Bandung (bandung_raya)
            'smg:ka:JM10',                // Stasiun Semarang Tawang (semarang_raya)
            'smg:ka:JM01',                // Stasiun Purwokerto (semarang_raya)
            'smg:tbm:node:9687131724',    // Terminal Bulupitu (TBM-K3)
            'smg:tbm:node:2018015283',    // Halte Stasiun Purwokerto (TBM-K3)
            'smg:tbm:node:2043536713',    // Terminal Kebon Dalem (TBM-K2/K3)
            'smg:tbm:node:10184843167',   // Terminal Baturraden (TBM-K2)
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

    it('plans single-mode Batik Solo Trans (Rp3.700, fare_estimated=false) and Trans Banyumas (Rp3.900, fare_estimated=false)', async () => {
      // 1. Batik Solo Trans K2: Halte Balapan Utara -> Terminal Palur (Rp3.700 official cashless)
      const bstRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['diy:bst:node:9835422249']}&to=${stopIds['diy:bst:node:3634009292']}&modes=batik_solo_trans&depart_at=${DAYTIME_DEPART}`
      );
      expect(bstRes.status).toBe(200);
      expect(bstRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const bstBest = bstRes.body.routes[0];
      const bstRides = bstBest.legs.filter((l) => l.type === 'ride');
      expect(bstRides).toHaveLength(1);
      expect(bstRides[0].mode).toBe('batik_solo_trans');
      expect(bstRides[0].route_code).toBe('BST-K2');
      expect(bstRides[0].est_fare_idr).toBe(3700);
      expect(bstBest.total_est_fare_idr).toBe(3700);
      expect(bstBest.fare_estimated).toBe(false);
      expect(bstBest.jaklingko.applied).toBe(false);

      // 2. Trans Banyumas K3: Terminal Bulupitu -> Halte Stasiun Purwokerto (Rp3.900 reguler umum)
      const tbmK3Res = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:tbm:node:9687131724']}&to=${stopIds['smg:tbm:node:2018015283']}&modes=trans_banyumas&depart_at=${DAYTIME_DEPART}`
      );
      expect(tbmK3Res.status).toBe(200);
      expect(tbmK3Res.body.routes.length).toBeGreaterThanOrEqual(1);

      const tbmK3Best = tbmK3Res.body.routes[0];
      const tbmK3Rides = tbmK3Best.legs.filter((l) => l.type === 'ride');
      expect(tbmK3Rides).toHaveLength(1);
      expect(tbmK3Rides[0].mode).toBe('trans_banyumas');
      expect(tbmK3Rides[0].route_code).toBe('TBM-K3');
      expect(tbmK3Rides[0].est_fare_idr).toBe(3900);
      expect(tbmK3Best.total_est_fare_idr).toBe(3900);
      expect(tbmK3Best.fare_estimated).toBe(false);
      expect(tbmK3Best.jaklingko.applied).toBe(false);

      // 3. Trans Banyumas K2: Terminal Kebon Dalem -> Terminal Baturraden (Rp3.900)
      const tbmK2Res = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:tbm:node:2043536713']}&to=${stopIds['smg:tbm:node:10184843167']}&modes=trans_banyumas&depart_at=${DAYTIME_DEPART}`
      );
      expect(tbmK2Res.status).toBe(200);
      expect(tbmK2Res.body.routes[0].total_est_fare_idr).toBe(3900);
      expect(tbmK2Res.body.routes[0].fare_estimated).toBe(false);
    });

    it('plans multimodal Yogyakarta -> Batik Solo Trans (KRL DIY + BST, non-JakLingko) and Semarang/Bandung -> Trans Banyumas (KA + TBM)', async () => {
      // 1. Yogyakarta (KRL DIY) -> Halte Stasiun Purwosari / Terminal Palur (BST)
      const ykBstRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['diy:krl:YK']}&to=${stopIds['diy:bst:node:9835422249']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(ykBstRes.status).toBe(200);
      expect(ykBstRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const ykBstBest = ykBstRes.body.routes[0];
      const ykBstRides = ykBstBest.legs.filter((l) => l.type === 'ride');
      expect(ykBstRides.some((l) => l.mode === 'krl_diy')).toBe(true);
      expect(ykBstBest.jaklingko.applied).toBe(false);

      // Yogyakarta (KRL DIY) -> BST-only stop along BST-K2 (e.g. Halte Balapan Utara via modes=krl_diy,batik_solo_trans to Halte RS Moewardi/Terminal Palur)
      const ykPalurRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['diy:krl:YK']}&to=${stopIds['diy:bst:node:3634009292']}&modes=krl_diy,batik_solo_trans&depart_at=${DAYTIME_DEPART}`
      );
      expect(ykPalurRes.status).toBe(200);
      const ykPalurRoute = ykPalurRes.body.routes.find((r) => {
        const modes = r.legs.filter((l) => l.type === 'ride').map((l) => l.mode);
        return modes.includes('krl_diy') && modes.includes('batik_solo_trans');
      });
      expect(ykPalurRoute).toBeDefined();
      expect(ykPalurRoute.total_est_fare_idr).toBe(11700);
      expect(ykPalurRoute.jaklingko.applied).toBe(false);

      // 2. Semarang Tawang (KA Joglosemarkerto) -> Terminal Bulupitu (Trans Banyumas)
      const smgTbmRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:ka:JM10']}&to=${stopIds['smg:tbm:node:9687131724']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(smgTbmRes.status).toBe(200);
      expect(smgTbmRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const smgTbmBest = smgTbmRes.body.routes[0];
      const smgTbmRides = smgTbmBest.legs.filter((l) => l.type === 'ride');
      expect(smgTbmRides.some((l) => l.mode === 'ka_lokal' && l.route_code === 'JM')).toBe(true);
      expect(smgTbmRides.some((l) => l.mode === 'trans_banyumas')).toBe(true);
      expect(smgTbmBest.total_est_fare_idr).toBe(133900);
      expect(smgTbmBest.jaklingko.applied).toBe(false);

      // 3. Bandung (bandung_raya) -> Terminal Bulupitu (semarang_raya Trans Banyumas)
      const bdgTbmRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['smg:tbm:node:9687131724']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(bdgTbmRes.status).toBe(200);
      expect(bdgTbmRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const bdgTbmBest = bdgTbmRes.body.routes[0];
      const bdgTbmRides = bdgTbmBest.legs.filter((l) => l.type === 'ride');
      expect(bdgTbmRides.some((l) => l.mode === 'ka_lokal')).toBe(true);
      expect(bdgTbmRides.some((l) => l.mode === 'trans_banyumas')).toBe(true);
      expect(bdgTbmBest.jaklingko.applied).toBe(false);
    });

    it('enforces PostGIS transfer limits (<=450m rail, <=300m bus), migration 033 idempotency, and semarang_fixture HTTP 400 isolation', async () => {
      // 1. Strict PostGIS verification for every transfer touching batik_solo_trans or trans_banyumas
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
        WHERE sf.mode IN ('batik_solo_trans', 'trans_banyumas')
           OR st.mode IN ('batik_solo_trans', 'trans_banyumas')
      `);
      expect(txCheck.rowCount).toBe(67);

      for (const row of txCheck.rows) {
        const isRailLink =
          row.from_mode === 'ka_lokal' ||
          row.to_mode === 'ka_lokal' ||
          row.from_mode === 'krl_diy' ||
          row.to_mode === 'krl_diy';
        const limitM = isRailLink ? 450 : 300;
        expect(row.actual_m).toBeLessThanOrEqual(limitM);
        expect(row.walk_distance_m).toBeLessThanOrEqual(limitM);
      }

      // 2. Unconnected dummy region semarang_fixture MUST remain rejected with HTTP 400
      await pool.query(
        `INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
         VALUES ($1, 'Semarang Fixture', 'Jawa', 'Asia/Jakarta', -6.9932, 110.4203, 12, 'beta')
         ON CONFLICT (code) DO NOTHING`,
        [UNCONNECTED_FIXTURE_REGION]
      );
      const dummyStopRes = await pool.query(
        `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active)
         VALUES ($1, 'FIXTBM', 'Banyumas Fixture Isolation', 'trans_banyumas', $2, -7.4244, 109.2302, '{}'::jsonb, TRUE)
         ON CONFLICT (external_id) DO UPDATE SET is_active = TRUE
         RETURNING id`,
        [UNCONNECTED_FIXTURE_STOP, UNCONNECTED_FIXTURE_REGION]
      );
      const dummyStopId = Number(dummyStopRes.rows[0].id);

      for (const [fromId, toId] of [
        [stopIds['diy:bst:node:9835422249'], dummyStopId],
        [dummyStopId, stopIds['smg:tbm:node:9687131724']],
      ]) {
        const blocked = await request(app).get(
          `/api/routes/plan?from=${fromId}&to=${toId}&depart_at=${DAYTIME_DEPART}`
        );
        expect(blocked.status).toBe(400);
        expect(blocked.body.error).toMatch(/wilayah berbeda/i);
      }

      // 3. Migration 033 idempotency check
      const queryCounts = () =>
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM stops WHERE region_code = 'diy_solo' AND mode = 'batik_solo_trans' AND is_active = TRUE) AS bst_stops,
            (SELECT COUNT(*)::int FROM stops WHERE region_code = 'semarang_raya' AND mode = 'trans_banyumas' AND is_active = TRUE) AS tbm_stops,
            (SELECT COUNT(*)::int FROM routes WHERE region_code = 'diy_solo' AND mode = 'batik_solo_trans' AND is_active = TRUE) AS bst_routes,
            (SELECT COUNT(*)::int FROM routes WHERE region_code = 'semarang_raya' AND mode = 'trans_banyumas' AND is_active = TRUE) AS tbm_routes,
            (SELECT COUNT(*)::int FROM fares WHERE code IN ('DIY-BST', 'JTG-TRANS-BANYUMAS') AND is_active = TRUE) AS fares,
            (SELECT COUNT(*)::int FROM data_sources WHERE code IN ('diy-batik-solo-trans', 'jtg-trans-banyumas')) AS sources
        `);

      const before = (await queryCounts()).rows[0];
      expect(before).toEqual({
        bst_stops: 357,
        tbm_stops: 22,
        bst_routes: 5,
        tbm_routes: 2,
        fares: 2,
        sources: 2,
      });

      const sql = fs.readFileSync(MIGRATION_033_PATH, 'utf8');
      await pool.query(sql);

      const after = (await queryCounts()).rows[0];
      expect(after).toEqual(before);
    });
  }
);
