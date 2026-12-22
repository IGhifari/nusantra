import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const MIGRATION_031_PATH = path.join(
  REPO_ROOT,
  'db',
  'migrations',
  '031_add_semarang_and_jateng_rail.sql'
);

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

describeWithDb(
  'Semarang Raya & Central Java rail backbone (KA Joglosemarkerto JM & KA Kaligung KG) DB integration tests',
  () => {
    let pool;
    let app;
    const stopIds = {};
    const UNCONNECTED_FIXTURE_REGION = 'semarang_fixture';
    const UNCONNECTED_FIXTURE_STOP = 'fixture:jateng:semarang_fixture:1';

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
            'krl:B09',        // Manggarai (jabodetabek)
            'bdg:ka:BD',      // Bandung (bandung_raya)
            'bdg:ka:GJ07',    // Cirebon (bandung_raya GJ)
            'diy:krl:SLO',    // Solo Balapan (diy_solo KRL DIY)
            'smg:ka:JM01',    // Purwokerto (JM)
            'smg:ka:JM10',    // Semarang Tawang (JM)
            'smg:ka:JM14',    // Solo Balapan (JM)
            'smg:ka:KG01',    // Cirebon (KG)
            'smg:ka:KG08',    // Semarang Tawang (KG)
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

    it('GET /api/regions returns 5 active Java regions including semarang_raya and /api/meta/sources?region=semarang_raya lists JM & KG', async () => {
      const res = await request(app).get('/api/regions');
      expect(res.status).toBe(200);

      const activeRegions = res.body.regions.filter((r) => r.status === 'active');
      const activeCodes = activeRegions.map((r) => r.code).sort();
      expect(activeCodes).toEqual(['aceh', 'babel', 'bali', 'bandung_raya', 'cenderawasih', 'diy_solo', 'jabodetabek', 'jambi', 'kalbar', 'kalsel', 'kaltara', 'kalteng', 'kaltim', 'kepri', 'lombok', 'madura', 'maluku', 'malut', 'riau', 'semarang_raya', 'sorong', 'sulsel', 'sulteng', 'sultra', 'sulut', 'sumbagsel', 'sumbar', 'sumbawa', 'sumut', 'surabaya_raya', 'timor']);

      const byCode = new Map(res.body.regions.map((r) => [r.code, r]));
      expect(byCode.get('semarang_raya')).toMatchObject({
        code: 'semarang_raya',
        name: 'Semarang Raya',
        island: 'Jawa',
        timezone: 'Asia/Jakarta',
        center: { lat: -6.9667, lng: 110.4167 },
        default_zoom: 12,
        status: 'active',
        active_routes_count: 10,
        active_stops_count: 449,
        available_modes: ['ka_lokal', 'trans_semarang', 'trans_jateng', 'trans_banyumas'],
      });

      const metaRes = await request(app).get('/api/meta/sources?region=semarang_raya');
      expect(metaRes.status).toBe(200);
      expect(metaRes.body.coverage.total_routes).toBe(10);
      expect(metaRes.body.coverage.total_stops).toBe(449);
      expect(metaRes.body.sources.map((s) => s.code).sort()).toEqual([
        'gapeka-2026-kedung-sepur',
        'jtg-ka-joglosemarkerto',
        'jtg-ka-kaligung',
        'jtg-trans-banyumas',
        'jtg-trans-jateng',
        'smg-trans-semarang',
      ]);
    });

    it('plans Semarang Tawang -> Solo Balapan via KA Joglosemarkerto (JM, Rp130.000, fare_estimated=true, Access by KAI)', async () => {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:ka:JM10']}&to=${stopIds['diy:krl:SLO']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status).toBe(200);
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rides = best.legs.filter((l) => l.type === 'ride');
      const jmLeg = rides.find((l) => l.mode === 'ka_lokal' && l.route_code === 'JM');
      expect(jmLeg).toBeDefined();
      expect(jmLeg.region_code).toBe('semarang_raya');
      expect(jmLeg.est_fare_idr).toBe(130000);
      expect(jmLeg.est_ride_minutes).toBe(143);
      expect(best.total_est_fare_idr).toBe(130000);
      expect(best.fare_estimated).toBe(true);
      expect(best.jaklingko.applied).toBe(false);
      expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
    });

    it('plans Cirebon -> Semarang Tawang via KA Kaligung (KG, Rp110.000, fare_estimated=true, Access by KAI)', async () => {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:ka:GJ07']}&to=${stopIds['smg:ka:KG08']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status).toBe(200);
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rides = best.legs.filter((l) => l.type === 'ride');
      const kgLeg = rides.find((l) => l.mode === 'ka_lokal' && l.route_code === 'KG');
      expect(kgLeg).toBeDefined();
      expect(kgLeg.region_code).toBe('semarang_raya');
      expect(kgLeg.est_fare_idr).toBe(110000);
      expect(kgLeg.est_ride_minutes).toBe(210);
      expect(best.total_est_fare_idr).toBe(110000);
      expect(best.fare_estimated).toBe(true);
      expect(best.jaklingko.applied).toBe(false);
      expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
    });

    it('plans multimodal cross-Java routes: Manggarai -> Semarang Tawang (KRL + GJ/FU + KG, non-JakLingko) and Bandung -> Semarang Tawang', async () => {
      // 1. Manggarai (jabodetabek) -> Semarang Tawang (semarang_raya): KRL + GJ/FU + KG
      const jktRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['smg:ka:KG08']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(jktRes.status).toBe(200);
      expect(jktRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const jktRoute = jktRes.body.routes.find((r) => {
        const rides = r.legs.filter((l) => l.type === 'ride');
        const hasKrl = rides.some((l) => l.mode === 'krl');
        const hasPantura = rides.some((l) => l.route_code === 'GJ' || l.route_code === 'FU');
        const hasKg = rides.some((l) => l.route_code === 'KG');
        return hasKrl && hasPantura && hasKg;
      });
      expect(jktRoute).toBeDefined();
      expect(jktRoute.jaklingko.applied).toBe(false);
      expect(jktRoute.fare_estimated).toBe(true);
      expect(jktRoute.total_est_fare_idr).toBeGreaterThanOrEqual(260000);
      expect(jktRoute.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);

      // 2. Bandung (bandung_raya) -> Semarang Tawang (semarang_raya)
      const bdgRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['smg:ka:JM10']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
      );
      expect(bdgRes.status).toBe(200);
      expect(bdgRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const bdgBest = bdgRes.body.routes[0];
      const bdgRides = bdgBest.legs.filter((l) => l.type === 'ride');
      expect(bdgRides.some((l) => l.route_code === 'JM' || l.route_code === 'KG')).toBe(true);
      expect(bdgBest.jaklingko.applied).toBe(false);
      expect(bdgBest.fare_estimated).toBe(true);
      expect(bdgBest.total_est_fare_idr).toBeGreaterThan(0);
    });

    it('enforces <= 450m PostGIS transfers for JM/KG, keeps migration 031 idempotent, and still rejects semarang_fixture with HTTP 400', async () => {
      // 1. All transfers touching JM/KG stops (including the Ngrombo connection) must be <= 450 m.
      const distCheck = await pool.query(`
        SELECT
          sf.external_id AS from_ext,
          st.external_id AS to_ext,
          t.walk_distance_m,
          ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
        FROM transfers t
        JOIN stops sf ON sf.id = t.from_stop_id
        JOIN stops st ON st.id = t.to_stop_id
        WHERE sf.external_id LIKE 'smg:ka:%'
           OR st.external_id LIKE 'smg:ka:%'
      `);
      expect(distCheck.rowCount).toBe(36);
      for (const row of distCheck.rows) {
        expect(row.actual_m).toBeLessThanOrEqual(450);
        expect(row.walk_distance_m).toBeLessThanOrEqual(450);
      }

      // Zero fake transfer between KG01 Cirebon and Trans Cirebon TC-K2 (861 m > 450 m)
      const fakeCirebonTx = distCheck.rows.filter(
        (r) => r.from_ext.startsWith('bdg:tc:') || r.to_ext.startsWith('bdg:tc:')
      );
      expect(fakeCirebonTx).toHaveLength(0);

      // 2. Unconnected dummy region semarang_fixture MUST still be rejected with HTTP 400
      await pool.query(
        `INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
         VALUES ($1, 'Semarang Fixture', 'Jawa', 'Asia/Jakarta', -6.9932, 110.4203, 12, 'beta')
         ON CONFLICT (code) DO NOTHING`,
        [UNCONNECTED_FIXTURE_REGION]
      );
      const dummyStopRes = await pool.query(
        `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, metadata, is_active)
         VALUES ($1, 'FIXSMG', 'Simpang Lima Fixture Isolation', 'ka_lokal', $2, -6.9903, 110.4229, '{}'::jsonb, TRUE)
         ON CONFLICT (external_id) DO UPDATE SET is_active = TRUE
         RETURNING id`,
        [UNCONNECTED_FIXTURE_STOP, UNCONNECTED_FIXTURE_REGION]
      );
      const dummyStopId = Number(dummyStopRes.rows[0].id);

      for (const [fromId, toId] of [
        [stopIds['smg:ka:JM10'], dummyStopId],
        [dummyStopId, stopIds['smg:ka:JM10']],
        [stopIds['krl:B09'], dummyStopId],
      ]) {
        const blocked = await request(app).get(
          `/api/routes/plan?from=${fromId}&to=${toId}&depart_at=${DAYTIME_DEPART}`
        );
        expect(blocked.status).toBe(400);
        expect(blocked.body.error).toMatch(/wilayah berbeda/i);
      }

      // 3. Migration 031 idempotency check
      const queryCounts = () =>
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM regions WHERE code = 'semarang_raya' AND status = 'active') AS regions,
            (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'smg:ka:JM%' AND is_active = TRUE) AS jm_stops,
            (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'smg:ka:KG%' AND is_active = TRUE) AS kg_stops,
            (SELECT COUNT(*)::int FROM routes WHERE external_id IN ('smg:ka:joglosemarkerto', 'smg:ka:kaligung') AND is_active = TRUE) AS routes,
            (SELECT COUNT(*)::int FROM fares WHERE code IN ('JTG-KA-JOGLOSEMARKERTO', 'JTG-KA-KALIGUNG') AND is_active = TRUE) AS fares,
            (SELECT COUNT(*)::int FROM data_sources WHERE code IN ('jtg-ka-joglosemarkerto', 'jtg-ka-kaligung')) AS sources
        `);

      const before = (await queryCounts()).rows[0];
      expect(before).toEqual({
        regions: 1,
        jm_stops: 14,
        kg_stops: 8,
        routes: 2,
        fares: 2,
        sources: 2,
      });

      const sql = fs.readFileSync(MIGRATION_031_PATH, 'utf8');
      await pool.query(sql);

      const after = (await queryCounts()).rows[0];
      expect(after).toEqual(before);
    });
  }
);
