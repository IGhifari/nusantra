import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const describeDb = TEST_DB_URL ? describe : describe.skip;
const DAYTIME_DEPART = '09:00';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_020_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/020_add_ka_lokal_jabodetabek.sql'
);
const MIGRATION_021_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/021_add_ka_lokal_walahar.sql'
);
const MIGRATION_023_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/023_add_ka_siliwangi.sql'
);

describeDb(
  'KA Lokal Jabodetabek (Merak LM, Pangrango PG, Walahar LW & Siliwangi SL) DB integration tests',
  () => {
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
          // Commuter Line Merak (LM)
          'jkt:ka:LM01', // Rangkasbitung (KA Lokal)
          'jkt:ka:LM06', // Serang
          'jkt:ka:LM11', // Merak
          // KA Pangrango (PG)
          'jkt:ka:PG01', // Bogor Paledang
          'jkt:ka:PG10', // Sukabumi
          // Commuter Line Walahar (LW)
          'jkt:ka:LW01', // Cikarang (KA Lokal)
          'jkt:ka:LW10', // Purwakarta
          // KA Siliwangi (SL)
          'jkt:ka:SL01', // Sukabumi (KA Siliwangi)
          'jkt:ka:SL06', // Cianjur
          'jkt:ka:SL09', // Cipatat
          // Existing Jabodetabek KRL hubs
          'krl:B09', // Manggarai
          'krl:C10', // Tanah Abang
          'krl:C26', // Cikarang (KRL)
          'krl:R22', // Rangkasbitung (KRL)
          'krl:B26', // Bogor (KRL)
          // Bandung Raya ka_lokal control stops
          'bdg:ka:PDL', // Padalarang
          'bdg:ka:BD',  // Bandung
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('exposes ka_lokal in Jabodetabek region metadata, /api/stops?mode=ka_lokal, and /api/meta/sources', async () => {
    const regRes = await request(app).get('/api/regions');
    expect(regRes.status).toBe(200);
    const jabo = regRes.body.regions.find((r) => r.code === 'jabodetabek');
    expect(jabo).toMatchObject({
      code: 'jabodetabek',
      active_routes_count: 70,
      active_stops_count: 1014,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal', 'whoosh', 'kapal_feri'],
    });

    const stopsRes = await request(app).get('/api/stops?region=jabodetabek&mode=ka_lokal&limit=100');
    expect(stopsRes.status).toBe(200);
    expect(stopsRes.body.count).toBe(41);
    expect(stopsRes.body.stops.every((s) => s.mode === 'ka_lokal')).toBe(true);

    const metaRes = await request(app).get('/api/meta/sources');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.coverage.by_mode.ka_lokal).toEqual({ routes: 13, stops: 41 });
    const sourceCodes = metaRes.body.sources
      .filter((s) => s.mode === 'ka_lokal')
      .map((s) => s.code)
      .sort();
    expect(sourceCodes).toEqual([
      'gapeka-2026-executive-argo-bromo-anggrek',
      'gapeka-2026-executive-argo-lawu',
      'gapeka-2026-executive-argo-semeru',
      'gapeka-2026-executive-blambangan-ekspres',
      'gapeka-2026-executive-gajayana',
      'gapeka-2026-executive-purwojaya',
      'gapeka-2026-executive-taksaka',
      'gapeka-2026-pso-airlangga',
      'gapeka-2026-pso-bengawan',
      'jkt-ka-merak',
      'jkt-ka-pangrango',
      'jkt-ka-siliwangi',
      'jkt-ka-walahar',
    ]);
  });

  it('plans Commuter Line Merak (LM) Rangkasbitung -> Serang & Rangkasbitung -> Merak at flat PSO Rp3.000 (fare_estimated=false)', async () => {
    for (const [label, toExtId, expectedMinRide] of [
      ['Rangkasbitung -> Serang', 'jkt:ka:LM06', 45],
      ['Rangkasbitung -> Merak', 'jkt:ka:LM11', 100],
    ]) {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds['jkt:ka:LM01']}&to=${stopIds[toExtId]}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status, label).toBe(200);
      expect(res.body.routes.length, label).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rideLegs = best.legs.filter((l) => l.type === 'ride');
      expect(rideLegs, label).toHaveLength(1);
      expect(rideLegs[0].mode, label).toBe('ka_lokal');
      expect(rideLegs[0].route_code, label).toBe('LM');
      expect(rideLegs[0].est_fare_idr, label).toBe(3000);
      expect(rideLegs[0].est_ride_minutes, label).toBeGreaterThanOrEqual(expectedMinRide);
      expect(best.total_est_fare_idr, label).toBe(3000);
      expect(best.fare_estimated, label).toBe(false);
      expect(best.jaklingko.applied, label).toBe(false);
      expect(best.warnings.some((w) => /Access by KAI/i.test(w)), label).toBe(true);
    }
  });

  it('plans multimodal Tanah Abang -> Serang (KRL Rangkasbitung + Commuter Line Merak LM) with separate fares and no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:C10']}&to=${stopIds['jkt:ka:LM06']}&modes=krl,ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    const krlLeg = rideLegs.find((l) => l.mode === 'krl');
    const lmLeg = rideLegs.find((l) => l.mode === 'ka_lokal' && l.route_code === 'LM');

    expect(krlLeg).toBeTruthy();
    expect(lmLeg).toBeTruthy();
    expect(krlLeg.est_fare_idr).toBeGreaterThanOrEqual(5000);
    expect(lmLeg.est_fare_idr).toBe(3000);
    expect(route.total_est_fare_idr).toBe(krlLeg.est_fare_idr + lmLeg.est_fare_idr);
    expect(route.jaklingko.applied).toBe(false);
    expect(route.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans KA Pangrango (PG) Bogor Paledang -> Sukabumi at Rp45.000 with fare_estimated=true and schedule notice', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['jkt:ka:PG01']}&to=${stopIds['jkt:ka:PG10']}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('ka_lokal');
    expect(rideLegs[0].route_code).toBe('PG');
    expect(rideLegs[0].est_fare_idr).toBe(45000);
    expect(rideLegs[0].est_ride_minutes).toBeGreaterThanOrEqual(95);
    expect(best.total_est_fare_idr).toBe(45000);
    expect(best.fare_estimated).toBe(true);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans multimodal Stasiun Bogor (KRL) -> Sukabumi via Bogor-Bogor Paledang skybridge transfer + KA Pangrango with no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B26']}&to=${stopIds['jkt:ka:PG10']}&modes=krl,ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const transferLeg = route.legs.find((l) => l.type === 'transfer');
    const pgLeg = route.legs.find((l) => l.type === 'ride' && l.mode === 'ka_lokal' && l.route_code === 'PG');

    expect(transferLeg).toBeTruthy();
    expect(transferLeg.notes).toMatch(/Skybridge|Bogor Paledang/i);
    expect(pgLeg).toBeTruthy();
    expect(pgLeg.est_fare_idr).toBe(45000);
    expect(route.total_est_fare_idr).toBe(45000);
    expect(route.fare_estimated).toBe(true);
    expect(route.jaklingko.applied).toBe(false);
  });

  it('plans Commuter Line Walahar (LW) Cikarang -> Purwakarta at flat PSO Rp4.000 (fare_estimated=false)', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['jkt:ka:LW01']}&to=${stopIds['jkt:ka:LW10']}&modes=ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const best = res.body.routes[0];
    const rideLegs = best.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('ka_lokal');
    expect(rideLegs[0].route_code).toBe('LW');
    expect(rideLegs[0].est_fare_idr).toBe(4000);
    expect(rideLegs[0].est_ride_minutes).toBeGreaterThanOrEqual(90);
    expect(best.total_est_fare_idr).toBe(4000);
    expect(best.fare_estimated).toBe(false);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans multimodal Manggarai -> Purwakarta (KRL Cikarang + Commuter Line Walahar LW) with separate fares and no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['jkt:ka:LW10']}&modes=krl,ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    const krlLeg = rideLegs.find((l) => l.mode === 'krl');
    const lwLeg = rideLegs.find((l) => l.mode === 'ka_lokal' && l.route_code === 'LW');
    const transferLeg = route.legs.find((l) => l.type === 'transfer');

    expect(krlLeg).toBeTruthy();
    expect(lwLeg).toBeTruthy();
    expect(transferLeg).toBeTruthy();
    expect(transferLeg.notes).toMatch(/Cikarang/i);
    expect(krlLeg.est_fare_idr).toBeGreaterThanOrEqual(4000);
    expect(lwLeg.est_fare_idr).toBe(4000);
    expect(route.total_est_fare_idr).toBe(krlLeg.est_fare_idr + lwLeg.est_fare_idr);
    expect(route.jaklingko.applied).toBe(false);
    expect(route.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('plans KA Siliwangi (SL) across all 3 official PSO fare zones (Rp3.000, Rp2.000, Rp5.000; fare_estimated=false)', async () => {
    for (const [label, fromExtId, toExtId, expectedFareIdr, expectedMinRide] of [
      ['Sukabumi -> Cianjur (Zona Barat)', 'jkt:ka:SL01', 'jkt:ka:SL06', 3000, 65],
      ['Cianjur -> Cipatat (Zona Timur)', 'jkt:ka:SL06', 'jkt:ka:SL09', 2000, 50],
      ['Sukabumi -> Cipatat (Lintas Cianjur)', 'jkt:ka:SL01', 'jkt:ka:SL09', 5000, 120],
    ]) {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds[fromExtId]}&to=${stopIds[toExtId]}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status, label).toBe(200);
      expect(res.body.routes.length, label).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rideLegs = best.legs.filter((l) => l.type === 'ride');
      expect(rideLegs, label).toHaveLength(1);
      expect(rideLegs[0].mode, label).toBe('ka_lokal');
      expect(rideLegs[0].route_code, label).toBe('SL');
      expect(rideLegs[0].est_fare_idr, label).toBe(expectedFareIdr);
      expect(rideLegs[0].est_ride_minutes, label).toBeGreaterThanOrEqual(expectedMinRide);
      expect(best.total_est_fare_idr, label).toBe(expectedFareIdr);
      expect(best.fare_estimated, label).toBe(false);
      expect(best.jaklingko.applied, label).toBe(false);
      expect(best.warnings.some((w) => /Access by KAI/i.test(w)), label).toBe(true);
    }
  });

  it('plans multimodal Bogor Paledang -> Cianjur (KA Pangrango PG + Sukabumi transfer + KA Siliwangi SL) at Rp48.000 without JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['jkt:ka:PG01']}&to=${stopIds['jkt:ka:SL06']}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    const pgLeg = rideLegs.find((l) => l.mode === 'ka_lokal' && l.route_code === 'PG');
    const slLeg = rideLegs.find((l) => l.mode === 'ka_lokal' && l.route_code === 'SL');
    const transferLeg = route.legs.find((l) => l.type === 'transfer');

    expect(pgLeg).toBeTruthy();
    expect(slLeg).toBeTruthy();
    expect(transferLeg).toBeTruthy();
    expect(transferLeg.notes).toMatch(/Sukabumi/i);
    expect(pgLeg.est_fare_idr).toBe(45000);
    expect(slLeg.est_fare_idr).toBe(3000);
    expect(route.total_est_fare_idr).toBe(48000);
    expect(route.fare_estimated).toBe(true);
    expect(route.jaklingko.applied).toBe(false);
    expect(route.warnings.some((w) => /Access by KAI/i.test(w))).toBe(true);
  });

  it('preserves Bandung Raya ka_lokal fare at Rp5.000 and keeps migrations 020, 021 & 023 strictly idempotent', async () => {
    const bdgRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:PDL']}&to=${stopIds['bdg:ka:BD']}&modes=ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(bdgRes.status).toBe(200);
    expect(bdgRes.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(bdgRes.body.routes[0].fare_estimated).toBe(false);

    const beforeCounts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM stops WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS stops,
        (SELECT COUNT(*)::int FROM routes WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS routes,
        (SELECT COUNT(*)::int FROM fares WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS fares,
        (SELECT COUNT(*)::int FROM data_sources WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS sources
    `);

    await pool.query(fs.readFileSync(MIGRATION_020_PATH, 'utf8'));
    await pool.query(fs.readFileSync(MIGRATION_021_PATH, 'utf8'));
    await pool.query(fs.readFileSync(MIGRATION_023_PATH, 'utf8'));

    const afterCounts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM stops WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS stops,
        (SELECT COUNT(*)::int FROM routes WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS routes,
        (SELECT COUNT(*)::int FROM fares WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS fares,
        (SELECT COUNT(*)::int FROM data_sources WHERE region_code = 'jabodetabek' AND mode = 'ka_lokal') AS sources
    `);

    expect(afterCounts.rows[0]).toEqual(beforeCounts.rows[0]);
    expect(afterCounts.rows[0]).toEqual({ stops: 41, routes: 13, fares: 13, sources: 13 });
  });
});
