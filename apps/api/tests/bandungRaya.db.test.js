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
      active_routes_count: 60,
      active_stops_count: 961,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal', 'whoosh'],
    });

    expect(byCode.get('bandung_raya')).toMatchObject({
      code: 'bandung_raya',
      name: 'Bandung Raya',
      island: 'Jawa',
      timezone: 'Asia/Jakarta',
      center: { lat: -6.9175, lng: 107.6191 },
      default_zoom: 12,
      status: 'active',
      active_routes_count: 11,
      active_stops_count: 239,
      available_modes: ['ka_lokal', 'mjt', 'whoosh'],
    });
  });

  it('GET /api/stops?region=bandung_raya returns only active Bandung Raya stops (excluding Andir pass-through and Jabodetabek)', async () => {
    const bdgRes = await request(app).get('/api/stops?region=bandung_raya&limit=500');
    expect(bdgRes.status).toBe(200);
    expect(bdgRes.body.count).toBe(239);

    const modes = new Set(bdgRes.body.stops.map((s) => s.mode));
    expect([...modes].sort()).toEqual(['ka_lokal', 'mjt', 'whoosh']);

    const names = bdgRes.body.stops.map((s) => s.name);
    expect(names).toContain('Padalarang');
    expect(names).toContain('Bandung');
    expect(names).toContain('Terminal Leuwipanjang');
    expect(names).not.toContain('Andir');
    expect(names).not.toContain('Manggarai');

    const jaboRes = await request(app).get('/api/stops?limit=1000');
    expect(jaboRes.status).toBe(200);
    expect(jaboRes.body.count).toBe(961);
    expect(jaboRes.body.stops.some((s) => s.name === 'Padalarang')).toBe(false);
  });

  it('plans a single-mode ka_lokal trip (Padalarang -> Bandung) with flat fare Rp5.000 and no JakLingko', async () => {
    const res = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:PDL']}&to=${stopIds['bdg:ka:BD']}&modes=ka_lokal&depart_at=${DAYTIME_DEPART}`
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

  it('rejects cross-region routing between Bandung Raya and unconnected Yogyakarta–Solo with HTTP 400', async () => {
    const bdgToDiy = await request(app).get(
      `/api/routes/plan?from=${stopIds['bdg:ka:BD']}&to=${stopIds['diy:krl:YK']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(bdgToDiy.status).toBe(400);
    expect(bdgToDiy.body.error).toMatch(/wilayah berbeda/i);

    const diyToBdg = await request(app).get(
      `/api/routes/plan?from=${stopIds['diy:krl:YK']}&to=${stopIds['bdg:ka:BD']}&depart_at=${DAYTIME_DEPART}`
    );
    expect(diyToBdg.status).toBe(400);
    expect(diyToBdg.body.error).toMatch(/wilayah berbeda/i);
  });

  it('GET /api/meta/sources?region=bandung_raya returns Bandung Raya data sources and migration 017 is idempotent', async () => {
    const metaRes = await request(app).get('/api/meta/sources?region=bandung_raya');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.sources.map((s) => s.code).sort()).toEqual([
      'bdg-ka-garut',
      'bdg-ka-lokal',
      'bdg-ka-purwakarta',
      'bdg-mjt',
      'bdg-whoosh',
    ]);
    expect(metaRes.body.coverage).toMatchObject({
      total_routes: 11,
      total_stops: 239,
      total_transfers: 66,
      by_mode: {
        ka_lokal: { routes: 3, stops: 32 },
        mjt: { routes: 6, stops: 202 },
        whoosh: { routes: 2, stops: 5 },
      },
    });

    const migrationSql = fs.readFileSync(
      path.join(REPO_ROOT, 'db', 'migrations', '017_add_bandung_raya.sql'),
      'utf-8'
    );
    await expect(pool.query(migrationSql)).resolves.toBeDefined();
    await expect(pool.query(migrationSql)).resolves.toBeDefined();
  });
});
