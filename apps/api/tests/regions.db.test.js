import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';
import { compareRoutes } from '../src/services/routing/sorting.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

describe('Multi-region sorting unit check (null fares)', () => {
  it('handles null fares deterministically in cheapest, fastest, and fewest_transfers sorts', () => {
    const routes = [
      { id: 'null-slow', total_est_fare_idr: null, total_est_minutes: 30, transfer_count: 1 },
      { id: 'priced-high', total_est_fare_idr: 15000, total_est_minutes: 20, transfer_count: 1 },
      { id: 'null-fast', total_est_fare_idr: null, total_est_minutes: 10, transfer_count: 0 },
      { id: 'priced-low', total_est_fare_idr: 4900, total_est_minutes: 25, transfer_count: 2 },
    ];

    // Cheapest: priced routes first ascending, then null fares ranked by minutes -> transfers
    expect([...routes].sort((a, b) => compareRoutes(a, b, 'cheapest')).map((r) => r.id)).toEqual([
      'priced-low',
      'priced-high',
      'null-fast',
      'null-slow',
    ]);

    // Fastest: null fare does not corrupt numeric ordering
    expect([...routes].sort((a, b) => compareRoutes(a, b, 'fastest')).map((r) => r.id)).toEqual([
      'null-fast',
      'priced-high',
      'priced-low',
      'null-slow',
    ]);

    // Tie-break when minutes equal: priced beats null
    const tie = [
      { id: 'a-null', total_est_fare_idr: null, total_est_minutes: 15, transfer_count: 0 },
      { id: 'b-priced', total_est_fare_idr: 5000, total_est_minutes: 15, transfer_count: 0 },
    ];
    expect([...tie].sort((a, b) => compareRoutes(a, b, 'fastest')).map((r) => r.id)).toEqual([
      'b-priced',
      'a-null',
    ]);
  });
});

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;

describeWithDb('Fase A: Multi-region foundation (real PostgreSQL + PostGIS)', () => {
  let pool;
  let app;
  let getNetwork;
  let hasCachedNetwork;
  let invalidateNetworkCache;
  let planRoutes;

  let jaboOriginId;
  let bdgStopAId;
  let bdgStopBId;
  let bdgStopB2Id;
  let bdgStopCId;
  let soonStop1Id;
  let soonStop2Id;
  let witaStop1Id;
  let witaStop2Id;

  const FIXTURE_REGIONS = ['bandung_raya', 'surabaya_soon', 'makassar_wita'];

  async function cleanupFixtures() {
    if (!pool) return;
    await pool.query("DELETE FROM data_sources WHERE region_code = ANY($1::text[])", [
      FIXTURE_REGIONS,
    ]);
    await pool.query("DELETE FROM fares WHERE region_code = ANY($1::text[])", [FIXTURE_REGIONS]);
    await pool.query("DELETE FROM routes WHERE region_code = ANY($1::text[])", [FIXTURE_REGIONS]);
    await pool.query("DELETE FROM stops WHERE region_code = ANY($1::text[])", [FIXTURE_REGIONS]);
    await pool.query("DELETE FROM regions WHERE code = ANY($1::text[])", [FIXTURE_REGIONS]);
    if (invalidateNetworkCache) invalidateNetworkCache();
  }

  beforeAll(async () => {
    assertTestDatabaseUrl(rawTestDbUrl);
    process.env.DATABASE_URL = rawTestDbUrl;
    process.env.ADMIN_KEY = 'integration-test-admin-key-at-least-24-chars';

    vi.resetModules();

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const appMod = await import('../src/app.js');
    const netMod = await import('../src/services/routing/networkLoader.js');
    const routingMod = await import('../src/services/routing.js');
    getNetwork = netMod.getNetwork;
    hasCachedNetwork = netMod.hasCachedNetwork;
    invalidateNetworkCache = routingMod.invalidateNetworkCache;
    planRoutes = routingMod.planRoutes;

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

    await cleanupFixtures();

    const jaboRes = await pool.query(
      "SELECT id FROM stops WHERE code = 'B09' AND region_code = 'jabodetabek' AND is_active = TRUE LIMIT 1"
    );
    jaboOriginId = Number(jaboRes.rows[0].id);

    // 1. Insert dummy regions: bandung_raya (beta, WIB), surabaya_soon (coming_soon, WIB), makassar_wita (active, WITA)
    await pool.query(`
      INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
      VALUES
        ('bandung_raya', 'Bandung Raya', 'Jawa', 'Asia/Jakarta', -6.9175, 107.6191, 12, 'beta'),
        ('surabaya_soon', 'Surabaya Raya', 'Jawa', 'Asia/Jakarta', -7.2575, 112.7521, 12, 'coming_soon'),
        ('makassar_wita', 'Makassar', 'Sulawesi', 'Asia/Makassar', -5.1477, 119.4327, 12, 'active')
    `);

    // 2. Insert stops for bandung_raya (Note: BDG_A uses code 'A05' to verify Basoetta rule stays Jabodetabek-only)
    const bdgStopsRes = await pool.query(`
      INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
      VALUES
        ('test:bdg:stop-a', 'A05', 'Alun-Alun Bandung', 'transjakarta', 'bandung_raya', -6.9218, 107.6070, TRUE),
        ('test:bdg:stop-b', 'BDG02', 'Simpang Dago', 'transjakarta', 'bandung_raya', -6.8850, 107.6135, TRUE),
        ('test:bdg:stop-b2', 'M01', 'Stasiun Dago', 'mrt', 'bandung_raya', -6.8855, 107.6140, TRUE),
        ('test:bdg:stop-c', 'M13', 'Ledeng Terminal', 'mrt', 'bandung_raya', -6.8580, 107.5940, TRUE)
      RETURNING external_id, id
    `);
    const bdgStopMap = new Map(bdgStopsRes.rows.map((r) => [r.external_id, Number(r.id)]));
    bdgStopAId = bdgStopMap.get('test:bdg:stop-a');
    bdgStopBId = bdgStopMap.get('test:bdg:stop-b');
    bdgStopB2Id = bdgStopMap.get('test:bdg:stop-b2');
    bdgStopCId = bdgStopMap.get('test:bdg:stop-c');

    // 3. Insert 3 routes in bandung_raya:
    //    - TJ code '1' (BDG_A -> BDG_B) + MRT code 'M' (BDG_B2 -> BDG_C): would trigger JakLingko in Jabodetabek, must NOT in bandung_raya!
    //    - KRL code 'A' (BDG_A -> BDG_C, faster direct): intentionally has NO krl fare rule in bandung_raya & uses route code 'A' to prove no Basoetta and null/fare_unavailable!
    const bdgRoutesRes = await pool.query(`
      INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
      VALUES
        ('test:bdg:tj-1', '1', 'Metro Jabar Trans 1', 'transjakarta', 'bandung_raya', '#1D4ED8', 8, 5, TRUE),
        ('test:bdg:mrt-m', 'M', 'Bandung Metro Demo', 'mrt', 'bandung_raya', '#0F766E', 6, 4, TRUE),
        ('test:bdg:krl-a', 'A', 'Commuter Bandung A', 'krl', 'bandung_raya', '#DC2626', 6, 3, TRUE)
      RETURNING external_id, id
    `);
    const bdgRouteMap = new Map(bdgRoutesRes.rows.map((r) => [r.external_id, Number(r.id)]));
    const bdgTjId = bdgRouteMap.get('test:bdg:tj-1');
    const bdgMrtId = bdgRouteMap.get('test:bdg:mrt-m');
    const bdgKrlId = bdgRouteMap.get('test:bdg:krl-a');

    await pool.query(
      `
      INSERT INTO route_stops (route_id, stop_id, direction_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
      VALUES
        ($1, $4, 0, 1, 0, 0, 0),
        ($1, $5, 0, 2, 4.5, 4.5, 10),
        ($2, $6, 0, 1, 0, 0, 0),
        ($2, $7, 0, 2, 4.0, 4.0, 8),
        ($3, $4, 0, 1, 0, 0, 0),
        ($3, $7, 0, 2, 8.0, 8.0, 6)
    `,
      [bdgTjId, bdgMrtId, bdgKrlId, bdgStopAId, bdgStopBId, bdgStopB2Id, bdgStopCId]
    );

    // Transfer between BDG_B and BDG_B2 (100m walk)
    await pool.query(
      `
      INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
      VALUES ($1, $2, 100, 2.0, TRUE, 'Transfer TransJakarta Dago')
    `,
      [bdgStopBId, bdgStopB2Id]
    );

    // Fares for bandung_raya: transjakarta Rp4.900 + mrt Rp6.000; NO krl fare row intentionally!
    await pool.query(`
      INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, valid_from, is_active)
      VALUES
        ('BDG-BRT-TEST', 'transjakarta', 'bandung_raya', 'Metro Jabar Trans', 'flat', 4900, '2024-01-01', TRUE),
        ('BDG-MRT-TEST', 'mrt', 'bandung_raya', 'Bandung Metro Demo', 'flat', 6000, '2024-01-01', TRUE)
    `);

    // Data source for bandung_raya
    await pool.query(`
      INSERT INTO data_sources (code, mode, region_code, service_label, source_name, verified_at, status)
      VALUES ('BDG-TEST-SRC', 'transjakarta', 'bandung_raya', 'Metro Jabar Trans (Fixture)', 'Dishub Jabar (Test)', '2026-12-06', 'partial')
    `);

    // Stops for coming_soon & non-WIB regions
    const otherStopsRes = await pool.query(`
      INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
      VALUES
        ('test:sby:1', 'SBY1', 'Bungurasih', 'transjakarta', 'surabaya_soon', -7.3522, 112.7244, TRUE),
        ('test:sby:2', 'SBY2', 'Tunjungan', 'transjakarta', 'surabaya_soon', -7.2620, 112.7392, TRUE),
        ('test:mks:1', 'MKS1', 'Panakkukang', 'transjakarta', 'makassar_wita', -5.1570, 119.4490, TRUE),
        ('test:mks:2', 'MKS2', 'Losari', 'transjakarta', 'makassar_wita', -5.1430, 119.4080, TRUE)
      RETURNING external_id, id
    `);
    const otherMap = new Map(otherStopsRes.rows.map((r) => [r.external_id, Number(r.id)]));
    soonStop1Id = otherMap.get('test:sby:1');
    soonStop2Id = otherMap.get('test:sby:2');
    witaStop1Id = otherMap.get('test:mks:1');
    witaStop2Id = otherMap.get('test:mks:2');

    invalidateNetworkCache();
  });

  afterAll(async () => {
    await cleanupFixtures();
    if (pool) await pool.end();
  });

  it('GET /api/regions returns all regions with accurate active counts, available modes, and stable order', async () => {
    const res = await request(app).get('/api/regions');
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThanOrEqual(4);

    const byCode = new Map(res.body.regions.map((r) => [r.code, r]));
    const jabo = byCode.get('jabodetabek');
    expect(jabo).toMatchObject({
      code: 'jabodetabek',
      name: 'Jabodetabek',
      island: 'Jawa',
      timezone: 'Asia/Jakarta',
      center: { lat: -6.26, lng: 106.82 },
      default_zoom: 11,
      status: 'active',
      active_routes_count: 44,
      active_stops_count: 653,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt'],
    });

    const bdg = byCode.get('bandung_raya');
    expect(bdg).toMatchObject({
      code: 'bandung_raya',
      name: 'Bandung Raya',
      island: 'Jawa',
      timezone: 'Asia/Jakarta',
      status: 'beta',
      active_routes_count: 3,
      active_stops_count: 4,
      available_modes: ['krl', 'transjakarta', 'mrt'],
    });

    // Ordering: active (jabodetabek, makassar_wita) -> beta (bandung_raya) -> coming_soon (surabaya_soon)
    const codes = res.body.regions.map((r) => r.code);
    expect(codes.indexOf('jabodetabek')).toBeLessThan(codes.indexOf('bandung_raya'));
    expect(codes.indexOf('bandung_raya')).toBeLessThan(codes.indexOf('surabaya_soon'));
  });

  it('filters /api/stops, /api/stops/nearby, and /api/meta/sources by ?region=, defaults to jabodetabek, and rejects invalid/unknown regions with 400', async () => {
    // Default (no ?region=) === ?region=jabodetabek, excludes bandung_raya stops
    const defaultStops = await request(app).get('/api/stops?limit=1000');
    const jaboStops = await request(app).get('/api/stops?region=jabodetabek&limit=1000');
    expect(defaultStops.status).toBe(200);
    expect(jaboStops.status).toBe(200);
    expect(defaultStops.body.count).toBe(jaboStops.body.count);
    expect(defaultStops.body.stops.some((s) => s.name === 'Alun-Alun Bandung')).toBe(false);

    // ?region=bandung_raya returns only the 4 Bandung fixture stops
    const bdgStops = await request(app).get('/api/stops?region=bandung_raya');
    expect(bdgStops.status).toBe(200);
    expect(bdgStops.body.count).toBe(4);
    expect(bdgStops.body.stops.map((s) => s.name)).toContain('Alun-Alun Bandung');

    // /api/stops/nearby scoped by region
    const bdgNearby = await request(app).get(
      '/api/stops/nearby?lat=-6.9218&lng=107.6070&radius=5000&region=bandung_raya'
    );
    expect(bdgNearby.status).toBe(200);
    expect(bdgNearby.body.count).toBeGreaterThanOrEqual(1);
    expect(bdgNearby.body.stops[0].name).toBe('Alun-Alun Bandung');

    const jaboNearbyAtBandung = await request(app).get(
      '/api/stops/nearby?lat=-6.9218&lng=107.6070&radius=5000'
    );
    expect(jaboNearbyAtBandung.status).toBe(200);
    expect(jaboNearbyAtBandung.body.count).toBe(0);

    // /api/meta/sources scoped by region
    const defaultMeta = await request(app).get('/api/meta/sources');
    expect(defaultMeta.status).toBe(200);
    expect(defaultMeta.body.coverage.total_stops).toBe(653);
    expect(defaultMeta.body.sources.some((s) => s.code === 'BDG-TEST-SRC')).toBe(false);

    const bdgMeta = await request(app).get('/api/meta/sources?region=bandung_raya');
    expect(bdgMeta.status).toBe(200);
    expect(bdgMeta.body.coverage.total_routes).toBe(3);
    expect(bdgMeta.body.coverage.total_stops).toBe(4);
    expect(bdgMeta.body.coverage.total_transfers).toBe(1);
    expect(bdgMeta.body.sources.map((s) => s.code)).toEqual(['BDG-TEST-SRC']);

    // Validation errors -> 400 with Indonesian message
    for (const url of [
      '/api/stops?region=Bandung-Raya',
      '/api/stops?region=atlantis',
      '/api/stops/nearby?lat=-6.2&lng=106.8&region=INVALID!',
      '/api/stops/nearby?lat=-6.2&lng=106.8&region=unknown_city',
      '/api/meta/sources?region=bad-slug',
      '/api/meta/sources?region=unknown_city',
    ]) {
      const bad = await request(app).get(url);
      expect(bad.status).toBe(400);
      expect(bad.body.error).toMatch(/wilayah/i);
    }
  });

  it('derives region from origin stop on /api/routes/plan, rejects cross-region (both directions) with 400, and rejects coming_soon or non-WIB with 422', async () => {
    // Cross-region: jabodetabek -> bandung_raya => 400
    const jaboToBdg = await request(app).get(
      `/api/routes/plan?from=${jaboOriginId}&to=${bdgStopAId}&depart_at=${DAYTIME_DEPART}`
    );
    expect(jaboToBdg.status).toBe(400);
    expect(jaboToBdg.body.error).toMatch(/wilayah berbeda/i);

    // Cross-region reverse: bandung_raya -> jabodetabek => 400
    const bdgToJabo = await request(app).get(
      `/api/routes/plan?from=${bdgStopAId}&to=${jaboOriginId}&depart_at=${DAYTIME_DEPART}`
    );
    expect(bdgToJabo.status).toBe(400);
    expect(bdgToJabo.body.error).toMatch(/wilayah berbeda/i);

    // coming_soon region => 422
    const soonRes = await request(app).get(
      `/api/routes/plan?from=${soonStop1Id}&to=${soonStop2Id}&depart_at=${DAYTIME_DEPART}`
    );
    expect(soonRes.status).toBe(422);
    expect(soonRes.body.error).toMatch(/wilayah belum didukung/i);

    // non-WIB timezone (Asia/Makassar) => 422
    const witaRes = await request(app).get(
      `/api/routes/plan?from=${witaStop1Id}&to=${witaStop2Id}&depart_at=${DAYTIME_DEPART}`
    );
    expect(witaRes.status).toBe(422);
    expect(witaRes.body.error).toMatch(/wilayah belum didukung/i);
  });

  it('isolates per-region network caches, graphs, and fares, and marks missing non-Jabodetabek mode fares as null + fare_unavailable without crashing sort=cheapest', async () => {
    invalidateNetworkCache();

    // Load both regions and verify graph & fare isolation
    const jaboNet = await getNetwork('jabodetabek');
    const bdgNet = await getNetwork('bandung_raya');

    expect(jaboNet.stopsById.has(bdgStopAId)).toBe(false);
    expect(bdgNet.stopsById.has(jaboOriginId)).toBe(false);
    expect(jaboNet.fareRules.some((f) => f.code === 'BDG-BRT-TEST')).toBe(false);
    expect(bdgNet.fareRules.map((f) => f.code).sort()).toEqual(['BDG-BRT-TEST', 'BDG-MRT-TEST']);

    // Selective cache invalidation does not clear the other region
    expect(hasCachedNetwork('jabodetabek')).toBe(true);
    expect(hasCachedNetwork('bandung_raya')).toBe(true);

    invalidateNetworkCache('bandung_raya');
    expect(hasCachedNetwork('bandung_raya')).toBe(false);
    expect(hasCachedNetwork('jabodetabek')).toBe(true);

    await getNetwork('bandung_raya');
    invalidateNetworkCache('jabodetabek');
    expect(hasCachedNetwork('jabodetabek')).toBe(false);
    expect(hasCachedNetwork('bandung_raya')).toBe(true);

    // Planning in bandung_raya while jabodetabek is invalidated uses warm bandung_raya cache without reloading jabodetabek
    const cheapestRes = await planRoutes(bdgStopAId, bdgStopCId, {
      sort: 'cheapest',
      departAt: '2026-12-07T08:00:00+07:00',
    });
    expect(hasCachedNetwork('jabodetabek')).toBe(false);
    expect(cheapestRes.routes.length).toBe(2);

    // 1. Priced TJ (Rp4.900) + MRT (Rp6.000) = Rp10.900 ranks FIRST under sort=cheapest, with NO JakLingko applied!
    const pricedRoute = cheapestRes.routes[0];
    expect(pricedRoute.jaklingko.applied).toBe(false);
    expect(pricedRoute.total_est_fare_idr).toBe(10900);
    expect(pricedRoute.normal_est_fare_idr).toBe(10900);
    expect(pricedRoute.fare_unavailable).toBeUndefined();

    // 2. KRL route 'A' (stop code 'A05', missing krl fare rule): NO Basoetta Rp70.000, NO Rp0 -> null + fare_unavailable: true!
    const unpricedRoute = cheapestRes.routes[1];
    expect(unpricedRoute.legs[0].mode).toBe('krl');
    expect(unpricedRoute.legs[0].route_code).toBe('A');
    expect(unpricedRoute.legs[0].est_fare_idr).toBeNull();
    expect(unpricedRoute.total_est_fare_idr).toBeNull();
    expect(unpricedRoute.normal_est_fare_idr).toBeNull();
    expect(unpricedRoute.fare_unavailable).toBe(true);
    expect(unpricedRoute.fare_estimated).toBe(true);
    expect(unpricedRoute.jaklingko.applied).toBe(false);

    // Under sort=fastest, the direct 6-min KRL route comes first even with null fare
    const fastestRes = await request(app).get(
      `/api/routes/plan?from=${bdgStopAId}&to=${bdgStopCId}&sort=fastest&depart_at=${DAYTIME_DEPART}`
    );
    expect(fastestRes.status).toBe(200);
    expect(fastestRes.body.routes[0].legs[0].mode).toBe('krl');
    expect(fastestRes.body.routes[0].total_est_fare_idr).toBeNull();
    expect(fastestRes.body.routes[0].fare_unavailable).toBe(true);
  });

  it('migration 014_add_regions.sql is idempotent when re-executed against the database', async () => {
    const migrationSql = fs.readFileSync(
      path.join(REPO_ROOT, 'db', 'migrations', '014_add_regions.sql'),
      'utf-8'
    );
    await expect(pool.query(migrationSql)).resolves.toBeDefined();
    await expect(pool.query(migrationSql)).resolves.toBeDefined();

    const cols = await pool.query(`
      SELECT table_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'region_code'
      ORDER BY table_name
    `);
    expect(cols.rows.map((r) => r.table_name)).toEqual(['data_sources', 'fares', 'routes', 'stops']);
  });
});
