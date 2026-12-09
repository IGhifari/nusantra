import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

const TEST_DB_URL = process.env.DATABASE_URL_TEST;
const describeDb = TEST_DB_URL ? describe : describe.skip;
const DAYTIME_DEPART = '09:00';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_024_PATH = path.resolve(
  __dirname,
  '../../../db/migrations/024_add_whoosh_and_feeder.sql'
);

describeDb('Kereta Cepat Whoosh (WH) & KA Feeder Whoosh (WF) DB integration tests', () => {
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
          // Whoosh (WH)
          'jkt:whoosh:WH01', // Halim
          'jkt:whoosh:WH02', // Karawang
          'bdg:whoosh:WH03', // Padalarang
          'bdg:whoosh:WH04', // Tegalluar Summarecon
          // KA Feeder Whoosh (WF)
          'bdg:whoosh:WF01', // Padalarang
          'bdg:whoosh:WF02', // Cimahi
          'bdg:whoosh:WF03', // Bandung
          // Jabodetabek & Bandung Raya hubs
          'krl:B09', // Manggarai
          'lrt:BK09', // LRT Halim
          'bdg:ka:PDL', // Padalarang (Bandung Raya)
          'bdg:ka:CMI', // Cimahi (Bandung Raya)
          'bdg:ka:BD', // Bandung (Bandung Raya)
          // DIY-Solo unconnected control
          'diy:krl:YK',
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('plans Whoosh (WH) across all station pairs with dynamic estimated fares and KCIC warnings', async () => {
    for (const [label, fromExt, toExt, expectedFare, minRide] of [
      ['Halim -> Karawang', 'jkt:whoosh:WH01', 'jkt:whoosh:WH02', 125000, 14],
      ['Halim -> Padalarang', 'jkt:whoosh:WH01', 'bdg:whoosh:WH03', 250000, 30],
      ['Halim -> Tegalluar', 'jkt:whoosh:WH01', 'bdg:whoosh:WH04', 250000, 45],
      ['Karawang -> Padalarang', 'jkt:whoosh:WH02', 'bdg:whoosh:WH03', 175000, 16],
      ['Padalarang -> Tegalluar', 'bdg:whoosh:WH03', 'bdg:whoosh:WH04', 75000, 14],
    ]) {
      const res = await request(app).get(
        `/api/routes/plan?from=${stopIds[fromExt]}&to=${stopIds[toExt]}&modes=whoosh&depart_at=${DAYTIME_DEPART}`
      );
      expect(res.status, label).toBe(200);
      expect(res.body.routes.length, label).toBeGreaterThanOrEqual(1);

      const best = res.body.routes[0];
      const rideLegs = best.legs.filter((l) => l.type === 'ride');
      expect(rideLegs, label).toHaveLength(1);
      expect(rideLegs[0].mode, label).toBe('whoosh');
      expect(rideLegs[0].route_code, label).toBe('WH');
      expect(rideLegs[0].est_fare_idr, label).toBe(expectedFare);
      expect(rideLegs[0].est_ride_minutes, label).toBeGreaterThanOrEqual(minRide);
      expect(best.total_est_fare_idr, label).toBe(expectedFare);
      expect(best.fare_estimated, label).toBe(true);
      expect(best.jaklingko.applied, label).toBe(false);
      expect(best.warnings.some((w) => /ticket\.kcic\.co\.id/i.test(w)), label).toBe(true);
      expect(best.warnings.some((w) => /30 mnt/i.test(w)), label).toBe(true);
    }
  });

  it('compares Manggarai -> Bandung realistically: sort=fastest uses LRT + Whoosh + KA Feeder, sort=cheapest uses KRL + Walahar + CG + Bandung Raya', async () => {
    const fastestRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['bdg:ka:BD']}&sort=fastest&depart_at=${DAYTIME_DEPART}`
    );
    expect(fastestRes.status).toBe(200);
    expect(fastestRes.body.routes.length).toBeGreaterThanOrEqual(1);

    const fastest = fastestRes.body.routes[0];
    const fastRides = fastest.legs.filter((l) => l.type === 'ride');
    const lrtLeg = fastRides.find((l) => l.mode === 'lrt');
    const whLeg = fastRides.find((l) => l.mode === 'whoosh' && l.route_code === 'WH');
    const wfLeg = fastRides.find((l) => l.mode === 'whoosh' && l.route_code === 'WF');

    expect(lrtLeg).toBeTruthy();
    expect(whLeg).toBeTruthy();
    expect(wfLeg).toBeTruthy();
    expect(whLeg.est_fare_idr).toBe(250000);
    expect(wfLeg.est_fare_idr).toBe(0);
    expect(fastest.fare_estimated).toBe(true);
    expect(fastest.jaklingko.applied).toBe(false);
    expect(fastest.warnings.some((w) => /ticket\.kcic\.co\.id/i.test(w))).toBe(true);

    // Reverse direction Bandung -> Manggarai (sort=fastest) also uses WF -> WH -> LRT
    const revFastRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['krl:B09']}&sort=fastest&depart_at=${DAYTIME_DEPART}`
    );
    expect(revFastRes.status).toBe(200);
    const revFastRides = revFastRes.body.routes[0].legs.filter((l) => l.type === 'ride');
    expect(revFastRides.some((l) => l.mode === 'whoosh' && l.route_code === 'WF')).toBe(true);
    expect(revFastRides.some((l) => l.mode === 'whoosh' && l.route_code === 'WH')).toBe(true);

    // sort=cheapest chooses conventional rail corridor (KRL + LW + CG + B/MJT K2) without Whoosh or WF
    const cheapestRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['krl:B09']}&to=${stopIds['bdg:ka:BD']}&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(cheapestRes.status).toBe(200);
    expect(cheapestRes.body.routes.length).toBeGreaterThanOrEqual(1);

    const cheapest = cheapestRes.body.routes[0];
    const cheapRides = cheapest.legs.filter((l) => l.type === 'ride');
    expect(cheapRides.some((l) => l.mode === 'whoosh')).toBe(false);
    expect(cheapRides.some((l) => l.route_code === 'LW')).toBe(true);
    expect(cheapRides.some((l) => l.route_code === 'CG')).toBe(true);
    expect(cheapRides.some((l) => l.route_code === 'B' || l.route_code === 'K2')).toBe(true);
    expect(cheapest.jaklingko.applied).toBe(false);

    // Meaningful tradeoff: fastest is much quicker, cheapest is much cheaper
    expect(fastest.total_est_minutes).toBeLessThan(cheapest.total_est_minutes / 2);
    expect(cheapest.total_est_fare_idr).toBeLessThan(fastest.total_est_fare_idr / 5);
  });

  it('forbids KA Feeder Whoosh (WF) Rp0 on local Bandung Raya trips without Whoosh (Padalarang -> Bandung & Cimahi -> Bandung)', async () => {
    for (const [label, fromExt, toExt] of [
      ['Padalarang -> Bandung', 'bdg:ka:PDL', 'bdg:ka:BD'],
      ['Bandung -> Padalarang', 'bdg:ka:BD', 'bdg:ka:PDL'],
      ['Cimahi -> Bandung', 'bdg:ka:CMI', 'bdg:ka:BD'],
    ]) {
      // 1. All modes (fastest & cheapest): must NEVER hijack onto WF Rp0
      for (const sort of ['fastest', 'cheapest']) {
        const res = await request(app).get(
          `/api/routes/plan?from=${stopIds[fromExt]}&to=${stopIds[toExt]}&sort=${sort}&depart_at=${DAYTIME_DEPART}`
        );
        expect(res.status, `${label} (${sort})`).toBe(200);
        expect(res.body.routes.length, `${label} (${sort})`).toBeGreaterThanOrEqual(1);

        const best = res.body.routes[0];
        const rideLegs = best.legs.filter((l) => l.type === 'ride');
        expect(rideLegs.some((l) => l.route_code === 'WF'), `${label} (${sort})`).toBe(false);
        if (sort === 'cheapest') {
          expect(best.total_est_fare_idr, `${label} (${sort})`).toBeGreaterThanOrEqual(4900);
        }
        if (sort === 'fastest') {
          expect(rideLegs[0].mode, `${label} (${sort})`).toBe('ka_lokal');
          if (rideLegs.every((leg) => leg.route_code === 'B')) {
            expect(best.total_est_fare_idr, `${label} (${sort})`).toBe(5000);
          } else {
            expect(best.fare_estimated, `${label} (${sort})`).toBe(true);
            expect(best.fare_unavailable, `${label} (${sort})`).toBe(true);
          }
        }
      }

      // 2. Rail-only with Whoosh explicitly allowed (modes=ka_lokal,whoosh&sort=cheapest):
      //    must STILL pick Commuter Line Bandung Raya (B, Rp5.000), NEVER WF Rp0
      const railRes = await request(app).get(
        `/api/routes/plan?from=${stopIds[fromExt]}&to=${stopIds[toExt]}&modes=ka_lokal,whoosh&sort=cheapest&depart_at=${DAYTIME_DEPART}`
      );
      expect(railRes.status, `${label} rail+whoosh`).toBe(200);
      const railBest = railRes.body.routes[0];
      const railRides = railBest.legs.filter((l) => l.type === 'ride');
      expect(railRides.some((l) => l.route_code === 'WF'), `${label} rail+whoosh`).toBe(false);
      expect(railRides[0].route_code, `${label} rail+whoosh`).toBe('B');
      expect(railBest.total_est_fare_idr, `${label} rail+whoosh`).toBe(5000);
    }
  });

  it('enforces no fake walk transfers (>450m) for Karawang/Tegalluar, connects Whoosh -> diy_solo via Java spine, and keeps migration 024 idempotent', async () => {
    // WH02 Karawang (11.1km) & WH04 Tegalluar (1.66km) must have 0 walking transfers
    const fakeTransfers = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM transfers t
       JOIN stops s1 ON s1.id = t.from_stop_id
       JOIN stops s2 ON s2.id = t.to_stop_id
       WHERE s1.external_id IN ('jkt:whoosh:WH02', 'bdg:whoosh:WH04')
          OR s2.external_id IN ('jkt:whoosh:WH02', 'bdg:whoosh:WH04')`
    );
    expect(fakeTransfers.rows[0].cnt).toBe(0);

    // Connected Java spine: Whoosh Halim -> Yogyakarta now succeeds (Whoosh -> Bandung -> KA Lodaya)
    const connected = await request(app).get(
      `/api/routes/plan?from=${stopIds['jkt:whoosh:WH01']}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(connected.status).toBe(200);
    expect(connected.body.routes.length).toBeGreaterThanOrEqual(1);

    const queryCounts = () =>
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM stops WHERE mode = 'whoosh' AND is_active = TRUE) AS stops,
          (SELECT COUNT(*)::int FROM routes WHERE mode = 'whoosh' AND is_active = TRUE) AS routes,
          (SELECT COUNT(*)::int FROM fares WHERE mode = 'whoosh' AND is_active = TRUE) AS fares,
          (SELECT COUNT(*)::int FROM data_sources WHERE mode = 'whoosh') AS sources
      `);

    const before = await queryCounts();
    await pool.query(fs.readFileSync(MIGRATION_024_PATH, 'utf8'));
    const after = await queryCounts();

    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0]).toEqual({ stops: 7, routes: 3, fares: 3, sources: 2 });
  });
});
