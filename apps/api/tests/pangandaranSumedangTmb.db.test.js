import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const TEST_DB_URL = process.env.DATABASE_URL_TEST?.trim();
const describeDb = TEST_DB_URL ? describe : describe.skip;
const DAYTIME_DEPART = '10:00';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_029_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/029_add_pangandaran_sumedang_tmb.sql'
);

describeDb(
  'Penutup Celah Jawa Barat — DAMRI Banjar–Pangandaran, Bandung–Sumedang, & TMB K1–K5 DB integration tests',
  () => {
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
            'bdg:ka:BD',                  // Stasiun Bandung (Commuter Line B)
            'bdg:ka:PN01',                // Stasiun Bandung (KA Pangandaran)
            'bdg:ka:PN08',                // Stasiun Banjar (KA Pangandaran)
            'bdg:damri:DM02',             // Terminal Leuwipanjang (reused from 028)
            'bdg:damri:DM06',             // Stasiun Banjar (DAMRI)
            'bdg:damri:DM07',             // Terminal Pangandaran (DAMRI)
            'bdg:damri:DM08',             // Terminal Ciakar Sumedang (DAMRI)
            'bdg:tmb:node:11092796535',   // Bundaran Cibiru (TMB-K1)
            'bdg:tmb:node:11735248695',   // Seberang Borma Antapani (TMB-K5)
            'bdg:tmb:node:7835804493',    // Stasiun Hall (TMB-K2/K5)
            'bdg:tmb:node:11883306555',   // Sarijadi (TMB-K3)
            'bdg:tmb:node:11953687683',   // Terminal Leuwipanjang (TMB-K4)
            'bdg:mjt:node:13623613977',   // Pasar Ikan Modern Soreang (MJT K1)
            'diy:krl:YK',                 // Yogyakarta (DIY-Solo control)
          ],
        ]
      );
      stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
    });

    afterAll(async () => {
      if (pool) await pool.end();
    });

    it('plans Banjar -> Pangandaran (DM-PND, Rp80.000) and Bandung -> Pangandaran multimodal (PN + DM-PND = Rp180.000)', async () => {
      // 1. Direct DAMRI Banjar -> Pangandaran
      const directRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:damri:DM06']}&to=${stopIds['bdg:damri:DM07']}&modes=damri&depart_at=${DAYTIME_DEPART}`
      );
      expect(directRes.status).toBe(200);
      expect(directRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const direct = directRes.body.routes[0];
      const directRides = direct.legs.filter((l) => l.type === 'ride');
      expect(directRides).toHaveLength(1);
      expect(directRides[0].mode).toBe('damri');
      expect(directRides[0].route_code).toBe('DM-PND');
      expect(directRides[0].est_fare_idr).toBe(80000);
      expect(direct.total_est_fare_idr).toBe(80000);
      expect(direct.fare_estimated).toBe(true);
      expect(direct.jaklingko.applied).toBe(false);
      expect(direct.warnings.some((w) => /DAMRI Apps/i.test(w))).toBe(true);

      // 2. Multimodal Bandung -> Pangandaran (KA Pangandaran Rp100.000 + DAMRI DM-PND Rp80.000 = Rp180.000)
      const multiRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['bdg:damri:DM07']}&modes=ka_lokal,damri&depart_at=${DAYTIME_DEPART}`
      );
      expect(multiRes.status).toBe(200);
      expect(multiRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const multi = multiRes.body.routes[0];
      const multiRides = multi.legs.filter((l) => l.type === 'ride');
      expect(multiRides.map((l) => l.route_code)).toEqual(['PN', 'DM-PND']);
      expect(multiRides[0].est_fare_idr).toBe(100000);
      expect(multiRides[1].est_fare_idr).toBe(80000);
      expect(multi.total_est_fare_idr).toBe(180000);
      expect(multi.fare_estimated).toBe(true);
      expect(multi.jaklingko.applied).toBe(false);
      expect(multi.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
      expect(multi.warnings.some((w) => /DAMRI Apps/i.test(w))).toBe(true);
    });

    it('plans Terminal Leuwipanjang -> Terminal Ciakar Sumedang (DM-SMD, Rp40.000, reusing DM02)', async () => {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:damri:DM02']}&to=${stopIds['bdg:damri:DM08']}&modes=damri&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status).toBe(200);
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rides = best.legs.filter((l) => l.type === 'ride');
      expect(rides).toHaveLength(1);
      expect(rides[0].mode).toBe('damri');
      expect(rides[0].route_code).toBe('DM-SMD');
      expect(rides[0].est_fare_idr).toBe(40000);
      expect(best.total_est_fare_idr).toBe(40000);
      expect(best.fare_estimated).toBe(true);
      expect(best.jaklingko.applied).toBe(false);
      expect(best.warnings.some((w) => /DAMRI Apps/i.test(w))).toBe(true);
    });

    it('plans TMB direct rides at official Rp3.000 (fare_estimated=false) and isolates TMB <-> MJT from MJT 120-min free integration', async () => {
      // 1. Direct TMB-K5: Seberang Borma Antapani -> Stasiun Hall (Rp3.000 official QRIS)
      const tmbRes = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:tmb:node:11735248695']}&to=${stopIds['bdg:tmb:node:7835804493']}&modes=tmb&depart_at=${DAYTIME_DEPART}`
      );
      expect(tmbRes.status).toBe(200);
      expect(tmbRes.body.routes.length).toBeGreaterThanOrEqual(1);

      const tmbBest = tmbRes.body.routes[0];
      const tmbRides = tmbBest.legs.filter((l) => l.type === 'ride');
      expect(tmbRides).toHaveLength(1);
      expect(tmbRides[0].mode).toBe('tmb');
      expect(tmbRides[0].route_code).toBe('TMB-K5');
      expect(tmbRides[0].est_fare_idr).toBe(3000);
      expect(tmbBest.total_est_fare_idr).toBe(3000);
      expect(tmbBest.normal_est_fare_idr).toBe(3000);
      expect(tmbBest.fare_estimated).toBe(false);
      expect(tmbBest.jaklingko.applied).toBe(false);

      // 2. MJT -> TMB: Soreang (MJT K1 Rp4.900) -> Bundaran Cibiru (TMB-K1 Rp3.000) = Rp7.900 (NO free 120-min transfer!)
      const mjtToTmb = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:mjt:node:13623613977']}&to=${stopIds['bdg:tmb:node:11092796535']}&modes=mjt,tmb&depart_at=${DAYTIME_DEPART}`
      );
      expect(mjtToTmb.status).toBe(200);
      expect(mjtToTmb.body.routes.length).toBeGreaterThanOrEqual(1);

      const mjtTmbRoute = mjtToTmb.body.routes[0];
      const mjtTmbRides = mjtTmbRoute.legs.filter((l) => l.type === 'ride');
      const mjtLeg = mjtTmbRides.find((l) => l.mode === 'mjt');
      const tmbLeg = mjtTmbRides.find((l) => l.mode === 'tmb');
      expect(mjtLeg).toBeTruthy();
      expect(tmbLeg).toBeTruthy();
      expect(mjtLeg.est_fare_idr).toBe(4900);
      expect(tmbLeg.est_fare_idr).toBe(3000);
      expect(mjtTmbRoute.total_est_fare_idr).toBe(
        mjtTmbRides.reduce((sum, l) => sum + l.est_fare_idr, 0)
      );
      expect(mjtTmbRoute.total_est_fare_idr).toBeGreaterThanOrEqual(7900);
      expect(mjtTmbRoute.jaklingko.applied).toBe(false);

      // 3. TMB -> MJT: Bundaran Cibiru (TMB-K1 Rp3.000) -> Soreang (MJT K1 Rp4.900) = Rp7.900 (NO free 120-min transfer!)
      const tmbToMjt = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:tmb:node:11092796535']}&to=${stopIds['bdg:mjt:node:13623613977']}&modes=tmb,mjt&depart_at=${DAYTIME_DEPART}`
      );
      expect(tmbToMjt.status).toBe(200);
      expect(tmbToMjt.body.routes.length).toBeGreaterThanOrEqual(1);

      const tmbMjtRoute = tmbToMjt.body.routes[0];
      const tmbMjtRides = tmbMjtRoute.legs.filter((l) => l.type === 'ride');
      expect(tmbMjtRides.some((l) => l.mode === 'tmb' && l.est_fare_idr === 3000)).toBe(true);
      expect(tmbMjtRides.some((l) => l.mode === 'mjt' && l.est_fare_idr === 4900)).toBe(true);
      expect(tmbMjtRoute.total_est_fare_idr).toBeGreaterThanOrEqual(7900);
      expect(tmbMjtRoute.jaklingko.applied).toBe(false);
    });

    it('enforces PostGIS transfer limits (<= 450m rail/DAMRI, <= 300m MJT/TMB, zero fake KAC/PND/SMD), connects to diy_solo, and keeps migration 029 idempotent', async () => {
      // 1. All transfers touching DM06/DM07/DM08 or TMB obey strict PostGIS limits
      const distCheck = await pool.query(`
        SELECT
          sf.external_id AS from_ext,
          sf.mode AS from_mode,
          st.external_id AS to_ext,
          st.mode AS to_mode,
          t.walk_distance_m,
          ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
        FROM transfers t
        JOIN stops sf ON sf.id = t.from_stop_id
        JOIN stops st ON st.id = t.to_stop_id
        WHERE sf.mode = 'tmb' OR st.mode = 'tmb'
           OR sf.external_id IN ('bdg:damri:DM06', 'bdg:damri:DM07', 'bdg:damri:DM08')
           OR st.external_id IN ('bdg:damri:DM06', 'bdg:damri:DM07', 'bdg:damri:DM08')
      `);
      expect(distCheck.rowCount).toBe(168);
      for (const row of distCheck.rows) {
        const isMjtOrTmbOnly =
          (row.from_mode === 'tmb' && row.to_mode === 'mjt') ||
          (row.from_mode === 'mjt' && row.to_mode === 'tmb') ||
          (row.from_mode === 'tmb' && row.to_mode === 'tmb');
        const maxM = isMjtOrTmbOnly ? 300 : 450;
        expect(row.actual_m).toBeLessThanOrEqual(maxM);
        expect(row.walk_distance_m).toBeLessThanOrEqual(maxM);
        // Zero artificial transfers at Pangandaran, Sumedang Ciakar, or Stasiun Kiaracondong (1249m)
        expect(row.from_ext).not.toBe('bdg:damri:DM07');
        expect(row.to_ext).not.toBe('bdg:damri:DM07');
        expect(row.from_ext).not.toBe('bdg:damri:DM08');
        expect(row.to_ext).not.toBe('bdg:damri:DM08');
        expect(row.from_ext).not.toBe('bdg:ka:KAC');
        expect(row.to_ext).not.toBe('bdg:ka:KAC');
      }

      // 2. Connected Java spine: Pangandaran / Sumedang / TMB now route to Yogyakarta via KA Lodaya
      for (const originKey of [
        'bdg:damri:DM07',
        'bdg:damri:DM08',
        'bdg:tmb:node:11092796535',
      ]) {
        const linked = await request(app).get(
          `/api/routes/plan?from=${stopIds[originKey]}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
        );
        expect(linked.status).toBe(200);
        expect(linked.body.routes.length).toBeGreaterThanOrEqual(1);
      }

      // 3. Idempotency of migration 029
      const queryCounts = () =>
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM stops WHERE mode = 'damri' AND is_active = TRUE) AS damri_stops,
            (SELECT COUNT(*)::int FROM routes WHERE mode = 'damri' AND is_active = TRUE) AS damri_routes,
            (SELECT COUNT(*)::int FROM stops WHERE mode = 'tmb' AND is_active = TRUE) AS tmb_stops,
            (SELECT COUNT(*)::int FROM routes WHERE mode = 'tmb' AND is_active = TRUE) AS tmb_routes,
            (SELECT COUNT(*)::int FROM fares WHERE code IN ('JBR-DAMRI-PND', 'JBR-DAMRI-SMD', 'BDG-TMB') AND is_active = TRUE) AS fares,
            (SELECT COUNT(*)::int FROM data_sources WHERE code IN ('jbr-damri-jabar', 'bdg-tmb')) AS sources
        `);

      const before = await queryCounts();
      await pool.query(fs.readFileSync(MIGRATION_029_PATH, 'utf8'));
      const after = await queryCounts();

      expect(after.rows[0]).toEqual(before.rows[0]);
      expect(after.rows[0]).toEqual({
        damri_stops: 13,
        damri_routes: 10,
        tmb_stops: 223,
        tmb_routes: 5,
        fares: 3,
        sources: 2,
      });
    });
  }
);
