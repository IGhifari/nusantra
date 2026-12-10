import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const DAYTIME_DEPART = '2026-12-07T09:00:00%2B07:00';

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;

describeWithDb('Bandung Raya region data & routing (real PostgreSQL + PostGIS)', () => {
  let pool;
  let app;
  let stopIds = {};

  beforeAll(async () => {
    assertTestDatabaseUrl(rawTestDbUrl);
    process.env.DATABASE_URL = rawTestDbUrl;
    process.env.ADMIN_KEY = 'integration-test-admin-key-at-least-24-chars';

    vi.resetModules();

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const appMod = await import('../src/app.js');
    const routingMod = await import('../src/services/routing.js');
    routingMod.invalidateNetworkCache();

    app = appMod.createApp({
      rateLimiters: {
        globalLimiter: (_req, _res, next) => next(),
        routePlanLimiter: (_req, _res, next) => next(),
        reportSubmitLimiter: (_req, _res, next) => next(),
        voteLimiter: (_req, _res, next) => next(),
        resolveLimiter: (_req, _res, next) => next(),
        adminFailedLimiter: (_req, _res, next) => next(),
      },
    });

    const lookupRes = await pool.query(
      `
      SELECT external_id, id
      FROM stops
      WHERE external_id = ANY($1::text[])
    `,
      [
        [
          'krl:B09',                 // Manggarai (Jabodetabek)
          'bdg:ka:PDL',              // Stasiun Padalarang
          'bdg:ka:BD',               // Stasiun Bandung
          'bdg:ka:CCL',              // Stasiun Cicalengka
          'bdg:mjt:node:11953687683', // Terminal Leuwipanjang (K1/K4/K6)
          'bdg:mjt:node:13623613977', // Pasar Ikan Modern Soreang (K1)
          'bdg:mjt:node:3797907525',  // Dipatiukur (K4)
          'bdg:mjt:node:3272242234',  // Simpang Soetta Kiaracondong (FD1)
          'bdg:mjt:node:13178943078', // Pasar Baru ABC (FD1)
          'bdg:mjt:node:12809462427', // Dinas Perhubungan Provinsi Jawa Barat / Cicadas (FD2)
          'bdg:mjt:node:10680256987', // Plaza Telkom Rajawali (FD2 / K2)
          'diy:krl:YK',               // Stasiun Yogyakarta (DIY-Solo)
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('GET /api/regions returns active jabodetabek and bandung_raya with actual route/stop counts and modes', async () => {
    const res = await request(app).get('/api/regions');
    expect(res.status).toBe(200);

    const byCode = new Map(res.body.regions.map((r) => [r.code, r]));
    expect(byCode.get('jabodetabek')).toMatchObject({
      code: 'jabodetabek',
      status: 'active',
      active_routes_count: 70,
      active_stops_count: 1014,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal', 'whoosh', 'kapal_feri'],
    });

    expect(byCode.get('bandung_raya')).toMatchObject({
      code: 'bandung_raya',
      name: 'Bandung Raya',
      island: 'Jawa',
      timezone: 'Asia/Jakarta',
      center: { lat: -6.9175, lng: 107.6191 },
      default_zoom: 12,
      status: 'active',
      active_routes_count: 36,
      active_stops_count: 758,
      available_modes: ['ka_lokal', 'mjt', 'tmb', 'whoosh', 'trans_cirebon', 'damri'],
    });
  });

  it('GET /api/stops?region=bandung_raya returns only active Bandung Raya stops (excluding Andir pass-through and Jabodetabek)', async () => {
    const bdgRes = await request(app).get('/api/stops?region=bandung_raya&limit=1000');
    expect(bdgRes.status).toBe(200);
    expect(bdgRes.body.count).toBe(758);

    const modes = new Set(bdgRes.body.stops.map((s) => s.mode));
    expect([...modes].sort()).toEqual(['damri', 'ka_lokal', 'mjt', 'tmb', 'trans_cirebon', 'whoosh']);

    const names = bdgRes.body.stops.map((s) => s.name);
    expect(names).toContain('Padalarang');
    expect(names).toContain('Bandung');
    expect(names).toContain('Terminal Leuwipanjang');
    expect(names).not.toContain('Andir');
    expect(names).not.toContain('Manggarai');

    const jaboRes = await request(app).get('/api/stops?limit=1500');
    expect(jaboRes.status).toBe(200);
    expect(jaboRes.body.count).toBe(1014);
    expect(jaboRes.body.stops.some((s) => s.name === 'Padalarang')).toBe(false);
  });

  it('plans a single-mode ka_lokal trip (Padalarang -> Bandung) with flat fare Rp5.000 and no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:PDL']}&to=${stopIds['bdg:ka:BD']}&modes=ka_lokal&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('ka_lokal');
    expect(rideLegs[0].est_fare_idr).toBe(5000);
    expect(route.total_est_fare_idr).toBe(5000);
    expect(route.normal_est_fare_idr).toBe(5000);
    expect(route.jaklingko.applied).toBe(false);

    // Andir is pass-through (is_active=FALSE) so it must not appear as a passenger stop
    const legStopNames = rideLegs[0].stops.map((s) => s.name);
    expect(legStopNames).toContain('Cimahi');
    expect(legStopNames).toContain('Ciroyom');
    expect(legStopNames).not.toContain('Andir');
  });

  it('plans a single-mode mjt trip (Terminal Leuwipanjang -> Pasar Ikan Modern Soreang) with flat fare Rp4.900', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:mjt:node:11953687683']}&to=${stopIds['bdg:mjt:node:13623613977']}&modes=mjt&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('mjt');
    expect(rideLegs[0].route_code).toBe('K1');
    expect(rideLegs[0].est_fare_idr).toBe(4900);
    expect(route.total_est_fare_idr).toBe(4900);
    expect(route.normal_est_fare_idr).toBe(4900);
    expect(route.jaklingko.applied).toBe(false);
  });

  it('plans a multimodal ka_lokal + mjt trip (Padalarang -> Dipatiukur) with total fare Rp9.900 and jaklingko.applied === false', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:PDL']}&to=${stopIds['bdg:mjt:node:3797907525']}&modes=ka_lokal,mjt&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const multimodal = res.body.routes.find((r) => {
      const modes = r.legs.filter((l) => l.type === 'ride').map((l) => l.mode);
      return modes.includes('ka_lokal') && modes.includes('mjt');
    });
    expect(multimodal).toBeDefined();

    const rideLegs = multimodal.legs.filter((l) => l.type === 'ride');
    expect(rideLegs.map((l) => l.mode)).toEqual(['ka_lokal', 'mjt']);
    expect(rideLegs[0].est_fare_idr).toBe(5000);
    expect(rideLegs[1].est_fare_idr).toBe(4900);
    expect(multimodal.total_est_fare_idr).toBe(9900);
    expect(multimodal.normal_est_fare_idr).toBe(9900);
    expect(multimodal.jaklingko.applied).toBe(false);
  });

  it('supports cross-region routing between Bandung Raya and connected Yogyakarta–Solo via KA Lodaya', async () => {
    const bdgToDiy = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(bdgToDiy.status).toBe(200);
    expect(bdgToDiy.body.routes.length).toBeGreaterThanOrEqual(1);

    const diyToBdg = await request(app).get(
      `/api/routes/plan?from=${stopIds['diy:krl:YK']}&to=${stopIds['bdg:ka:BD']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(diyToBdg.status).toBe(200);
    expect(diyToBdg.body.routes.length).toBeGreaterThanOrEqual(1);
  });

  it('plans Feeder MJT FD1/FD2 single rides at Rp4.900 and applies 120-min Rp0 integration across MJT K1-K6 <-> FD1/FD2', async () => {
    // 1. Direct FD1: Simpang Soetta Kiaracondong -> Pasar Baru ABC (Rp4.900)
    const fd1Res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:mjt:node:3272242234']}&to=${stopIds['bdg:mjt:node:13178943078']}&modes=mjt&depart_at=${DAYTIME_DEPART}`
    );
    expect(fd1Res.status).toBe(200);
    const fd1Best = fd1Res.body.routes[0];
    expect(fd1Best.legs.some((l) => l.type === 'ride' && l.route_code === 'FD1')).toBe(true);
    expect(fd1Best.total_est_fare_idr).toBe(4900);
    expect(fd1Best.jaklingko.applied).toBe(false);

    // 2. Direct FD2: Cicadas (Dishub Jabar) -> Plaza Telkom Rajawali (Rp4.900)
    const fd2Res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:mjt:node:12809462427']}&to=${stopIds['bdg:mjt:node:10680256987']}&modes=mjt&depart_at=${DAYTIME_DEPART}`
    );
    expect(fd2Res.status).toBe(200);
    const fd2Best = fd2Res.body.routes[0];
    expect(fd2Best.legs.some((l) => l.type === 'ride' && l.route_code === 'FD2')).toBe(true);
    expect(fd2Best.total_est_fare_idr).toBe(4900);
    expect(fd2Best.jaklingko.applied).toBe(false);

    // 3. MJT 120-min free transfer integration: FD1 (Simpang Soetta Kiaracondong) -> K4 (Dipatiukur)
    const transitRes = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:mjt:node:3272242234']}&to=${stopIds['bdg:mjt:node:3797907525']}&modes=mjt&depart_at=${DAYTIME_DEPART}`
    );
    expect(transitRes.status).toBe(200);
    const transitBest = transitRes.body.routes[0];
    const transitRides = transitBest.legs.filter((l) => l.type === 'ride');
    expect(transitRides.length).toBeGreaterThanOrEqual(2);
    expect(transitRides[0].mode).toBe('mjt');
    expect(transitRides[0].est_fare_idr).toBe(4900);
    expect(transitRides[1].mode).toBe('mjt');
    expect(transitRides[1].est_fare_idr).toBe(0);
    expect(transitBest.total_est_fare_idr).toBe(4900);
    expect(transitBest.jaklingko.applied).toBe(false);
  });

  it('GET /api/meta/sources?region=bandung_raya returns Bandung Raya data sources and migrations 017 & 026 are idempotent', async () => {
    const metaRes = await request(app).get('/api/meta/sources?region=bandung_raya');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.sources.map((s) => s.code).sort()).toEqual([
      'bdg-ka-garut',
      'bdg-ka-lokal',
      'bdg-ka-purwakarta',
      'bdg-mjt',
      'bdg-mjt-feeder',
      'bdg-tmb',
      'bdg-whoosh',
      'gapeka-2026-executive-argo-wilis',
      'gapeka-2026-executive-harina',
      'gapeka-2026-executive-malabar',
      'gapeka-2026-executive-parahyangan',
      'gapeka-2026-pso-kahuripan',
      'gapeka-2026-pso-kutojaya-selatan',
      'gapeka-2026-pso-serayu',
      'java-ka-fajar-utama',
      'java-ka-lodaya',
      'jbr-damri-jabar',
      'jbr-damri-kertajati',
      'jbr-ka-pangandaran',
      'jbr-ka-pantura',
      'jbr-trans-cirebon',
    ]);
    expect(metaRes.body.coverage).toMatchObject({
      total_routes: 36,
      total_stops: 758,
      total_transfers: 345,
      by_mode: {
        ka_lokal: { routes: 14, stops: 82 },
        mjt: { routes: 8, stops: 396 },
        tmb: { routes: 5, stops: 223 },
        whoosh: { routes: 2, stops: 5 },
        trans_cirebon: { routes: 1, stops: 44 },
        damri: { routes: 6, stops: 8 },
      },
    });

    const migrationSql = fs.readFileSync(
      path.join(REPO_ROOT, 'db', 'migrations', '017_add_bandung_raya.sql'),
      'utf-8'
    );
    const migration026Sql = fs.readFileSync(
      path.join(REPO_ROOT, 'db', 'migrations', '026_add_wb1_and_mjt_feeders.sql'),
      'utf-8'
    );
    await expect(pool.query(migrationSql)).resolves.toBeDefined();
    await expect(pool.query(migration026Sql)).resolves.toBeDefined();
  });
});
