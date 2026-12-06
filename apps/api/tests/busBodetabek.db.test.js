import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const describeDb = TEST_DB_URL ? describe : describe.skip;
const DAYTIME_DEPART = '09:00';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_019_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/019_add_bus_bodetabek.sql'
);

describeDb('Bus Bodetabek (Jabodetabek mode bus_bodetabek) DB integration tests', () => {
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
          // Bus Tayo Tangerang (K1-K4)
          'bodetabek:ty:node:11920693545', // Terminal Poris Plawad (TY-K1/TY-K2)
          'bodetabek:ty:node:11920693558', // Jatake (TY-K1)
          'bodetabek:ty:node:11920693585', // Tangcity Mall (TY-K3)
          'bodetabek:ty:node:11920693572', // Bus Stop CBD Ciledug (TY-K3)
          // BisKita Trans Depok (K1)
          'bodetabek:td:node:7241946904',  // Terminal Depok Baru
          'bodetabek:td:node:12644276456', // Pasar Segar I
          'bodetabek:td:node:11684382598', // Stasiun LRT Harjamukti 1
          // BisKita Trans Bekasi Patriot (K1)
          'bodetabek:bk:node:9201422134',  // Summarecon Bekasi
          'bodetabek:bk:node:12646523970', // Stasiun LRT Bekasi Barat
          'bodetabek:bk:node:12646533245', // Pasar Alam Vida
          // BisKita Trans Pakuan Bogor (K1)
          'bodetabek:tp:node:14051283379', // Terminal Bubulak
          'bodetabek:tp:way:158840510',    // Halte Cidangiang
          // Existing Jabodetabek hubs
          'krl:B20',                       // Stasiun Depok Baru
          'krl:B19',                       // Stasiun Pondok Cina
          'lrt:CB12',                      // LRT Harjamukti
          'lrt:CB11',                      // LRT Ciracas
          'lrt:BK13',                      // LRT Bekasi Barat
          'tj:B08181P',                    // Botani Square (TJ P11)
          'tj:G00612',                     // CBD Ciledug (TJ Koridor 13)
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));

    // Also look up first & last stop of TY-K1 and TY-K3 dynamically from route_stops to stay resilient
    const tyRes = await pool.query(`
      SELECT r.code AS route_code, s.id, s.name, rs.stop_sequence
      FROM route_stops rs
      JOIN routes r ON r.id = rs.route_id
      JOIN stops s ON s.id = rs.stop_id
      WHERE r.code IN ('TY-K1', 'TY-K3') AND rs.direction_id = 0
      ORDER BY r.code, rs.stop_sequence
    `);
    const tyByRoute = new Map();
    for (const row of tyRes.rows) {
      if (!tyByRoute.has(row.route_code)) tyByRoute.set(row.route_code, []);
      tyByRoute.get(row.route_code).push(row);
    }
    const k1Stops = tyByRoute.get('TY-K1') || [];
    const k3Stops = tyByRoute.get('TY-K3') || [];
    stopIds.tyK1Start = Number(k1Stops[0]?.id);
    stopIds.tyK1End = Number(k1Stops[k1Stops.length - 1]?.id);
    stopIds.tyK3Start = Number(k3Stops[0]?.id);
    stopIds.tyK3End = Number(k3Stops[k3Stops.length - 1]?.id);
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('lists bus_bodetabek in Jabodetabek region metadata, /api/stops?mode=bus_bodetabek, and /api/meta/sources', async () => {
    const regRes = await request(app).get('/api/regions');
    expect(regRes.status).toBe(200);
    const jabo = regRes.body.regions.find((r) => r.code === 'jabodetabek');
    expect(jabo).toMatchObject({
      code: 'jabodetabek',
      active_routes_count: 51,
      active_stops_count: 864,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek'],
    });

    const stopsRes = await request(app).get('/api/stops?region=jabodetabek&mode=bus_bodetabek&limit=500');
    expect(stopsRes.status).toBe(200);
    expect(stopsRes.body.count).toBe(211);
    expect(stopsRes.body.stops.every((s) => s.mode === 'bus_bodetabek')).toBe(true);

    const metaRes = await request(app).get('/api/meta/sources');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.coverage.by_mode.bus_bodetabek).toEqual({ routes: 7, stops: 211 });
    const bodetabekSourceCodes = metaRes.body.sources
      .filter((s) => s.mode === 'bus_bodetabek')
      .map((s) => s.code)
      .sort();
    expect(bodetabekSourceCodes).toEqual([
      'bodetabek-bus-tayo',
      'bodetabek-trans-bekasi',
      'bodetabek-trans-depok',
      'bodetabek-trans-pakuan',
    ]);
  });

  it('prices each Bus Bodetabek operator separately (Bogor Rp4.000, Depok Rp0, Bekasi Rp6.000, Tangerang Rp2.000) without JakLingko', async () => {
    const cases = [
      {
        label: 'BisKita Trans Pakuan Bogor (TP-K1)',
        from: stopIds['bodetabek:tp:node:14051283379'],
        to: stopIds['bodetabek:tp:way:158840510'],
        expectedRouteCode: 'TP-K1',
        expectedFare: 4000,
      },
      {
        label: 'BisKita Trans Depok (TD-K1 Rp0 valid)',
        from: stopIds['bodetabek:td:node:7241946904'],
        to: stopIds['bodetabek:td:node:11684382598'],
        expectedRouteCode: 'TD-K1',
        expectedFare: 0,
      },
      {
        label: 'BisKita Trans Bekasi Patriot (BK-K1)',
        from: stopIds['bodetabek:bk:node:9201422134'],
        to: stopIds['bodetabek:bk:node:12646533245'],
        expectedRouteCode: 'BK-K1',
        expectedFare: 6000,
      },
      {
        label: 'Bus Tayo Tangerang (TY-K1)',
        from: stopIds.tyK1Start,
        to: stopIds.tyK1End,
        expectedRouteCode: 'TY-K1',
        expectedFare: 2000,
      },
    ];

    for (const c of cases) {
      const res = await request(app).get(
        `/api/routes/plan?from=${c.from}&to=${c.to}&modes=bus_bodetabek&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status, c.label).toBe(200);
      expect(res.body.routes.length, c.label).toBeGreaterThanOrEqual(1);

      const route = res.body.routes[0];
      const rideLegs = route.legs.filter((l) => l.type === 'ride');
      expect(rideLegs.length, c.label).toBeGreaterThanOrEqual(1);
      expect(rideLegs[0].mode, c.label).toBe('bus_bodetabek');
      expect(rideLegs[0].route_code, c.label).toBe(c.expectedRouteCode);
      expect(rideLegs[0].est_fare_idr, c.label).toBe(c.expectedFare);
      expect(route.total_est_fare_idr, c.label).toBe(c.expectedFare);
      expect(route.fare_unavailable, c.label).toBeUndefined();
      expect(route.jaklingko.applied, c.label).toBe(false);
    }
  });

  it('plans multimodal KRL Depok Baru -> BisKita Trans Depok (Rp0) -> LRT Harjamukti without JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B19']}&to=${stopIds['lrt:CB12']}&modes=krl,bus_bodetabek,lrt&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const multimodal = res.body.routes.find((r) => {
      const modes = new Set(r.legs.filter((l) => l.type === 'ride').map((l) => l.mode));
      return modes.has('krl') && modes.has('bus_bodetabek');
    });
    expect(multimodal).toBeTruthy();
    const depokLeg = multimodal.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(depokLeg.route_code).toBe('TD-K1');
    expect(depokLeg.est_fare_idr).toBe(0);
    expect(multimodal.total_est_fare_idr).toBe(3000); // KRL Pondok Cina -> Depok Baru Rp3.000 + Trans Depok Rp0
    expect(multimodal.fare_unavailable).toBeUndefined();
    expect(multimodal.jaklingko.applied).toBe(false);
  });

  it('plans multimodal Bus Tayo K3 -> TransJakarta CBD Ciledug and BisKita Bekasi -> LRT Bekasi Barat without JakLingko or free TJ transfer', async () => {
    // 1. Bus Tayo K3 (Tangcity Mall -> CBD Ciledug) + transfer to TJ CBD Ciledug
    const tayoTjRes = await request(app).get(
      `/api/routes/plan?from=${stopIds.tyK3Start}&to=${stopIds['tj:G00612']}&modes=bus_bodetabek,transjakarta&depart_at=${DAYTIME_DEPART}`
    );
    expect(tayoTjRes.status).toBe(200);
    expect(tayoTjRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const tayoRoute = tayoTjRes.body.routes[0];
    const tayoLeg = tayoRoute.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(tayoLeg).toBeTruthy();
    expect(tayoLeg.est_fare_idr).toBe(2000);
    expect(tayoRoute.jaklingko.applied).toBe(false);

    // 2. BisKita Trans Bekasi Patriot (Summarecon Bekasi -> Stasiun LRT Bekasi Barat -> LRT Bekasi Barat)
    const bekasiLrtRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bodetabek:bk:node:9201422134']}&to=${stopIds['lrt:BK13']}&modes=bus_bodetabek,lrt&depart_at=${DAYTIME_DEPART}`
    );
    expect(bekasiLrtRes.status).toBe(200);
    expect(bekasiLrtRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const bekasiRoute = bekasiLrtRes.body.routes[0];
    const bkLeg = bekasiRoute.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(bkLeg).toBeTruthy();
    expect(bkLeg.route_code).toBe('BK-K1');
    expect(bkLeg.est_fare_idr).toBe(6000);
    expect(bekasiRoute.jaklingko.applied).toBe(false);

    // 3. BisKita Trans Pakuan (Terminal Bubulak -> Halte Cidangiang -> TJ Botani Square)
    const bogorTjRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bodetabek:tp:node:14051283379']}&to=${stopIds['tj:B08181P']}&modes=bus_bodetabek,transjakarta&depart_at=${DAYTIME_DEPART}`
    );
    expect(bogorTjRes.status).toBe(200);
    expect(bogorTjRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const bogorRoute = bogorTjRes.body.routes[0];
    const tpLeg = bogorRoute.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(tpLeg).toBeTruthy();
    expect(tpLeg.route_code).toBe('TP-K1');
    expect(tpLeg.est_fare_idr).toBe(4000);
    expect(bogorRoute.jaklingko.applied).toBe(false);
  });

  it('re-running migration 019 is idempotent (no duplicate stops, routes, fares, or transfers)', async () => {
    const sql = fs.readFileSync(MIGRATION_019_PATH, 'utf8');
    const before = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM stops WHERE mode = 'bus_bodetabek') AS stops,
        (SELECT COUNT(*)::int FROM routes WHERE mode = 'bus_bodetabek') AS routes,
        (SELECT COUNT(*)::int FROM fares WHERE mode = 'bus_bodetabek') AS fares,
        (SELECT COUNT(*)::int FROM data_sources WHERE mode = 'bus_bodetabek') AS sources
    `);

    await pool.query(sql);

    const after = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM stops WHERE mode = 'bus_bodetabek') AS stops,
        (SELECT COUNT(*)::int FROM routes WHERE mode = 'bus_bodetabek') AS routes,
        (SELECT COUNT(*)::int FROM fares WHERE mode = 'bus_bodetabek') AS fares,
        (SELECT COUNT(*)::int FROM data_sources WHERE mode = 'bus_bodetabek') AS sources
    `);

    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0]).toEqual({
      stops: 211,
      routes: 7,
      fares: 4,
      sources: 4,
    });
  });
});
