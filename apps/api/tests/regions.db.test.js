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
  let smgStopAId;
  let smgStopBId;
  let smgStopB2Id;
  let smgStopCId;
  let soonStop1Id;
  let soonStop2Id;
  let witaStop1Id;
  let witaStop2Id;

  const FIXTURE_REGIONS = ['semarang_fixture', 'surabaya_soon', 'makassar_wita'];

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

    // 1. Insert dummy regions: semarang_fixture (beta, WIB), surabaya_soon (coming_soon, WIB), makassar_wita (active, WITA)
    await pool.query(`
      INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
      VALUES
        ('semarang_fixture', 'Semarang Fixture', 'Jawa', 'Asia/Jakarta', -6.9932, 110.4203, 12, 'beta'),
        ('surabaya_soon', 'Surabaya Raya', 'Jawa', 'Asia/Jakarta', -7.2575, 112.7521, 12, 'coming_soon'),
        ('makassar_wita', 'Makassar', 'Sulawesi', 'Asia/Makassar', -5.1477, 119.4327, 12, 'active')
    `);

    // 2. Insert stops for semarang_fixture (Note: SMG_A uses code 'A05' to verify Basoetta rule stays Jabodetabek-only)
    const smgStopsRes = await pool.query(`
      INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
      VALUES
        ('test:smg:stop-a', 'A05', 'Simpang Lima Fixture', 'transjakarta', 'semarang_fixture', -6.9903, 110.4229, TRUE),
        ('test:smg:stop-b', 'SMG02', 'Tugu Muda Fixture', 'transjakarta', 'semarang_fixture', -6.9844, 110.4093, TRUE),
        ('test:smg:stop-b2', 'M01', 'Stasiun Tugu Fixture', 'mrt', 'semarang_fixture', -6.9849, 110.4098, TRUE),
        ('test:smg:stop-c', 'M13', 'Terboyo Fixture', 'mrt', 'semarang_fixture', -6.9580, 110.4560, TRUE)
      RETURNING external_id, id
    `);
    const smgStopMap = new Map(smgStopsRes.rows.map((r) => [r.external_id, Number(r.id)]));
    smgStopAId = smgStopMap.get('test:smg:stop-a');
    smgStopBId = smgStopMap.get('test:smg:stop-b');
    smgStopB2Id = smgStopMap.get('test:smg:stop-b2');
    smgStopCId = smgStopMap.get('test:smg:stop-c');

    // 3. Insert 3 routes in semarang_fixture:
    //    - TJ code '1' (SMG_A -> SMG_B) + MRT code 'M' (SMG_B2 -> SMG_C): would trigger JakLingko in Jabodetabek, must NOT in semarang_fixture!
    //    - KRL code 'A' (SMG_A -> SMG_C, faster direct): intentionally has NO krl fare rule in semarang_fixture & uses route code 'A' to prove no Basoetta and null/fare_unavailable!
    const smgRoutesRes = await pool.query(`
      INSERT INTO routes (external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, is_active)
      VALUES
        ('test:smg:tj-1', '1', 'Trans Semarang Fixture 1', 'transjakarta', 'semarang_fixture', '#1D4ED8', 8, 5, TRUE),
        ('test:smg:mrt-m', 'M', 'Semarang Metro Demo', 'mrt', 'semarang_fixture', '#0F766E', 6, 4, TRUE),
        ('test:smg:krl-a', 'A', 'Commuter Semarang A', 'krl', 'semarang_fixture', '#DC2626', 6, 3, TRUE)
      RETURNING external_id, id
    `);
    const smgRouteMap = new Map(smgRoutesRes.rows.map((r) => [r.external_id, Number(r.id)]));
    const smgTjId = smgRouteMap.get('test:smg:tj-1');
    const smgMrtId = smgRouteMap.get('test:smg:mrt-m');
    const smgKrlId = smgRouteMap.get('test:smg:krl-a');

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
      [smgTjId, smgMrtId, smgKrlId, smgStopAId, smgStopBId, smgStopB2Id, smgStopCId]
    );

    // Transfer between SMG_B and SMG_B2 (100m walk)
    await pool.query(
      `
      INSERT INTO transfers (from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, notes)
      VALUES ($1, $2, 100, 2.0, TRUE, 'Transfer Tugu Muda Fixture')
    `,
      [smgStopBId, smgStopB2Id]
    );

    // Fares for semarang_fixture: transjakarta Rp4.900 + mrt Rp6.000; NO krl fare row intentionally!
    await pool.query(`
      INSERT INTO fares (code, mode, region_code, service_name, scheme, base_fare_idr, valid_from, is_active)
      VALUES
        ('SMG-BRT-TEST', 'transjakarta', 'semarang_fixture', 'Trans Semarang Fixture', 'flat', 4900, '2024-01-01', TRUE),
        ('SMG-MRT-TEST', 'mrt', 'semarang_fixture', 'Semarang Metro Demo', 'flat', 6000, '2024-01-01', TRUE)
    `);

    // Data source for semarang_fixture
    await pool.query(`
      INSERT INTO data_sources (code, mode, region_code, service_label, source_name, verified_at, status)
      VALUES ('SMG-TEST-SRC', 'transjakarta', 'semarang_fixture', 'Trans Semarang (Fixture)', 'Dishub Jateng (Test)', '2026-12-06', 'partial')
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

  it('classifies coverage at both breadth thresholds without region lookups', async () => {
    const { classifyCoverage } = await import('../src/services/region.service.js');
    expect(classifyCoverage(0, 0)).toBe('unavailable');
    expect(classifyCoverage(1, 100)).toBe('limited_corridor');
    expect(classifyCoverage(2, 2)).toBe('partial_network');
    expect(classifyCoverage(7, 100)).toBe('partial_network');
    expect(classifyCoverage(8, 99)).toBe('partial_network');
    expect(classifyCoverage(8, 100)).toBe('broader_network');
  });

  it('counts distinct served routes and stops independently of ownership, direction and fare rules', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = new Map(res.body.regions.map(r => [r.code, r]));
    const coverage = code => regions.get(code).coverage;
    expect(regions.get('sumbawa').active_routes_count).toBe(0);
    expect(coverage('sumbawa')).toMatchObject({
      classification: 'limited_corridor', served_active_routes: 1, served_stops: 1,
      confidence: { active_fare_rules: 0, zero_base_fare_rules: 0, fare_verification: 'unknown' },
    });
    expect(regions.get('sultra')).toMatchObject({
      active_stops_count: 4, coverage: { classification: 'unavailable', served_active_routes: 0,
        inactive_owned_routes: 2, served_stops: 0 },
    });
    for (const code of ['kaltara', 'timor', 'jambi']) {
      expect(coverage(code)).toMatchObject({ classification: 'limited_corridor', served_active_routes: 1 });
    }
    expect(coverage('lombok')).toMatchObject({ classification: 'partial_network', served_active_routes: 3, served_stops: 4 });
    for (const code of ['jabodetabek', 'bandung_raya']) expect(coverage(code).classification).toBe('broader_network');
    for (const code of ['aceh', 'sumbagsel', 'kaltara']) {
      expect(coverage(code).confidence).toMatchObject({ strict_window_routes: 1, headway_verification: 'unknown' });
    }
    expect(coverage('aceh').confidence.zero_base_fare_rules).toBe(1);
    expect(coverage('semarang_fixture')).toMatchObject({
      classification: 'partial_network', served_active_routes: 3, served_stops: 4,
      confidence: { active_fare_rules: 2, scheduled_routes: 0, fare_verification: 'unknown' },
    });
    expect(coverage('sumut').confidence.scheduled_routes).toBeGreaterThan(0);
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
      active_routes_count: 70,
      active_stops_count: 1014,
      available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal', 'whoosh', 'kapal_feri'],
    });

    const smg = byCode.get('semarang_fixture');
    expect(smg).toMatchObject({
      code: 'semarang_fixture',
      name: 'Semarang Fixture',
      island: 'Jawa',
      timezone: 'Asia/Jakarta',
      status: 'beta',
      active_routes_count: 3,
      active_stops_count: 4,
      available_modes: ['krl', 'transjakarta', 'mrt'],
    });

    // Ordering: active (jabodetabek, bandung_raya, makassar_wita) -> beta (semarang_fixture) -> coming_soon (surabaya_soon)
    const codes = res.body.regions.map((r) => r.code);
    expect(codes.indexOf('jabodetabek')).toBeLessThan(codes.indexOf('semarang_fixture'));
    expect(codes.indexOf('semarang_fixture')).toBeLessThan(codes.indexOf('surabaya_soon'));
  });

  it('filters /api/stops, /api/stops/nearby, and /api/meta/sources by ?region=, defaults to jabodetabek, and rejects invalid/unknown regions with 400', async () => {
    // Default (no ?region=) === ?region=jabodetabek, excludes semarang_fixture stops
    const defaultStops = await request(app).get('/api/stops?limit=1500');
    const jaboStops = await request(app).get('/api/stops?region=jabodetabek&limit=1500');
    expect(defaultStops.status).toBe(200);
    expect(jaboStops.status).toBe(200);
    expect(defaultStops.body.count).toBe(jaboStops.body.count);
    expect(defaultStops.body.stops.some((s) => s.name === 'Simpang Lima Fixture')).toBe(false);

    // ?region=semarang_fixture returns only the 4 Semarang fixture stops
    const smgStops = await request(app).get('/api/stops?region=semarang_fixture');
    expect(smgStops.status).toBe(200);
    expect(smgStops.body.count).toBe(4);
    expect(smgStops.body.stops.map((s) => s.name)).toContain('Simpang Lima Fixture');

    // /api/stops/nearby scoped by region
    const smgNearby = await request(app).get(
      '/api/stops/nearby?lat=-6.9903&lng=110.4229&radius=5000&region=semarang_fixture'
    );
    expect(smgNearby.status).toBe(200);
    expect(smgNearby.body.count).toBeGreaterThanOrEqual(1);
    expect(smgNearby.body.stops[0].name).toBe('Simpang Lima Fixture');

    const jaboNearbyAtSemarang = await request(app).get(
      '/api/stops/nearby?lat=-6.9903&lng=110.4229&radius=5000'
    );
    expect(jaboNearbyAtSemarang.status).toBe(200);
    expect(jaboNearbyAtSemarang.body.count).toBe(0);

    // /api/meta/sources scoped by region
    const defaultMeta = await request(app).get('/api/meta/sources');
    expect(defaultMeta.status).toBe(200);
    expect(defaultMeta.body.coverage.total_stops).toBe(1014);
    expect(defaultMeta.body.sources.some((s) => s.code === 'SMG-TEST-SRC')).toBe(false);

    const smgMeta = await request(app).get('/api/meta/sources?region=semarang_fixture');
    expect(smgMeta.status).toBe(200);
    expect(smgMeta.body.coverage.total_routes).toBe(3);
    expect(smgMeta.body.coverage.total_stops).toBe(4);
    expect(smgMeta.body.coverage.total_transfers).toBe(1);
    expect(smgMeta.body.sources.map((s) => s.code)).toEqual(['SMG-TEST-SRC']);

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

  it('aggregates /api/meta/sources and /api/stops across the 5 connected Java regions when ?regions= is used', async () => {
    const codes = ['jabodetabek', 'bandung_raya', 'semarang_raya', 'diy_solo', 'surabaya_raya'];
    const expected = await pool.query(
      `
      SELECT
        (SELECT COUNT(*)::int FROM routes WHERE is_active = TRUE AND region_code = ANY($1::text[])) AS routes,
        (SELECT COUNT(*)::int FROM stops WHERE is_active = TRUE AND region_code = ANY($1::text[])) AS stops,
        (SELECT COUNT(*)::int FROM transfers t
           JOIN stops s1 ON s1.id = t.from_stop_id
           JOIN stops s2 ON s2.id = t.to_stop_id
          WHERE s1.region_code = ANY($1::text[]) AND s2.region_code = ANY($1::text[])) AS transfers
      `,
      [codes]
    );
    const { routes, stops, transfers } = expected.rows[0];
    // Clean migration 060: 1577 after the two removals, minus 11 Phase 1B transfers, plus 3 rail links from 094.
    expect({ routes, stops, transfers }).toEqual({ routes: 152, stops: 3112, transfers: 1569 });

    const metaRes = await request(app).get(`/api/meta/sources?regions=${codes.join(',')}`);
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.coverage.total_routes).toBe(routes);
    expect(metaRes.body.coverage.total_stops).toBe(stops);
    expect(metaRes.body.coverage.total_transfers).toBe(transfers);
      expect(Object.keys(metaRes.body.coverage.by_mode)).toHaveLength(31);
    expect(metaRes.body.sources.filter((source) => source.code.startsWith('gapeka-2026-'))).toHaveLength(26);
    expect(metaRes.body.coverage.by_mode.suroboyo_bus).toEqual({ routes: 1, stops: 46 });
    expect(metaRes.body.coverage.by_mode.trans_jatim).toEqual({ routes: 3, stops: 55 });
    expect(metaRes.body.coverage.by_mode.krl.routes).toBeGreaterThan(0);
    expect(metaRes.body.sources.some((s) => s.code === 'SMG-TEST-SRC')).toBe(false);
    expect(new Set(metaRes.body.sources.map((s) => s.region_code)).size).toBeGreaterThan(1);

    const stopsRes = await request(app).get(`/api/stops?regions=${codes.join(',')}&limit=5000`);
    expect(stopsRes.status).toBe(200);
    expect(stopsRes.body.count).toBe(stops);
    expect(stopsRes.body.stops.length).toBeLessThanOrEqual(5000);
    expect(stopsRes.body.stops.length).toBe(stops);

    const unknown = await request(app).get('/api/meta/sources?regions=jabodetabek,atlantis');
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toMatch(/wilayah/i);
  });

  it('derives region from origin stop, isolates disconnected regions, and supports WITA', async () => {
    // Cross-region: jabodetabek -> semarang_fixture => 400
    const jaboToSmg = await request(app).get(
      `/api/routes/plan?from=${jaboOriginId}&to=${smgStopAId}&depart_at=${DAYTIME_DEPART}`
    );
    expect(jaboToSmg.status).toBe(400);
    expect(jaboToSmg.body.error).toMatch(/wilayah berbeda/i);

    // Cross-region reverse: semarang_fixture -> jabodetabek => 400
    const smgToJabo = await request(app).get(
      `/api/routes/plan?from=${smgStopAId}&to=${jaboOriginId}&depart_at=${DAYTIME_DEPART}`
    );
    expect(smgToJabo.status).toBe(400);
    expect(smgToJabo.body.error).toMatch(/wilayah berbeda/i);

    // coming_soon region => 422
    const soonRes = await request(app).get(
      `/api/routes/plan?from=${soonStop1Id}&to=${soonStop2Id}&depart_at=${DAYTIME_DEPART}`
    );
    expect(soonRes.status).toBe(422);
    expect(soonRes.body.error).toMatch(/wilayah belum didukung/i);

    // WITA is supported for active regions.
    const witaRes = await request(app).get(
      `/api/routes/plan?from=${witaStop1Id}&to=${witaStop2Id}&depart_at=${DAYTIME_DEPART}`
    );
    expect(witaRes.status).toBe(200);
    expect(witaRes.body.depart_at).toContain('+08:00');
  });

  it('isolates per-region network caches, graphs, and fares, and marks missing non-Jabodetabek mode fares as null + fare_unavailable without crashing sort=cheapest', async () => {
    invalidateNetworkCache();

    // Load both regions and verify graph & fare isolation
    const jaboNet = await getNetwork('jabodetabek');
    const smgNet = await getNetwork('semarang_fixture');

    expect(jaboNet.stopsById.has(smgStopAId)).toBe(false);
    expect(smgNet.stopsById.has(jaboOriginId)).toBe(false);
    expect(jaboNet.fareRules.some((f) => f.code === 'SMG-BRT-TEST')).toBe(false);
    expect(smgNet.fareRules.map((f) => f.code).sort()).toEqual(['SMG-BRT-TEST', 'SMG-MRT-TEST']);

    // Selective cache invalidation does not clear the other region
    expect(hasCachedNetwork('jabodetabek')).toBe(true);
    expect(hasCachedNetwork('semarang_fixture')).toBe(true);

    invalidateNetworkCache('semarang_fixture');
    expect(hasCachedNetwork('semarang_fixture')).toBe(false);
    expect(hasCachedNetwork('jabodetabek')).toBe(true);

    await getNetwork('semarang_fixture');
    invalidateNetworkCache('jabodetabek');
    expect(hasCachedNetwork('jabodetabek')).toBe(false);
    expect(hasCachedNetwork('semarang_fixture')).toBe(true);

    // Planning in semarang_fixture while jabodetabek is invalidated uses warm semarang_fixture cache without reloading jabodetabek
    const cheapestRes = await planRoutes(smgStopAId, smgStopCId, {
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
      `/api/routes/plan?from=${smgStopAId}&to=${smgStopCId}&sort=fastest&depart_at=${DAYTIME_DEPART}`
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
