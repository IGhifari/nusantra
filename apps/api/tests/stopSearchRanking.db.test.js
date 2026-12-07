import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const TEST_DB_URL = process.env.DATABASE_URL_TEST?.trim();
const describeDb = TEST_DB_URL ? describe : describe.skip;

describeDb('GET /api/stops server-side search ranking, filters, and limit bounds', () => {
  let pool;
  let app;

  const FIXTURE_PREFIX = 'test:stop-search:';

  async function cleanupFixtures() {
    if (!pool) return;
    await pool.query('DELETE FROM stops WHERE external_id LIKE $1', [`${FIXTURE_PREFIX}%`]);
  }

  beforeAll(async () => {
    assertTestDatabaseUrl(TEST_DB_URL);
    process.env.DATABASE_URL = TEST_DB_URL;
    process.env.RATE_LIMIT_GLOBAL_PER_MIN = '1000';
    process.env.RATE_LIMIT_PLAN_PER_MIN = '1000';

    vi.resetModules();

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const { createApp } = await import('../src/app.js');
    app = createApp({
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

    await pool.query(`
      INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
      VALUES
        ('test:stop-search:sub-jabo', 'SS01', 'Simpang Xyzkota Barat', 'transjakarta', 'jabodetabek', -6.201, 106.821, TRUE),
        ('test:stop-search:pref-bdg', 'SS02', 'Xyzkota Utara', 'mjt', 'bandung_raya', -6.911, 107.611, TRUE),
        ('test:stop-search:pref-jabo', 'SS03', 'Xyzkota Selatan', 'transjakarta', 'jabodetabek', -6.202, 106.822, TRUE),
        ('test:stop-search:exact-name', 'SS04', 'Xyzkota', 'ka_lokal', 'bandung_raya', -6.912, 107.612, TRUE),
        ('test:stop-search:exact-code', 'XYZK', 'Halte Kode Khusus', 'krl', 'jabodetabek', -6.203, 106.823, TRUE)
    `);
  });

  afterAll(async () => {
    await cleanupFixtures();
    if (pool) await pool.end();
  });

  it('ranks exact match above prefix match above substring match, and prioritizes active region order within the same tier', async () => {
    const jaboFirst = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&q=Xyzkota&limit=25'
    );
    expect(jaboFirst.status).toBe(200);
    expect(jaboFirst.body.stops.map((s) => s.external_id)).toEqual([
      'test:stop-search:exact-name',
      'test:stop-search:pref-jabo',
      'test:stop-search:pref-bdg',
      'test:stop-search:sub-jabo',
    ]);

    // Reversing regions puts bandung_raya prefix above jabodetabek prefix, while exact match still wins overall
    const bdgFirst = await request(app).get(
      '/api/stops?regions=bandung_raya,jabodetabek&q=Xyzkota&limit=25'
    );
    expect(bdgFirst.status).toBe(200);
    expect(bdgFirst.body.stops.map((s) => s.external_id)).toEqual([
      'test:stop-search:exact-name',
      'test:stop-search:pref-bdg',
      'test:stop-search:pref-jabo',
      'test:stop-search:sub-jabo',
    ]);
  });

  it('matches and ranks exact stop code above prefix/substring name matches (fixtures and real stops)', async () => {
    const codeRes = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&q=xyzk&limit=25'
    );
    expect(codeRes.status).toBe(200);
    expect(codeRes.body.stops[0].external_id).toBe('test:stop-search:exact-code');
    // For q='xyzk': exact code (tier 0) -> jabodetabek prefix (tier 1, active region) -> bandung_raya prefixes sorted by length -> substring (tier 2)
    expect(codeRes.body.stops.map((s) => s.external_id)).toEqual([
      'test:stop-search:exact-code',
      'test:stop-search:pref-jabo',
      'test:stop-search:exact-name',
      'test:stop-search:pref-bdg',
      'test:stop-search:sub-jabo',
    ]);

    // Real stop exact code match: BD -> Stasiun Bandung
    const bdRes = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&q=BD&limit=10'
    );
    expect(bdRes.status).toBe(200);
    expect(bdRes.body.stops.length).toBeGreaterThanOrEqual(1);
    expect(bdRes.body.stops[0].code).toBe('BD');

    // Real stop exact name match: Bogor -> Stasiun Bogor at top
    const bogorRes = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&q=Bogor&limit=10'
    );
    expect(bogorRes.status).toBe(200);
    expect(bogorRes.body.stops.length).toBeGreaterThanOrEqual(1);
    expect(bogorRes.body.stops[0].name.toLowerCase()).toBe('bogor');
  });

  it('combines regions, mode, q, and limit deterministically and escapes LIKE wildcards safely', async () => {
    const modeFiltered = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&mode=mjt&q=Xyzkota&limit=25'
    );
    expect(modeFiltered.status).toBe(200);
    expect(modeFiltered.body.stops.map((s) => s.external_id)).toEqual([
      'test:stop-search:pref-bdg',
    ]);

    const limited = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&q=Xyzkota&limit=2'
    );
    expect(limited.status).toBe(200);
    expect(limited.body.count).toBe(2);
    expect(limited.body.stops.map((s) => s.external_id)).toEqual([
      'test:stop-search:exact-name',
      'test:stop-search:pref-jabo',
    ]);

    // Wildcard characters % and _ must be treated as literals, not match-all patterns
    const pctRes = await request(app).get('/api/stops?region=jabodetabek&q=%25&limit=50');
    expect(pctRes.status).toBe(200);
    expect(pctRes.body.count).toBe(0);

    const underscoreRes = await request(app).get('/api/stops?region=jabodetabek&q=_&limit=50');
    expect(underscoreRes.status).toBe(200);
    expect(underscoreRes.body.count).toBe(0);
  });

  it('supports limit up to 3000 while keeping default contract backward-compatible', async () => {
    const defaultRes = await request(app).get('/api/stops');
    expect(defaultRes.status).toBe(200);
    expect(defaultRes.body.count).toBe(100);
    expect(defaultRes.body.stops.every((s) => s.region_code === 'jabodetabek')).toBe(true);

    const highLimitRes = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&limit=3000'
    );
    expect(highLimitRes.status).toBe(200);
    expect(highLimitRes.body.count).toBeGreaterThanOrEqual(1735);

    const clampedRes = await request(app).get(
      '/api/stops?regions=jabodetabek,bandung_raya&limit=9999'
    );
    expect(clampedRes.status).toBe(200);
    expect(clampedRes.body.count).toBe(highLimitRes.body.count);
  });
});
