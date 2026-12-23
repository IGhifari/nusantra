import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const MIGRATION_034_PATH = path.join(
  REPO_ROOT,
  'db',
  'migrations',
  '034_add_surabaya_and_jatim_rail.sql'
);

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;
const DAYTIME_DEPART = '2026-12-08T08:00:00%2B07:00';
const SURABAYA_STOP_EXTERNAL_IDS = [
  'sby:ka:SC01',
  'sby:ka:SC08',
  'sby:ka:AE02',
  'sby:ka:AE10',
  'sby:ka:PN02',
  'sby:ka:PN10',
  'sby:ka:JG01',
  'sby:ka:JG04',
  'diy:krl:YK',
  'diy:krl:SLO',
  'smg:ka:JM10',
];

describeWithDb(
  'Surabaya Raya & East Java rail backbone (SC, AE, PN, PW, JG) DB integration tests',
  () => {
    let pool;
    let app;
    const stopIds = {};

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
        [SURABAYA_STOP_EXTERNAL_IDS]
      );
      for (const row of lookup.rows) {
        stopIds[row.external_id] = Number(row.id);
      }
    });

    afterAll(async () => {
      if (pool) {
        await pool.end();
      }
    });

    it('GET /api/regions exposes surabaya_raya as the fifth active Java region', async () => {
      const res = await request(app).get('/api/regions');
      expect(res.status).toBe(200);

      const activeCodes = res.body.regions
        .filter((r) => r.status === 'active')
        .map((r) => r.code)
        .sort();
      expect(activeCodes).toEqual([
        'aceh',
        'babel',
        'bali',
        'bandung_raya',
        'cenderawasih',
        'diy_solo',
        'jabodetabek',
        'jambi',
        'kalbar',
        'kalsel',
        'kaltara',
        'kalteng',
        'kaltim',
        'kepri',
        'lombok',
        'madura',
        'maluku',
        'malut',
        'riau',
        'semarang_raya',
        'sorong',
        'sulsel',
        'sulteng',
        'sultra',
        'sulut',
        'sumbagsel',
        'sumbar',
        'sumbawa',
        'sumut',
        'surabaya_raya',
        'timor',
      ]);

      const byCode = new Map(res.body.regions.map((r) => [r.code, r]));
      expect(byCode.get('surabaya_raya')).toMatchObject({
        code: 'surabaya_raya',
        name: 'Surabaya Raya',
        island: 'Jawa',
        timezone: 'Asia/Jakarta',
        center: { lat: -7.2575, lng: 112.7521 },
        default_zoom: 11,
        status: 'active',
        active_routes_count: 16,
        active_stops_count: 195,
        available_modes: ['ka_lokal', 'suroboyo_bus', 'trans_jatim', 'kapal_feri'],
      });
    });

    it('GET /api/meta/sources?region=surabaya_raya preserves rail coverage alongside the bus network', async () => {
      const res = await request(app).get('/api/meta/sources?region=surabaya_raya');
      expect(res.status).toBe(200);
      expect(res.body.coverage.total_routes).toBe(16);
      expect(res.body.coverage.total_stops).toBe(195);
      expect(res.body.coverage.total_transfers).toBe(21);
      expect(res.body.coverage.by_mode.ka_lokal).toEqual({ routes: 11, stops: 93 });
      expect(res.body.service_hours).toEqual({
        routes_with_windows: 16,
        assumed_routes: 6,
      });
      expect(res.body.sources.filter((s) => s.mode === 'ka_lokal').map((s) => s.code).sort()).toEqual([
        'gapeka-2026-blorasura',
        'gapeka-2026-dhoho',
        'gapeka-2026-pandanwangi',
        'gapeka-2026-pso-sri-tanjung',
        'gapeka-2026-pso-tawangalun',
        'gapeka-2026-supas',
        'jtg-cl-jenggala',
        'jtg-cl-penataran',
        'jtg-ka-ambarawa-ekspres',
        'jtg-ka-probowangi',
        'jtg-ka-sancaka',
      ]);
    });

    it('plans direct SC, AE, PN, and JG trips with region-scoped fares', async () => {
      const scRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['sby:ka:SC01']}&to=${stopIds['sby:ka:SC08']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(scRes.status).toBe(200);
      const scRoute = scRes.body.routes.find((r) =>
        r.legs.some((l) => l.type === 'ride' && l.route_code === 'SC')
      );
      expect(scRoute).toBeDefined();
      const scLeg = scRoute.legs.find((l) => l.type === 'ride' && l.route_code === 'SC');
      expect(scLeg.region_code).toBe('surabaya_raya');
      expect(scLeg.est_fare_idr).toBe(220000);
      expect(scRoute.total_est_fare_idr).toBe(220000);
      expect(scRoute.fare_estimated).toBe(true);
      expect(scRoute.jaklingko.applied).toBe(false);

      const aeRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['sby:ka:AE02']}&to=${stopIds['sby:ka:AE10']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(aeRes.status).toBe(200);
      const aeRoute = aeRes.body.routes.find((r) =>
        r.legs.some((l) => l.type === 'ride' && l.route_code === 'AE')
      );
      expect(aeRoute).toBeDefined();
      const aeLeg = aeRoute.legs.find((l) => l.type === 'ride' && l.route_code === 'AE');
      expect(aeLeg.est_fare_idr).toBe(100000);
      expect(aeRoute.total_est_fare_idr).toBe(100000);
      expect(aeRoute.fare_estimated).toBe(true);

      const pnRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['sby:ka:PN02']}&to=${stopIds['sby:ka:PN10']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
      );
      expect(pnRes.status).toBe(200);
      const pnRoute = pnRes.body.routes.find((r) =>
        r.legs.length === 1 && r.legs[0].route_code === 'PN'
      );
      expect(pnRoute).toBeDefined();
      const pnLeg = pnRoute.legs.find((l) => l.type === 'ride' && l.route_code === 'PN');
      expect(pnLeg.route_name).toContain('Penataran');
      expect(pnRoute.warnings.join(' ')).not.toMatch(/Pangandaran|Bandung.Banjar/);
      expect(pnLeg.est_fare_idr).toBe(12000);
      expect(pnRoute.total_est_fare_idr).toBe(12000);
      expect(pnRoute.fare_estimated).toBe(false);

      const jgRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['sby:ka:JG01']}&to=${stopIds['sby:ka:JG04']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
      );
      expect(jgRes.status).toBe(200);
      const jgRoute = jgRes.body.routes.find((r) =>
        r.legs.some((l) => l.type === 'ride' && l.route_code === 'JG')
      );
      expect(jgRoute).toBeDefined();
      const jgLeg = jgRoute.legs.find((l) => l.type === 'ride' && l.route_code === 'JG');
      expect(jgLeg.est_fare_idr).toBe(5000);
      expect(jgRoute.total_est_fare_idr).toBe(5000);
      expect(jgRoute.fare_estimated).toBe(false);
    });

    it('connects surabaya_raya to diy_solo and semarang_raya in both directions', async () => {
      const ykToSgu = await request(app).get(
        `/api/routes/plan?from=${stopIds['diy:krl:YK']}&to=${stopIds['sby:ka:SC08']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(ykToSgu.status).toBe(200);
      expect(
        ykToSgu.body.routes.some((r) =>
          r.legs.some((l) => l.type === 'ride' && l.route_code === 'SC')
        )
      ).toBe(true);

      const sguToSlo = await request(app).get(
        `/api/routes/plan?from=${stopIds['sby:ka:SC08']}&to=${stopIds['diy:krl:SLO']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(sguToSlo.status).toBe(200);
      expect(
        sguToSlo.body.routes.some((r) =>
          r.legs.some((l) => l.type === 'ride' && l.route_code === 'SC')
        )
      ).toBe(true);

      const smgToSbi = await request(app).get(
        `/api/routes/plan?from=${stopIds['smg:ka:JM10']}&to=${stopIds['sby:ka:AE10']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(smgToSbi.status).toBe(200);
      expect(
        smgToSbi.body.routes.some((r) =>
          r.legs.some((l) => l.type === 'ride' && l.route_code === 'AE')
        )
      ).toBe(true);
    });

    it('keeps JG at 4 boarding stops and migration 034 idempotent with verified rail transfers', async () => {
      const jgStops = await pool.query(
        `
        SELECT s.external_id
        FROM route_stops rs
        JOIN routes r ON r.id = rs.route_id
        JOIN stops s ON s.id = rs.stop_id
        WHERE r.external_id = 'sby:ka:jenggala' AND rs.direction_id = 0
        ORDER BY rs.stop_sequence
        `
      );
      expect(jgStops.rows.map((r) => r.external_id)).toEqual([
        'sby:ka:JG01',
        'sby:ka:JG02',
        'sby:ka:JG03',
        'sby:ka:JG04',
      ]);

      const transferCheck = await pool.query(`
        SELECT
          sf.external_id AS from_ext,
          st.external_id AS to_ext,
          t.walk_distance_m,
          ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
        FROM transfers t
        JOIN stops sf ON sf.id = t.from_stop_id
        JOIN stops st ON st.id = t.to_stop_id
        WHERE sf.mode IN ('ka_lokal', 'krl_diy') AND st.mode IN ('ka_lokal', 'krl_diy')
          AND (sf.external_id LIKE 'sby:ka:%' OR st.external_id LIKE 'sby:ka:%')
      `);
      expect(transferCheck.rowCount).toBe(27);
      for (const row of transferCheck.rows) {
        expect(row.actual_m).toBeLessThanOrEqual(450);
        expect(row.walk_distance_m).toBeLessThanOrEqual(450);
      }

      const queryCounts = () =>
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM regions WHERE code = 'surabaya_raya' AND status = 'active') AS regions,
            (SELECT COUNT(*)::int FROM stops WHERE region_code = 'surabaya_raya' AND mode = 'ka_lokal' AND is_active) AS stops,
            (SELECT COUNT(*)::int FROM routes WHERE region_code = 'surabaya_raya' AND mode = 'ka_lokal' AND is_active) AS routes,
            (SELECT COUNT(*)::int FROM fares WHERE region_code = 'surabaya_raya' AND mode = 'ka_lokal' AND is_active) AS fares,
            (SELECT COUNT(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.region_code = 'surabaya_raya' AND r.mode = 'ka_lokal') AS route_stops,
            (SELECT COUNT(*)::int FROM route_service_windows rsw JOIN routes r ON r.id = rsw.route_id WHERE r.region_code = 'surabaya_raya' AND r.mode = 'ka_lokal') AS windows,
            (SELECT COUNT(*)::int FROM data_sources WHERE region_code = 'surabaya_raya' AND mode = 'ka_lokal') AS sources
        `);

      const before = (await queryCounts()).rows[0];
      expect(before).toEqual({
        regions: 1,
        stops: 93,
        routes: 11,
        fares: 11,
        route_stops: 297,
        windows: 11,
        sources: 11,
      });

      const sql = fs.readFileSync(MIGRATION_034_PATH, 'utf8');
      await pool.query(sql);

      const after = (await queryCounts()).rows[0];
      expect(after).toEqual(before);
    });
  }
);
