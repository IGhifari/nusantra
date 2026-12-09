import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const describeDb = TEST_DB_URL ? describe : describe.skip;
const DAYTIME_DEPART = '09:00';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_022_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/022_add_purwakarta_padalarang_link.sql'
);
const MIGRATION_025_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/025_add_garut_east_line.sql'
);

describeDb('Cross-region Jabodetabek <-> Bandung Raya (Purwakarta–Padalarang CG) DB integration tests', () => {
  let pool;
  let app;
  let stopIds = {};

  beforeAll(async () => {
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
          // Jabodetabek
          'krl:B09', // Manggarai
          'krl:C26', // Cikarang (KRL)
          'jkt:ka:LW01', // Cikarang (KA Lokal)
          'jkt:ka:LW10', // Purwakarta (Walahar)
          // Bandung Raya
          'bdg:ka:CG01', // Purwakarta (Lintas Garut)
          'bdg:ka:CG10', // Padalarang (Lintas Garut)
          'bdg:ka:PDL', // Padalarang (Bandung Raya)
          'bdg:ka:BD', // Bandung
          'bdg:ka:CCL', // Cicalengka (Bandung Raya)
          'bdg:ka:GR01', // Cicalengka (Lintas Garut)
          'bdg:ka:GR09', // Garut
          // DIY-Solo (unconnected control)
          'diy:krl:YK', // Yogyakarta
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('plans Purwakarta -> Padalarang (CG) at reference fare Rp8.000 with fare_estimated=true and Access by KAI warning', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:CG01']}&to=${stopIds['bdg:ka:CG10']}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('ka_lokal');
    expect(rideLegs[0].route_code).toBe('CG');
    expect(rideLegs[0].region_code).toBe('bandung_raya');
    expect(rideLegs[0].est_fare_idr).toBe(8000);
    expect(rideLegs[0].est_ride_minutes).toBeGreaterThanOrEqual(110);
    expect(best.total_est_fare_idr).toBe(8000);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans cross-region Cikarang -> Bandung (LW + CG + Commuter Line Bandung Raya) with exact Rp17.000 fare and no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['jkt:ka:LW01']}&to=${stopIds['bdg:ka:BD']}&modes=ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    expect(rideLegs.map((l) => l.route_code)).toEqual(['LW', 'CG', 'B']);
    expect(rideLegs[0].region_code).toBe('jabodetabek');
    expect(rideLegs[0].est_fare_idr).toBe(4000);
    expect(rideLegs[1].region_code).toBe('bandung_raya');
    expect(rideLegs[1].est_fare_idr).toBe(8000);
    expect(rideLegs[2].region_code).toBe('bandung_raya');
    expect(rideLegs[2].est_fare_idr).toBe(5000);

    expect(best.total_est_fare_idr).toBe(17000);
    expect(best.normal_est_fare_idr).toBe(17000);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);

    // Reverse direction (Bandung -> Cikarang) also works seamlessly
    const rev = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['jkt:ka:LW01']}&modes=ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(rev.status).toBe(200);
    expect(rev.body.routes[0].total_est_fare_idr).toBe(17000);
    expect(rev.body.routes[0].jaklingko.applied).toBe(false);
  });

  it('plans full cross-region Manggarai -> Bandung (KRL Cikarang + LW + CG + Commuter Line Bandung Raya) with per-leg fare isolation', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['bdg:ka:BD']}&modes=krl,ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    const krlLeg = rideLegs.find((l) => l.mode === 'krl');
    const lwLeg = rideLegs.find((l) => l.route_code === 'LW');
    const cgLeg = rideLegs.find((l) => l.route_code === 'CG');
    const bdgLeg = rideLegs.find((l) => l.route_code === 'B');

    expect(krlLeg).toBeTruthy();
    expect(lwLeg).toBeTruthy();
    expect(cgLeg).toBeTruthy();
    expect(bdgLeg).toBeTruthy();

    expect(krlLeg.region_code).toBe('jabodetabek');
    expect(krlLeg.est_fare_idr).toBeGreaterThanOrEqual(4000);
    expect(lwLeg.est_fare_idr).toBe(4000);
    expect(cgLeg.est_fare_idr).toBe(8000);
    expect(bdgLeg.est_fare_idr).toBe(5000);

    const sumLegs = rideLegs.reduce((acc, l) => acc + l.est_fare_idr, 0);
    expect(best.total_est_fare_idr).toBe(sumLegs);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
  });

  it('supports GET /api/stops?regions=jabodetabek,bandung_raya and connects Java spine with diy_solo', async () => {
    const combinedStops = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&limit=2000'
    );
    expect(combinedStops.status).toBe(200);
    expect(combinedStops.body.count).toBe(1771);
    const regionsPresent = new Set(combinedStops.body.stops.map((s) => s.region_code));
    expect([...regionsPresent].sort()).toEqual(['bandung_raya', 'jabodetabek']);

    const allJavaStops = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya,diy_solo&limit=3000'
    );
    expect(allJavaStops.status).toBe(200);
    expect(allJavaStops.body.count).toBe(2467);

    const badRegions = await request(app).get('/api/stops?regions=jabodetabek,unknown_city');
    expect(badRegions.status).toBe(400);

    // Connected Java spine pairs now route cleanly across Jabodetabek, Bandung Raya, and DIY-Solo
    for (const [fromId, toId] of [
      [stopIds['krl:B09'], stopIds['diy:krl:YK']],
      [stopIds['diy:krl:YK'], stopIds['krl:B09']],
      [stopIds['bdg:ka:BD'], stopIds['diy:krl:YK']],
      [stopIds['diy:krl:YK'], stopIds['bdg:ka:BD']],
    ]) {
      const linked = await request(app).get(
        `/api/routes/plan?from=${fromId}&to=${toId}&depart_at=${DAYTIME_DEPART}`
      );
      expect(linked.status).toBe(200);
      expect(linked.body.routes.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('plans Commuter Line Garut East (GR) Cicalengka -> Garut (Rp6.000 est), Bandung -> Garut (Rp11.000), and cross-region Manggarai -> Garut', async () => {
    // 1. Direct GR: Cicalengka (GR01) -> Garut (GR09) at Rp6.000 (fare_estimated=true, Access by KAI)
    const grRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:GR01']}&to=${stopIds['bdg:ka:GR09']}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(grRes.status).toBe(200);
    expect(grRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const grBest = grRes.body.routes[0];
    const grRides = grBest.legs.filter((l) => l.type === 'ride');
    expect(grRides).toHaveLength(1);
    expect(grRides[0].mode).toBe('ka_lokal');
    expect(grRides[0].route_code).toBe('GR');
    expect(grRides[0].est_fare_idr).toBe(6000);
    expect(grRides[0].est_ride_minutes).toBeGreaterThanOrEqual(90);
    expect(grBest.total_est_fare_idr).toBe(6000);
    expect(grBest.fare_estimated).toBe(true);
    expect(grBest.jaklingko.applied).toBe(false);
    expect(grBest.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);

    // 2. Multimodal Bandung -> Garut: Commuter Line Bandung Raya (B, Rp5.000) + Cicalengka transfer + GR (Rp6.000) = Rp11.000
    const bdgGarutRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['bdg:ka:GR09']}&modes=ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(bdgGarutRes.status).toBe(200);
    const bdgGarut = bdgGarutRes.body.routes[0];
    const bdgGarutRides = bdgGarut.legs.filter((l) => l.type === 'ride');
    expect(bdgGarutRides.map((l) => l.route_code)).toEqual(['B', 'GR']);
    expect(bdgGarutRides[0].est_fare_idr).toBe(5000);
    expect(bdgGarutRides[1].est_fare_idr).toBe(6000);
    expect(bdgGarut.total_est_fare_idr).toBe(11000);
    expect(bdgGarut.fare_estimated).toBe(true);
    expect(bdgGarut.jaklingko.applied).toBe(false);

    // 3. Cross-region Manggarai -> Garut succeeds (HTTP 200, no cross-region 400) and ends on GR
    const jktGarutRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['bdg:ka:GR09']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(jktGarutRes.status).toBe(200);
    expect(jktGarutRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const jktGarutRides = jktGarutRes.body.routes[0].legs.filter((l) => l.type === 'ride');
    expect(jktGarutRides[jktGarutRides.length - 1].route_code).toBe('GR');
    expect(jktGarutRes.body.routes[0].jaklingko.applied).toBe(false);
  });

  it('keeps migrations 022 & 025 strictly idempotent without duplicating Bandung Raya ka_lokal rows', async () => {
    const queryCounts = () =>
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM stops WHERE region_code = 'bandung_raya' AND mode = 'ka_lokal' AND is_active = TRUE) AS stops,
          (SELECT COUNT(*)::int FROM routes WHERE region_code = 'bandung_raya' AND mode = 'ka_lokal' AND is_active = TRUE) AS routes,
          (SELECT COUNT(*)::int FROM fares WHERE region_code = 'bandung_raya' AND mode = 'ka_lokal' AND is_active = TRUE) AS fares,
          (SELECT COUNT(*)::int FROM data_sources WHERE region_code = 'bandung_raya' AND mode = 'ka_lokal') AS sources
      `);

    const before = await queryCounts();
    await pool.query(fs.readFileSync(MIGRATION_022_PATH, 'utf8'));
    await pool.query(fs.readFileSync(MIGRATION_025_PATH, 'utf8'));
    const after = await queryCounts();

    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0]).toEqual({ stops: 82, routes: 14, fares: 14, sources: 14 });
  });
});
