import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const isCi = Boolean(process.env.CI && process.env.CI !== '0' && process.env.CI.toLowerCase() !== 'false');

if (isCi && !dbUrl) {
  throw new Error('DATABASE_URL_TEST is required in CI for stopLoadingScalability.db.test.ts.');
}

const FIXTURE_REGION = 'scale_fixture';

(dbUrl ? describe : describe.skip)('Stop loading scalability, bbox filtering, and cursor pagination (ARCH-01)', () => {
  let pool: import('pg').Pool;
  let app: import('express').Express;
  let invalidateRegionCache: () => void;

  const cleanupFixture = async () => {
    await pool.query('DELETE FROM stops WHERE region_code = $1', [FIXTURE_REGION]);
    await pool.query('DELETE FROM regions WHERE code = $1', [FIXTURE_REGION]);
    invalidateRegionCache();
  };

  const seedSyntheticStops = async (targetCount: number) => {
    await pool.query(
      `INSERT INTO regions (code, name, island, center_lat, center_lng, default_zoom, status, timezone)
       VALUES ($1, 'Scale Fixture', 'Test', -6.2, 106.8, 11, 'beta', 'Asia/Jakarta')
       ON CONFLICT (code) DO NOTHING`,
      [FIXTURE_REGION]
    );
    await pool.query('DELETE FROM stops WHERE region_code = $1', [FIXTURE_REGION]);
    await pool.query(
      `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
       SELECT
         'scale_fixture:stop:' || g,
         'SF' || lpad(g::text, 5, '0'),
         'ScaleStop-' || lpad(g::text, 5, '0'),
         'transjakarta',
         $1,
         -6.5 + (g % 100) * 0.005,
         106.5 + ((g / 100) % 200) * 0.005,
         TRUE
       FROM generate_series(1, $2) AS g`,
      [FIXTURE_REGION, targetCount]
    );
    invalidateRegionCache();
  };

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const regionSvc = await import('../src/services/region.service.js');
    invalidateRegionCache = regionSvc.invalidateRegionCache ?? (() => {});
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    await cleanupFixture();
  });

  afterAll(async () => {
    if (pool) {
      await cleanupFixture();
      await pool.end();
    }
  });

  it('rejects malformed bbox, reversed lat bbox, invalid cursor, and cursor combined with search q', async () => {
    const badBbox1 = await request(app).get('/api/stops').query({ region: 'jabodetabek', bbox: '106.7,-6.3,106.9' });
    expect(badBbox1.status).toBe(400);

    const badBbox2 = await request(app).get('/api/stops').query({ region: 'jabodetabek', bbox: '106.7,-6.1,106.9,-6.3' });
    expect(badBbox2.status).toBe(400);

    const badBbox3 = await request(app).get('/api/stops').query({ region: 'jabodetabek', bbox: '200,-6.3,106.9,-6.1' });
    expect(badBbox3.status).toBe(400);

    const badCursor = await request(app).get('/api/stops').query({ region: 'jabodetabek', cursor: 'not-valid-cursor!' });
    expect(badCursor.status).toBe(400);

    const validPage = await request(app).get('/api/stops').query({ region: 'jabodetabek', limit: 2 });
    expect(validPage.status).toBe(200);
    expect(validPage.body.next_cursor).toBeTruthy();

    const cursorWithQ = await request(app)
      .get('/api/stops')
      .query({ region: 'jabodetabek', q: 'Manggarai', cursor: validPage.body.next_cursor });
    expect(cursorWithQ.status).toBe(400);
  });

  it('handles 5,000 and 5,001 synthetic stops with exact completeness metadata and zero duplicates/missing', async () => {
    await seedSyntheticStops(5000);
    const res5000 = await request(app).get('/api/stops').query({ region: FIXTURE_REGION, limit: 5000 });
    expect(res5000.status).toBe(200);
    expect(res5000.body).toMatchObject({
      count: 5000,
      total_count: 5000,
      has_more: false,
      truncated: false,
      next_cursor: null,
    });

    await seedSyntheticStops(5001);
    const page1 = await request(app).get('/api/stops').query({ region: FIXTURE_REGION, limit: 5000 });
    expect(page1.status).toBe(200);
    expect(page1.body).toMatchObject({
      count: 5000,
      total_count: 5001,
      has_more: true,
      truncated: true,
    });
    expect(typeof page1.body.next_cursor).toBe('string');

    const page2 = await request(app)
      .get('/api/stops')
      .query({ region: FIXTURE_REGION, limit: 5000, cursor: page1.body.next_cursor });
    expect(page2.status).toBe(200);
    expect(page2.body).toMatchObject({
      count: 1,
      total_count: 5001,
      has_more: false,
      truncated: false,
      next_cursor: null,
    });

    const allIds = new Set([...page1.body.stops, ...page2.body.stops].map((s: { id: string }) => String(s.id)));
    expect(allIds.size).toBe(5001);
  });

  it('traverses 10,000 stops without gaps and locates stops beyond initial 5,000 via global search', async () => {
    await seedSyntheticStops(10000);
    const p1 = await request(app).get('/api/stops').query({ region: FIXTURE_REGION, limit: 5000 });
    expect(p1.status).toBe(200);
    expect(p1.body).toMatchObject({ count: 5000, total_count: 10000, has_more: true, truncated: true });

    const p2 = await request(app)
      .get('/api/stops')
      .query({ region: FIXTURE_REGION, limit: 5000, cursor: p1.body.next_cursor });
    expect(p2.status).toBe(200);
    expect(p2.body).toMatchObject({ count: 5000, total_count: 10000, has_more: false, truncated: false, next_cursor: null });

    const ids = new Set([...p1.body.stops, ...p2.body.stops].map((s: { id: string }) => String(s.id)));
    expect(ids.size).toBe(10000);

    const search = await request(app).get('/api/stops').query({ region: FIXTURE_REGION, q: 'ScaleStop-09999', limit: 10 });
    expect(search.status).toBe(200);
    expect(search.body.count).toBe(1);
    expect(search.body.stops[0].name).toBe('ScaleStop-09999');
  });

  it('traverses all 20,000 stops across 4 pages without gaps, handles dense >5,000 bbox, antimeridian matching both sides, and enforces MAX_REGIONS_PARAM=30', async () => {
    await seedSyntheticStops(20000);

    // Traverse all 4 pages of 5,000 stops
    const seenIds = new Set<string>();
    let cursor: string | null = null;
    let pages = 0;
    do {
      const q: Record<string, string | number> = { region: FIXTURE_REGION, limit: 5000 };
      if (cursor) q.cursor = cursor;
      const res = await request(app).get('/api/stops').query(q);
      expect(res.status).toBe(200);
      expect(res.body.total_count).toBe(20000);
      for (const s of res.body.stops) seenIds.add(String(s.id));
      cursor = res.body.next_cursor;
      pages += 1;
      if (pages < 4) {
        expect(res.body.has_more).toBe(true);
        expect(res.body.truncated).toBe(true);
        expect(cursor).toBeTruthy();
      } else {
        expect(res.body.has_more).toBe(false);
        expect(res.body.truncated).toBe(false);
        expect(cursor).toBeNull();
      }
    } while (cursor);
    expect(pages).toBe(4);
    expect(seenIds.size).toBe(20000);

    // Dense viewport (> 5,000 stops inside bbox) explicitly reports truncation
    const denseBox = await request(app)
      .get('/api/stops')
      .query({ region: FIXTURE_REGION, bbox: '106.40,-6.60,107.60,-5.90', limit: 5000 });
    expect(denseBox.status).toBe(200);
    expect(denseBox.body.count).toBe(5000);
    expect(denseBox.body.total_count).toBe(20000);
    expect(denseBox.body.has_more).toBe(true);
    expect(denseBox.body.truncated).toBe(true);
    expect(denseBox.body.next_cursor).toBeTruthy();

    // Smaller viewport returns bounded non-truncated subset
    const box = await request(app)
      .get('/api/stops')
      .query({ region: FIXTURE_REGION, bbox: '106.50,-6.50,106.60,-6.40', limit: 5000 });
    expect(box.status).toBe(200);
    expect(box.body.count).toBeGreaterThan(0);
    expect(box.body.count).toBeLessThan(5000);
    expect(box.body.total_count).toBe(box.body.count);
    expect(box.body.has_more).toBe(false);
    expect(box.body.truncated).toBe(false);

    // Antimeridian split with actual stops on BOTH sides (+179.5 and -179.5)
    await pool.query(
      `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active) VALUES
       ('scale_fixture:anti:west', 'ANTIW', 'Antimeridian West', 'transjakarta', $1, 0.5, 179.5, TRUE),
       ('scale_fixture:anti:east', 'ANTIE', 'Antimeridian East', 'transjakarta', $1, 0.5, -179.5, TRUE)`,
      [FIXTURE_REGION]
    );
    const anti = await request(app)
      .get('/api/stops')
      .query({ region: FIXTURE_REGION, bbox: '179,-1,-179,1', limit: 100 });
    expect(anti.status).toBe(200);
    expect(anti.body.count).toBe(2);
    expect(anti.body.total_count).toBe(2);
    expect(anti.body.stops.map((s: { code: string }) => s.code).sort()).toEqual(['ANTIE', 'ANTIW']);

    // MAX_REGIONS_PARAM=30 explicitly rejects >30 regions instead of silently omitting
    const tooManyRegions = Array.from({ length: 31 }, (_, i) => `region_${i + 1}`).join(',');
    const rej = await request(app).get('/api/stops').query({ regions: tooManyRegions, limit: 10 });
    expect(rej.status).toBe(400);
  });
});
