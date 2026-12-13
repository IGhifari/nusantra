import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDatabaseUrl ? describe : describe.skip;

const ALL_SUPPORTED_REGIONS = [
  'jabodetabek',
  'bandung_raya',
  'semarang_raya',
  'diy_solo',
  'surabaya_raya',
  'bali',
  'sumbagsel',
  'sumbar',
  'riau',
  'sumut',
  'aceh',
  'kalbar',
  'kalteng',
  'kaltim',
  'kalsel',
];

describeWithDb('Phase 14.2: Multi-region GET /api/stops/nearby (PostGIS)', () => {
  let pool;
  let createApp;
  let createRateLimiters;
  let app;
  const fixtureStopExternalIds = [
    'test:nearby:boundary:jkt',
    'test:nearby:boundary:bdg',
  ];

  beforeAll(async () => {
    assertTestDatabaseUrl(testDatabaseUrl);
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.NODE_ENV = 'test';
    vi.resetModules();

    ({ pool } = await import('../src/config/db.js'));
    ({ createApp } = await import('../src/app.js'));
    ({ createRateLimiters } = await import('../src/middleware/rateLimiters.js'));

    app = createApp({
      rateLimiters: createRateLimiters({
        global: { limit: 1000 },
      }),
    });

    // Clean any leftover fixture stops from interrupted runs
    await pool.query('DELETE FROM stops WHERE external_id = ANY($1::text[])', [
      fixtureStopExternalIds,
    ]);

    // Insert two temporary stops in different regions near a shared boundary point
    // Boundary query point: (-6.5000, 107.2000)
    // bandung_raya stop is closer (~111 m north), jabodetabek stop is farther (~333 m north)
    await pool.query(
      `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
       VALUES
         ($1, 'TBJ', 'Fixture Boundary JKT', 'krl', 'jabodetabek', -6.4970, 107.2000, TRUE),
         ($2, 'TBB', 'Fixture Boundary BDG', 'mjt', 'bandung_raya', -6.4990, 107.2000, TRUE)`,
      fixtureStopExternalIds
    );
  });

  afterAll(async () => {
    if (pool) {
      await pool.query('DELETE FROM stops WHERE external_id = ANY($1::text[])', [
        fixtureStopExternalIds,
      ]);
      await pool.end();
    }
  });

  it('preserves single-region backward compatibility (?region= and default jabodetabek)', async () => {
    const defaultRes = await request(app).get(
      '/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=3000&limit=5'
    );
    expect(defaultRes.status).toBe(200);
    expect(defaultRes.body.count).toBeGreaterThan(0);
    expect(defaultRes.body.count).toBeLessThanOrEqual(5);
    expect(defaultRes.body.stops.every((s) => s.region_code === 'jabodetabek')).toBe(true);

    const singleRes = await request(app).get(
      '/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=3000&limit=5&region=jabodetabek'
    );
    expect(singleRes.status).toBe(200);
    expect(singleRes.body.stops.map((s) => s.id)).toEqual(
      defaultRes.body.stops.map((s) => s.id)
    );
  });

  it('supports multiple valid regions and all 15 supported regions in a single request', async () => {
    const multiRes = await request(app).get(
      '/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=3000&limit=10&regions=jabodetabek,bandung_raya'
    );
    expect(multiRes.status).toBe(200);
    expect(multiRes.body.count).toBeGreaterThan(0);
    expect(multiRes.body.count).toBeLessThanOrEqual(10);

    const allRes = await request(app).get(
      `/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=3000&limit=20&regions=${ALL_SUPPORTED_REGIONS.join(',')}`
    );
    expect(allRes.status).toBe(200);
    expect(allRes.body.count).toBeGreaterThan(0);
    expect(allRes.body.count).toBeLessThanOrEqual(20);
    expect(allRes.body.stops[0]).toHaveProperty('distance_m');
    expect(allRes.body.stops[0]).toHaveProperty('live_status');

    // Verify nearest-first monotonic ordering
    for (let i = 1; i < allRes.body.stops.length; i++) {
      expect(allRes.body.stops[i].distance_m).toBeGreaterThanOrEqual(
        allRes.body.stops[i - 1].distance_m
      );
    }
  });

  it('deduplicates repeated region codes without duplicating stops', async () => {
    const res = await request(app).get(
      '/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=3000&limit=15&regions=jabodetabek,jabodetabek,bandung_raya,jabodetabek'
    );
    expect(res.status).toBe(200);
    const ids = res.body.stops.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('returns stops across regional boundaries sorted globally by PostGIS distance and enforces global limit', async () => {
    const bothRes = await request(app).get(
      '/api/stops/nearby?lat=-6.5000&lng=107.2000&radius=1000&limit=10&regions=jabodetabek,bandung_raya'
    );
    expect(bothRes.status).toBe(200);
    const names = bothRes.body.stops.map((s) => s.name);
    expect(names.slice(0, 2)).toEqual(['Fixture Boundary BDG', 'Fixture Boundary JKT']);
    expect(bothRes.body.stops[0].region_code).toBe('bandung_raya');
    expect(bothRes.body.stops[1].region_code).toBe('jabodetabek');
    expect(bothRes.body.stops[0].distance_m).toBeLessThan(bothRes.body.stops[1].distance_m);

    // Global limit=1 returns only the single closest stop across both regions
    const limitedRes = await request(app).get(
      '/api/stops/nearby?lat=-6.5000&lng=107.2000&radius=1000&limit=1&regions=jabodetabek,bandung_raya'
    );
    expect(limitedRes.status).toBe(200);
    expect(limitedRes.body.count).toBe(1);
    expect(limitedRes.body.stops[0].name).toBe('Fixture Boundary BDG');
  });

  it('rejects conflicting region + regions parameters with HTTP 400', async () => {
    const res = await request(app).get(
      '/api/stops/nearby?lat=-6.175392&lng=106.827153&region=jabodetabek&regions=jabodetabek,bandung_raya'
    );
    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
  });

  it('rejects invalid, unknown, SQL-injection, empty-comma, and excessive region parameters with HTTP 400', async () => {
    const badQueries = [
      '/api/stops/nearby?lat=-6.2&lng=106.8&regions=jabodetabek,INVALID!',
      '/api/stops/nearby?lat=-6.2&lng=106.8&regions=jabodetabek,unknown_city',
      '/api/stops/nearby?lat=-6.2&lng=106.8&regions=,,,',
      `/api/stops/nearby?lat=-6.2&lng=106.8&regions=${encodeURIComponent("jabodetabek';DROP TABLE stops;--")}`,
      `/api/stops/nearby?lat=-6.2&lng=106.8&regions=${Array.from({ length: 35 }, (_, i) => `region_${i}`).join(',')}`,
    ];

    for (const url of badQueries) {
      const res = await request(app).get(url);
      expect(res.status).toBe(400);
      expect(typeof res.body.error).toBe('string');
    }
  });

  it('validates coordinates and enforces radius and result-size limits', async () => {
    for (const url of [
      '/api/stops/nearby?lat=95&lng=106.8&regions=jabodetabek',
      '/api/stops/nearby?lat=-6.2&lng=200&regions=jabodetabek',
      '/api/stops/nearby?lat=abc&lng=106.8&regions=jabodetabek',
    ]) {
      const res = await request(app).get(url);
      expect(res.status).toBe(400);
    }

    // limit=999 must be clamped to <= 50
    const clampedRes = await request(app).get(
      `/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=10000&limit=999&regions=${ALL_SUPPORTED_REGIONS.join(',')}`
    );
    expect(clampedRes.status).toBe(200);
    expect(clampedRes.body.stops.length).toBeLessThanOrEqual(50);
  });

  it('returns empty list when no stops exist within radius', async () => {
    const res = await request(app).get(
      `/api/stops/nearby?lat=0&lng=120&radius=500&limit=10&regions=${ALL_SUPPORTED_REGIONS.join(',')}`
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: 0, stops: [] });
  });

  it('enforces existing global rate limit on multi-region nearby requests', async () => {
    const limitedApp = createApp({
      rateLimiters: createRateLimiters({
        global: { limit: 2, windowMs: 60_000 },
      }),
    });

    const url = `/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=2000&limit=5&regions=${ALL_SUPPORTED_REGIONS.join(',')}`;
    const r1 = await request(limitedApp).get(url);
    const r2 = await request(limitedApp).get(url);
    const r3 = await request(limitedApp).get(url);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
  });
});
