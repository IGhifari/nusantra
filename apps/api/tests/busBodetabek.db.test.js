import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const describeDb = TEST_DB_URL ? describe : describe.skip;
// Explicit 2026 ISO timestamp keeps historical Rp0 Depok promo assertions deterministic past 2027-01-01.
const DAYTIME_DEPART = encodeURIComponent('2026-12-16T09:00:00+07:00');
const DAYTIME_DEPART_2027 = encodeURIComponent('2027-01-01T09:00:00+07:00');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_019_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/019_add_bus_bodetabek.sql'
);
const MIGRATION_026_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/026_add_wb1_and_mjt_feeders.sql'
);

describeDb('Bus Bodetabek (Jabodetabek mode bus_bodetabek) DB integration tests', () => {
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
          // BisKita Trans Depok (K1)
          'bodetabek:td:node:7241946904',  // Terminal Depok Baru
          'bodetabek:td:node:11684382598', // Stasiun LRT Harjamukti 1
          // BisKita Trans Bekasi Patriot (K1)
          'bodetabek:bk:node:9201422134',  // Summarecon Bekasi
          'bodetabek:bk:node:12646523970', // Stasiun LRT Bekasi Barat
          'bodetabek:bk:node:12646533245', // Pasar Alam Vida
          // Trans Beken Bekasi (TB-K1)
          'bodetabek:tb:way:1218797417',   // Terminal Induk Kota Bekasi
          'bodetabek:tb:node:3469731328',  // Stasiun Bekasi (Trans Beken)
          'bodetabek:tb:node:12594368782', // Stasiun LRT Jatimulya (Trans Beken)
          'bodetabek:tb:way:518507175',    // Pasar Modern Harapan Indah
          // BisKita Trans Wibawa Mukti Kab. Bekasi (WB-K1)
          'bodetabek:wb:node:12594368782', // Stasiun LRT Jatimulya (Trans Wibawa Mukti)
          'bodetabek:wb:node:12644146559', // Hitachi 2 (eksklusif WB-K1)
          'bodetabek:wb:node:12644146570', // Stasiun Cikarang 2 (Trans Wibawa Mukti)
          // BisKita Trans Pakuan Bogor (K1, K2, K5, K6)
          'bodetabek:tp:node:14051283379', // Terminal Bubulak (K1/K2)
          'bodetabek:tp:node:14051283390', // Transmart (eksklusif K1)
          'bodetabek:tp:way:158840510',    // Halte Cidangiang (K1/K2)
          'bodetabek:tp:way:164437917',    // Pasar Ciawi (K2)
          'bodetabek:tp:way:1120108797',   // Terminal Ciparigi (K5)
          'bodetabek:tp:way:91020225',     // Parung Banteng (K6)
          'bodetabek:tp:node:3887172572',  // Halte Taman Topi (Stasiun Bogor) (K2/K5/K6)
          // Existing Jabodetabek hubs
          'krl:B19',                       // Stasiun Pondok Cina
          'krl:B20',                       // Stasiun Depok Baru
          'krl:B24',                       // Stasiun Bojong Gede
          'krl:B26',                       // Stasiun Bogor
          'krl:C19',                       // Stasiun Cakung
          'krl:C21',                       // Stasiun Bekasi
          'krl:C25',                       // Stasiun Metland Telaga Murni
          'krl:C26',                       // Stasiun Cikarang
          'lrt:CB12',                      // LRT Harjamukti
          'lrt:BK13',                      // LRT Bekasi Barat
          'lrt:BK14',                      // LRT Jatimulya
          'tj:B08181P',                    // Botani Square (TJ P11)
          'tj:G00612',                     // CBD Ciledug (TJ Koridor 13)
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));

    // Resolve first & last stop of TY-K1 and TY-K3 dynamically from route_stops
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
      active_routes_count: 70,
      active_stops_count: 1014,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal', 'whoosh', 'kapal_feri'],
    });

    const stopsRes = await request(app).get('/api/stops?region=jabodetabek&mode=bus_bodetabek&limit=500');
    expect(stopsRes.status).toBe(200);
    expect(stopsRes.body.count).toBe(317);
    expect(stopsRes.body.stops.every((s) => s.mode === 'bus_bodetabek')).toBe(true);

    const metaRes = await request(app).get('/api/meta/sources');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.coverage.by_mode.bus_bodetabek).toEqual({ routes: 12, stops: 317 });
    const bodetabekSourceCodes = metaRes.body.sources
      .filter((s) => s.mode === 'bus_bodetabek')
      .map((s) => s.code)
      .sort();
    expect(bodetabekSourceCodes).toEqual([
      'bodetabek-bekasi-wb',
      'bodetabek-bus-tayo',
      'bodetabek-trans-bekasi',
      'bodetabek-trans-beken',
      'bodetabek-trans-depok',
      'bodetabek-trans-pakuan',
    ]);
  });

  it('prices each Bus Bodetabek operator separately (Bogor Rp4.000, Depok Rp0, Bekasi Patriot Rp6.000, Trans Beken Rp4.500, Tangerang Rp2.000) without JakLingko', async () => {
    const cases = [
      {
        label: 'BisKita Trans Pakuan Bogor (TP-K1)',
        from: stopIds['bodetabek:tp:node:14051283390'],
        to: stopIds['bodetabek:tp:way:158840510'],
        expectedRouteCode: 'TP-K1',
        expectedFare: 4000,
      },
      {
        label: 'BisKita Trans Pakuan Bogor (TP-K2)',
        from: stopIds['bodetabek:tp:node:14051283379'],
        to: stopIds['bodetabek:tp:way:164437917'],
        expectedRouteCode: 'TP-K2',
        expectedFare: 4000,
      },
      {
        label: 'BisKita Trans Pakuan Bogor (TP-K5)',
        from: stopIds['bodetabek:tp:way:1120108797'],
        to: stopIds['bodetabek:tp:node:3887172572'],
        expectedRouteCode: 'TP-K5',
        expectedFare: 4000,
      },
      {
        label: 'BisKita Trans Pakuan Bogor (TP-K6)',
        from: stopIds['bodetabek:tp:way:91020225'],
        to: stopIds['bodetabek:tp:node:3887172572'],
        expectedRouteCode: 'TP-K6',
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
        label: 'Trans Beken Bekasi (TB-K1 Rp4.500)',
        from: stopIds['bodetabek:tb:way:1218797417'],
        to: stopIds['bodetabek:tb:way:518507175'],
        expectedRouteCode: 'TB-K1',
        expectedFare: 4500,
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

  it('plans multimodal KRL Stasiun Bogor + BisKita Trans Pakuan (TP-K5/TP-K6/TP-K2) with KRL + Rp4.000 and no JakLingko', async () => {
    // 1. KRL Bojong Gede -> Stasiun Bogor -> BisKita TP-K5 Terminal Ciparigi (KRL Rp3.000 + BisKita Rp4.000 = Rp7.000)
    const k5Res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B24']}&to=${stopIds['bodetabek:tp:way:1120108797']}&modes=krl,bus_bodetabek&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(k5Res.status).toBe(200);
    expect(k5Res.body.routes.length).toBeGreaterThanOrEqual(1);
    const k5Route = k5Res.body.routes[0];
    const k5BusLeg = k5Route.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    const k5KrlLeg = k5Route.legs.find((l) => l.type === 'ride' && l.mode === 'krl');
    expect(k5KrlLeg).toBeTruthy();
    expect(k5BusLeg).toBeTruthy();
    expect(k5BusLeg.route_code).toBe('TP-K5');
    expect(k5BusLeg.est_fare_idr).toBe(4000);
    expect(k5Route.total_est_fare_idr).toBe(k5KrlLeg.est_fare_idr + 4000);
    expect(k5Route.jaklingko.applied).toBe(false);

    // 2. Stasiun Bogor (KRL) -> BisKita TP-K6 Parung Banteng (Rp4.000) & TP-K2 Pasar Ciawi (Rp4.000)
    const k6Res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B26']}&to=${stopIds['bodetabek:tp:way:91020225']}&modes=krl,bus_bodetabek&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(k6Res.status).toBe(200);
    const k6Leg = k6Res.body.routes[0].legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(k6Leg.route_code).toBe('TP-K6');
    expect(k6Leg.est_fare_idr).toBe(4000);
    expect(k6Res.body.routes[0].jaklingko.applied).toBe(false);

    const k2Res = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B26']}&to=${stopIds['bodetabek:tp:way:164437917']}&modes=krl,bus_bodetabek&depart_at=${DAYTIME_DEPART}`
    );
    expect(k2Res.status).toBe(200);
    const k2Leg = k2Res.body.routes[0].legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(k2Leg.route_code).toBe('TP-K2');
    expect(k2Leg.est_fare_idr).toBe(4000);
    expect(k2Res.body.routes[0].jaklingko.applied).toBe(false);
  });

  it('plans multimodal Trans Beken (TB-K1 Rp4.500) with KRL Bekasi and LRT Jatimulya without JakLingko', async () => {
    // 1. KRL Cakung -> Stasiun Bekasi -> Trans Beken TB-K1 Pasar Modern Harapan Indah
    const krlTbRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:C19']}&to=${stopIds['bodetabek:tb:way:518507175']}&modes=krl,bus_bodetabek&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(krlTbRes.status).toBe(200);
    expect(krlTbRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const krlTbRoute = krlTbRes.body.routes[0];
    const tbLeg = krlTbRoute.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    const krlLeg = krlTbRoute.legs.find((l) => l.type === 'ride' && l.mode === 'krl');
    expect(krlLeg).toBeTruthy();
    expect(tbLeg).toBeTruthy();
    expect(tbLeg.route_code).toBe('TB-K1');
    expect(tbLeg.est_fare_idr).toBe(4500);
    expect(krlTbRoute.total_est_fare_idr).toBe(krlLeg.est_fare_idr + 4500);
    expect(krlTbRoute.jaklingko.applied).toBe(false);

    // 2. LRT Jatimulya -> Trans Beken TB-K1 Pasar Modern Harapan Indah (Rp4.500, no JakLingko)
    const lrtTbRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['lrt:BK14']}&to=${stopIds['bodetabek:tb:way:518507175']}&modes=lrt,bus_bodetabek&depart_at=${DAYTIME_DEPART}`
    );
    expect(lrtTbRes.status).toBe(200);
    expect(lrtTbRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const lrtTbLeg = lrtTbRes.body.routes[0].legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(lrtTbLeg).toBeTruthy();
    expect(lrtTbLeg.route_code).toBe('TB-K1');
    expect(lrtTbLeg.est_fare_idr).toBe(4500);
    expect(lrtTbRes.body.routes[0].jaklingko.applied).toBe(false);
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
    expect(multimodal.total_est_fare_idr).toBe(3000);
    expect(multimodal.fare_unavailable).toBeUndefined();
    expect(multimodal.jaklingko.applied).toBe(false);

    // On 2027-01-01 (migration 089), the same multimodal itinerary prices TD-K1 at Rp6.000 (total Rp9.000).
    const res2027 = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B19']}&to=${stopIds['lrt:CB12']}&modes=krl,bus_bodetabek,lrt&sort=cheapest&depart_at=${DAYTIME_DEPART_2027}`
    );
    expect(res2027.status).toBe(200);
    const multimodal2027 = res2027.body.routes.find((r) => {
      const modes = new Set(r.legs.filter((l) => l.type === 'ride').map((l) => l.mode));
      return modes.has('krl') && modes.has('bus_bodetabek');
    });
    expect(multimodal2027).toBeTruthy();
    const depokLeg2027 = multimodal2027.legs.find((l) => l.type === 'ride' && l.mode === 'bus_bodetabek');
    expect(depokLeg2027.route_code).toBe('TD-K1');
    expect(depokLeg2027.est_fare_idr).toBe(6000);
    expect(multimodal2027.total_est_fare_idr).toBe(9000);
    expect(multimodal2027.fare_unavailable).toBeUndefined();
    expect(multimodal2027.jaklingko.applied).toBe(false);
  });

  it('plans multimodal Bus Tayo K3 -> TransJakarta CBD Ciledug and BisKita Bekasi -> LRT Bekasi Barat without JakLingko or free TJ transfer', async () => {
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

    const bogorTjRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bodetabek:tp:node:14051283390']}&to=${stopIds['tj:B08181P']}&modes=bus_bodetabek,transjakarta&depart_at=${DAYTIME_DEPART}`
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

  it('plans BisKita Trans Wibawa Mukti (WB-K1) at flat Rp4.300 and multimodal KRL + WB-K1 + LRT without JakLingko', async () => {
    // 1. Direct WB-K1: Stasiun Cikarang -> LRT Jatimulya (Rp4.300 flat, non-JakLingko)
    const wbRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bodetabek:wb:node:12644146570']}&to=${stopIds['bodetabek:wb:node:12594368782']}&modes=bus_bodetabek&depart_at=${DAYTIME_DEPART}`
    );
    expect(wbRes.status).toBe(200);
    expect(wbRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const wbBest = wbRes.body.routes[0];
    const wbRides = wbBest.legs.filter((l) => l.type === 'ride');
    expect(wbRides).toHaveLength(1);
    expect(wbRides[0].route_code).toBe('WB-K1');
    expect(wbRides[0].est_fare_idr).toBe(4300);
    expect(wbBest.total_est_fare_idr).toBe(4300);
    expect(wbBest.jaklingko.applied).toBe(false);

    // 2. Multimodal KRL + WB-K1: Metland Telaga Murni (KRL C25) -> Hitachi 2 (WB-K1)
    const krlWbRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:C25']}&to=${stopIds['bodetabek:wb:node:12644146559']}&modes=krl,bus_bodetabek&depart_at=${DAYTIME_DEPART}`
    );
    expect(krlWbRes.status).toBe(200);
    const krlWbRides = krlWbRes.body.routes[0].legs.filter((l) => l.type === 'ride');
    expect(krlWbRides.some((l) => l.mode === 'krl')).toBe(true);
    const wbLeg1 = krlWbRides.find((l) => l.route_code === 'WB-K1');
    expect(wbLeg1).toBeTruthy();
    expect(wbLeg1.est_fare_idr).toBe(4300);
    expect(krlWbRes.body.routes[0].jaklingko.applied).toBe(false);

    // 3. Multimodal WB-K1 + LRT: Hitachi 2 (WB-K1) -> LRT Bekasi Barat (BK13)
    const wbLrtRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bodetabek:wb:node:12644146559']}&to=${stopIds['lrt:BK13']}&modes=bus_bodetabek,lrt&depart_at=${DAYTIME_DEPART}`
    );
    expect(wbLrtRes.status).toBe(200);
    const wbLrtRides = wbLrtRes.body.routes[0].legs.filter((l) => l.type === 'ride');
    const wbLeg2 = wbLrtRides.find((l) => l.route_code === 'WB-K1');
    const lrtLeg = wbLrtRides.find((l) => l.mode === 'lrt');
    expect(wbLeg2).toBeTruthy();
    expect(lrtLeg).toBeTruthy();
    expect(wbLeg2.est_fare_idr).toBe(4300);
    expect(lrtLeg.est_fare_idr).toBeGreaterThanOrEqual(5000);
    expect(wbLrtRes.body.routes[0].jaklingko.applied).toBe(false);
  });

  it('re-running migrations 019 & 026 is idempotent (no duplicate stops, routes, fares, or transfers)', async () => {
    const sql019 = fs.readFileSync(MIGRATION_019_PATH, 'utf8');
    const sql026 = fs.readFileSync(MIGRATION_026_PATH, 'utf8');
    const snapshotSql = `SELECT ${[
      'stops', 'routes', 'route_stops', 'fares', 'data_sources',
      'transfers', 'route_service_windows',
    ].map((table) => `(SELECT md5(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY id)::text, '[]')) FROM ${table} t) AS ${table}`).join(', ')}`;
    const original = await pool.query(snapshotSql);
    const before = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM stops WHERE mode = 'bus_bodetabek') AS stops,
        (SELECT COUNT(*)::int FROM routes WHERE mode = 'bus_bodetabek') AS routes,
        (SELECT COUNT(*)::int FROM fares WHERE mode = 'bus_bodetabek') AS fares,
        (SELECT COUNT(*)::int FROM data_sources WHERE mode = 'bus_bodetabek') AS sources
    `);

    // Historical migrations contain their own transaction wrappers. Keep their
    // replay on one client and roll it back so later migration corrections survive.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const sql of [sql019, sql026]) {
        await client.query(sql.replace(/^(?:BEGIN|COMMIT);\r?$/gm, ''));
      }
      const firstTransfers = await client.query('SELECT COUNT(*)::int AS count FROM transfers');
      for (const sql of [sql019, sql026]) {
        await client.query(sql.replace(/^(?:BEGIN|COMMIT);\r?$/gm, ''));
      }
      expect((await client.query('SELECT COUNT(*)::int AS count FROM transfers')).rows)
        .toEqual(firstTransfers.rows);

      const after = await client.query(`
        SELECT
          (SELECT COUNT(*)::int FROM stops WHERE mode = 'bus_bodetabek') AS stops,
          (SELECT COUNT(*)::int FROM routes WHERE mode = 'bus_bodetabek') AS routes,
          (SELECT COUNT(*)::int FROM fares WHERE mode = 'bus_bodetabek') AS fares,
          (SELECT COUNT(*)::int FROM data_sources WHERE mode = 'bus_bodetabek') AS sources
      `);

      expect(after.rows[0]).toEqual(before.rows[0]);
      expect(after.rows[0]).toEqual({
        stops: 317,
        routes: 12,
        fares: 7,
        sources: 6,
      });
    } finally {
      try {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    }

    const removedTransfer = await pool.query(`
      SELECT t.id FROM transfers t
      JOIN stops a ON a.id = t.from_stop_id
      JOIN stops b ON b.id = t.to_stop_id
      WHERE (a.external_id = 'bodetabek:td:node:11684382598' AND b.external_id = 'tj:B00226P')
         OR (b.external_id = 'bodetabek:td:node:11684382598' AND a.external_id = 'tj:B00226P')
    `);
    expect(removedTransfer.rows).toHaveLength(0);
    expect((await pool.query(snapshotSql)).rows).toEqual(original.rows);
  });
});
