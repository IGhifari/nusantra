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

describeWithDb('Yogyakarta–Solo (diy_solo) region data & routing (real PostgreSQL + PostGIS)', () => {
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
          'bdg:ka:BD',                // Stasiun Bandung (Bandung Raya)
          'diy:krl:YK',               // Stasiun Yogyakarta (KRL Jogja-Palur)
          'diy:krl:SLO',              // Stasiun Solo Balapan (KRL Jogja-Palur)
          'diy:yia:YIA-YK',           // Stasiun Yogyakarta (KA Bandara YIA)
          'diy:yia:YIA',              // Bandara YIA
          'diy:tj:node:3631487232',   // Terminal Prambanan (Trans Jogja 1A)
          'diy:tj:node:3628566583',   // Malioboro 1 (Trans Jogja 1A/2A/3A/8/10)
          'diy:tj:node:3626519560',   // Terminal Ngabean (Trans Jogja 1B/3A/8)
        ],
      ]
    );
    stopIds = Object.fromEntries(lookupRes.rows.map((r) => [r.external_id, Number(r.id)]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it('GET /api/regions returns 4 active regions (jabodetabek, bandung_raya, semarang_raya, diy_solo) with accurate counts', async () => {
    const res = await request(app).get('/api/regions');
    expect(res.status).toBe(200);

    const byCode = new Map(res.body.regions.map((r) => [r.code, r]));
    expect(byCode.get('jabodetabek')).toMatchObject({
      code: 'jabodetabek',
      status: 'active',
      active_routes_count: 70,
      active_stops_count: 1014,
    });
    expect(byCode.get('bandung_raya')).toMatchObject({
      code: 'bandung_raya',
      status: 'active',
      active_routes_count: 36,
      active_stops_count: 758,
    });
    expect(byCode.get('diy_solo')).toMatchObject({
      code: 'diy_solo',
      name: 'Yogyakarta–Solo',
      island: 'Jawa',
      timezone: 'Asia/Jakarta',
      center: { lat: -7.7956, lng: 110.3695 },
      default_zoom: 12,
      status: 'active',
      active_routes_count: 20,
      active_stops_count: 696,
      available_modes: ['ka_lokal', 'krl_diy', 'ka_yia', 'trans_jogja', 'batik_solo_trans'],
    });
  });

  it('GET /api/stops?region=diy_solo returns only Yogyakarta–Solo stops', async () => {
    const res = await request(app).get('/api/stops?region=diy_solo&limit=1000');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(696);

    const modes = new Set(res.body.stops.map((s) => s.mode));
    expect([...modes].sort()).toEqual(['batik_solo_trans', 'ka_lokal', 'ka_yia', 'krl_diy', 'trans_jogja']);

    const names = res.body.stops.map((s) => s.name);
    expect(names).toContain('Yogyakarta');
    expect(names).toContain('Solo Balapan');
    expect(names).toContain('Bandara YIA');
    expect(names).toContain('Terminal Ngabean');
    expect(names).not.toContain('Manggarai');
    expect(names).not.toContain('Padalarang');
  });

  it('plans a single-mode krl_diy trip (Yogyakarta -> Solo Balapan) with flat fare Rp8.000 and no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['diy:krl:YK']}&to=${stopIds['diy:krl:SLO']}&modes=krl_diy&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('krl_diy');
    expect(rideLegs[0].est_fare_idr).toBe(8000);
    expect(route.total_est_fare_idr).toBe(8000);
    expect(route.normal_est_fare_idr).toBe(8000);
    expect(route.jaklingko.applied).toBe(false);
  });

  it('plans a single-mode ka_yia trip (Yogyakarta -> Bandara YIA) with flat fare Rp20.000 and no Basoetta/JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['diy:yia:YIA-YK']}&to=${stopIds['diy:yia:YIA']}&modes=ka_yia&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('ka_yia');
    expect(rideLegs[0].est_fare_idr).toBe(20000);
    expect(route.total_est_fare_idr).toBe(20000);
    expect(route.jaklingko.applied).toBe(false);
  });

  it('plans a single-mode trans_jogja trip (Terminal Prambanan -> Malioboro 1) with flat fare Rp2.700', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['diy:tj:node:3631487232']}&to=${stopIds['diy:tj:node:3628566583']}&modes=trans_jogja&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const route = res.body.routes[0];
    const rideLegs = route.legs.filter((l) => l.type === 'ride');
    expect(rideLegs).toHaveLength(1);
    expect(rideLegs[0].mode).toBe('trans_jogja');
    expect(rideLegs[0].est_fare_idr).toBe(2700);
    expect(route.total_est_fare_idr).toBe(2700);
    expect(route.jaklingko.applied).toBe(false);
  });

  it('plans a multimodal krl_diy + trans_jogja trip (Solo Balapan -> Terminal Ngabean) with fare Rp10.700 and jaklingko.applied === false', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['diy:krl:SLO']}&to=${stopIds['diy:tj:node:3626519560']}&modes=krl_diy,trans_jogja&sort=cheapest&depart_at=${DAYTIME_DEPART}`
    );
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);

    const multimodal = res.body.routes.find((r) => {
      const modes = r.legs.filter((l) => l.type === 'ride').map((l) => l.mode);
      return modes.includes('krl_diy') && modes.includes('trans_jogja');
    });
    expect(multimodal).toBeDefined();

    const rideLegs = multimodal.legs.filter((l) => l.type === 'ride');
    expect(rideLegs.map((l) => l.mode)).toEqual(['krl_diy', 'trans_jogja']);
    expect(rideLegs[0].est_fare_idr).toBe(8000);
    expect(rideLegs[1].est_fare_idr).toBe(2700);
    expect(multimodal.total_est_fare_idr).toBe(10700);
    expect(multimodal.normal_est_fare_idr).toBe(10700);
    expect(multimodal.jaklingko.applied).toBe(false);
  });

  it('supports connected cross-region routing between bandung_raya and diy_solo via KA Lodaya', async () => {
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

  it('GET /api/meta/sources?region=diy_solo returns DIY-Solo sources and migration 018 is idempotent', async () => {
    const metaRes = await request(app).get('/api/meta/sources?region=diy_solo');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.sources.map((s) => s.code)).toEqual([
      'gapeka-2026-batara-kresna',
      'gapeka-2026-bias',
      'gapeka-2026-prameks',
      'java-rail-transfer-kt-yk-2026',
      'diy-krl-palur',
      'diy-ka-yia',
      'diy-trans-jogja',
      'diy-batik-solo-trans',
    ]);
    expect(metaRes.body.coverage).toMatchObject({
      total_routes: 20,
      total_stops: 696,
      total_transfers: 210,
      by_mode: {
        ka_lokal: { routes: 3, stops: 25 },
        krl_diy: { routes: 1, stops: 13 },
        ka_yia: { routes: 1, stops: 3 },
        trans_jogja: { routes: 10, stops: 298 },
        batik_solo_trans: { routes: 5, stops: 357 },
      },
    });

    const migrationSql = fs.readFileSync(
      path.join(REPO_ROOT, 'db', 'migrations', '018_add_diy_solo.sql'),
      'utf-8'
    );
    await expect(pool.query(migrationSql)).resolves.toBeDefined();
    await expect(pool.query(migrationSql)).resolves.toBeDefined();
  });
});
