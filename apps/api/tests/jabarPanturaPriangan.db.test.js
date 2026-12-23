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
const MIGRATION_027_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/027_add_jabar_pantura_priangan.sql'
);

describeDb('Paket B Jawa Barat — Pantura (GJ + TC-K2) & Priangan Timur (PN) DB integration tests', () => {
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
          'krl:B09',                 // Manggarai (Jabodetabek)
          'jkt:ka:LW08',             // Cikampek (KA Walahar, Jabodetabek)
          'bdg:ka:GJ01',             // Gambir (GJ)
          'bdg:ka:GJ03',             // Cikampek (GJ)
          'bdg:ka:GJ07',             // Cirebon (GJ)
          'bdg:ka:BD',               // Bandung (Commuter Line B)
          'bdg:ka:PN01',             // Bandung (KA Pangandaran)
          'bdg:ka:PN06',             // Tasikmalaya (KA Pangandaran)
          'bdg:ka:PN08',             // Banjar (KA Pangandaran)
          'bdg:tc:node:13098046327', // Terminal Harjamukti (TC-K2)
          'bdg:tc:node:13098046314', // Grage Mall (TC-K2)
          'bdg:tc:node:13098046294', // Keraton Kacirebonan (TC-K2)
          'diy:krl:YK',              // Yogyakarta (DIY-Solo control)
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('plans Cikampek (LW08) -> Cirebon (GJ07) via KA Gunungjati/Cakrabuana at Rp150.000 (fare_estimated=true, Access by KAI, non-JakLingko)', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['jkt:ka:LW08']}&to=${stopIds['bdg:ka:GJ07']}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rides = best.legs.filter((l) => l.type === 'ride');
    expect(rides).toHaveLength(1);
    expect(rides[0].mode).toBe('ka_lokal');
    expect(rides[0].route_code).toBe('GJ');
    expect(rides[0].est_fare_idr).toBe(150000);
    expect(best.total_est_fare_idr).toBe(150000);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans cross-region Manggarai -> Cirebon (KRL Cikarang + GJ via Bekasi) with per-leg fare isolation and non-JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['bdg:ka:GJ07']}&modes=krl,ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rides = best.legs.filter((l) => l.type === 'ride');
    const krlLeg = rides.find((l) => l.mode === 'krl');
    const gjLeg = rides.find((l) => l.route_code === 'GJ');

    expect(krlLeg).toBeTruthy();
    expect(gjLeg).toBeTruthy();
    expect(krlLeg.region_code).toBe('jabodetabek');
    expect(krlLeg.est_fare_idr).toBeGreaterThanOrEqual(3000);
    expect(gjLeg.region_code).toBe('bandung_raya');
    expect(gjLeg.est_fare_idr).toBe(150000);

    const sumLegs = rides.reduce((acc, l) => acc + l.est_fare_idr, 0);
    expect(best.total_est_fare_idr).toBe(sumLegs);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans Bandung -> Tasikmalaya and Bandung -> Banjar via KA Pangandaran (PN) at Rp100.000 (fare_estimated=true, Access by KAI, non-JakLingko)', async () => {
    for (const destKey of ['bdg:ka:PN06', 'bdg:ka:PN08']) {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds[destKey]}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status).toBe(200);
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rides = best.legs.filter((l) => l.type === 'ride');
      expect(rides).toHaveLength(1);
      expect(rides[0].mode).toBe('ka_lokal');
      expect(rides[0].route_code).toBe('PN');
      expect(rides[0].route_name).toContain('Pangandaran');
      expect(best.warnings.join(' ')).toContain('KA Pangandaran');
      expect(rides[0].est_fare_idr).toBe(100000);
      expect(best.total_est_fare_idr).toBe(100000);
      expect(best.fare_estimated).toBe(true);
      expect(best.jaklingko.applied).toBe(false);
      expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
    }
  });

  it('plans BRT Trans Cirebon Koridor 2 (TC-K2) loop rides at flat Rp5.000 (non-JakLingko & non-MJT 120-min)', async () => {
    // Outbound half of loop: Terminal Harjamukti -> Keraton Kacirebonan
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:tc:node:13098046327']}&to=${stopIds['bdg:tc:node:13098046294']}&modes=trans_cirebon&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rides = best.legs.filter((l) => l.type === 'ride');
    expect(rides).toHaveLength(1);
    expect(rides[0].mode).toBe('trans_cirebon');
    expect(rides[0].route_code).toBe('TC-K2');
    expect(rides[0].est_fare_idr).toBe(5000);
    expect(best.total_est_fare_idr).toBe(5000);
    expect(best.normal_est_fare_idr).toBe(5000);
    expect(best.fare_estimated).toBe(false);
    expect(best.jaklingko.applied).toBe(false);

    // Loop return across closing edge: Keraton Kacirebonan -> Grage Mall (via Terminal Harjamukti)
    const loopRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:tc:node:13098046294']}&to=${stopIds['bdg:tc:node:13098046314']}&modes=trans_cirebon&depart_at=${DAYTIME_DEPART}`
    );
    expect(loopRes.status).toBe(200);
    expect(loopRes.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(loopRes.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(loopRes.body.routes[0].jaklingko.applied).toBe(false);
  });

  it('enforces strict <= 450m PostGIS transfers (no fake walk transfer GJ07 Cirebon <-> TC-K2) and connects Pantura/Priangan to diy_solo', async () => {
    // 1. All transfers touching GJ/PN/TC stops must be <= 450m in PostGIS
    const distCheck = await pool.query(`
      SELECT
        sf.external_id AS from_ext,
        st.external_id AS to_ext,
        t.walk_distance_m,
        ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
      FROM transfers t
      JOIN stops sf ON sf.id = t.from_stop_id
      JOIN stops st ON st.id = t.to_stop_id
      WHERE sf.external_id LIKE 'bdg:ka:GJ%'
         OR sf.external_id LIKE 'bdg:ka:PN%'
         OR sf.external_id LIKE 'bdg:tc:%'
         OR st.external_id LIKE 'bdg:ka:GJ%'
         OR st.external_id LIKE 'bdg:ka:PN%'
         OR st.external_id LIKE 'bdg:tc:%'
    `);
    expect(distCheck.rowCount).toBe(28);
    for (const row of distCheck.rows) {
      expect(row.actual_m).toBeLessThanOrEqual(450);
      expect(row.walk_distance_m).toBeLessThanOrEqual(450);
    }

    // 2. Opsi A: Zero fake transfer between GJ07 Stasiun Cirebon and TC-K2 (closest stop is 861m > 450m)
    const fakeCirebonTx = distCheck.rows.filter(
      (r) =>
        (r.from_ext === 'bdg:ka:GJ07' && r.to_ext.startsWith('bdg:tc:')) ||
        (r.to_ext === 'bdg:ka:GJ07' && r.from_ext.startsWith('bdg:tc:'))
    );
    expect(fakeCirebonTx).toHaveLength(0);

    // 3. Connected Java spine: Pantura (Cirebon) & Priangan (Banjar) now route to Yogyakarta via FU / LD
    for (const jabarKey of ['bdg:ka:GJ07', 'bdg:ka:PN08']) {
      const linked = await request(app).get(
        `/api/routes/plan?from=${stopIds[jabarKey]}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
      );
      expect(linked.status).toBe(200);
      expect(linked.body.routes.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps migration 027 strictly idempotent without duplicating GJ, PN, or TC-K2 rows', async () => {
    const queryCounts = () =>
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'bdg:ka:GJ%' AND is_active = TRUE) AS gj_stops,
          (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'bdg:ka:PN%' AND is_active = TRUE) AS pn_stops,
          (SELECT COUNT(*)::int FROM stops WHERE mode = 'trans_cirebon' AND is_active = TRUE) AS tc_stops,
          (SELECT COUNT(*)::int FROM routes WHERE external_id IN ('bdg:ka:gunungjati', 'bdg:ka:pangandaran', 'bdg:tc:k2') AND is_active = TRUE) AS routes,
          (SELECT COUNT(*)::int FROM fares WHERE code IN ('JBR-KA-PANTURA', 'JBR-KA-PANGANDARAN', 'JBR-TRANS-CIREBON') AND is_active = TRUE) AS fares,
          (SELECT COUNT(*)::int FROM data_sources WHERE code IN ('jbr-ka-pantura', 'jbr-ka-pangandaran', 'jbr-trans-cirebon')) AS sources
      `);

    const before = await queryCounts();
    await pool.query(fs.readFileSync(MIGRATION_027_PATH, 'utf8'));
    const after = await queryCounts();

    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0]).toEqual({
      gj_stops: 7,
      pn_stops: 8,
      tc_stops: 44,
      routes: 3,
      fares: 3,
      sources: 3,
    });
  });
});
