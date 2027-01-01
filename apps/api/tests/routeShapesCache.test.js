import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const mockQuery = vi.fn();

vi.mock('../src/config/db.js', () => ({
  pool: { query: mockQuery },
}));

const {
  listRouteShapes,
  invalidateRouteShapesCache,
  getRouteShapesCacheStats,
  ROUTE_SHAPES_CACHE_TTL_MS,
  MAX_ROUTE_SHAPES_CACHE_ENTRIES,
} = await import('../src/services/routeShapes.service.js');

const { createApp } = await import('../src/app.js');

function makeShapeRow(routeId) {
  return {
    route_id: routeId,
    route_code: `R${routeId}`,
    mode: 'krl',
    color_hex: '#D62828',
    direction_id: 0,
    source_type: 'osm',
    source_ref: `rel:${routeId}`,
    geometry: { type: 'LineString', coordinates: [[106.8, -6.2], [106.82, -6.18]] },
    stop_points: [[-6.2, 106.8], [-6.18, 106.82]],
  };
}

describe('Phase 14.4: Route shapes bounded TTL cache', () => {
  beforeEach(() => {
    mockQuery.mockReset();
    invalidateRouteShapesCache();
  });

  it('queries PostgreSQL once on cold miss and reuses cache within 5-minute TTL', async () => {
    let fakeNow = 1_000_000;
    const now = () => fakeNow;
    mockQuery.mockResolvedValue({ rows: [makeShapeRow(1)] });

    const first = await listRouteShapes(null, { now });
    const second = await listRouteShapes(null, { now });

    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);

    // Advance past 5-minute TTL -> refreshes from DB
    fakeNow += ROUTE_SHAPES_CACHE_TTL_MS + 1;
    mockQuery.mockResolvedValue({ rows: [makeShapeRow(1), makeShapeRow(2)] });
    const refreshed = await listRouteShapes(null, { now });

    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(refreshed).toHaveLength(2);
  });

  it('deduplicates concurrent cache misses per cache key', async () => {
    let resolveDb;
    mockQuery.mockReturnValue(
      new Promise((resolve) => {
        resolveDb = resolve;
      })
    );

    const p1 = listRouteShapes(null);
    const p2 = listRouteShapes(null);
    const p3 = listRouteShapes(null);

    expect(mockQuery).toHaveBeenCalledTimes(1);
    resolveDb({ rows: [makeShapeRow(7)] });

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1).toHaveLength(1);
    expect(r2).toEqual(r1);
    expect(r3).toEqual(r1);
  });

  it('does not cache failed queries and releases in-flight state for subsequent retries', async () => {
    mockQuery.mockRejectedValueOnce(new Error('db timeout'));
    await expect(listRouteShapes(null)).rejects.toThrow('db timeout');

    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(3)] });
    const recovered = await listRouteShapes(null);
    expect(recovered).toHaveLength(1);
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('isolates cache keys by routeId and enforces bounded maxEntries capacity', async () => {
    for (let id = 1; id <= MAX_ROUTE_SHAPES_CACHE_ENTRIES + 5; id++) {
      mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(id)] });
      await listRouteShapes(id);
    }

    const stats = getRouteShapesCacheStats();
    expect(stats.entries).toBeLessThanOrEqual(MAX_ROUTE_SHAPES_CACHE_ENTRIES);
  });

  it('does not repopulate cache if invalidated while a DB query is in flight', async () => {
    let resolveDb;
    mockQuery.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDb = resolve;
      })
    );

    const pending = listRouteShapes(null);
    invalidateRouteShapesCache();
    resolveDb({ rows: [makeShapeRow(99)] });

    const result = await pending;
    expect(result).toHaveLength(1);
    expect(getRouteShapesCacheStats().entries).toBe(0);

    // Next call must query DB again rather than reading pre-invalidation data
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(100)] });
    const fresh = await listRouteShapes(null);
    expect(fresh[0].route_id).toBe(100);
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('sets public Cache-Control, ETag, and Vary headers on GET /api/routes/shapes and preserves response contract', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(10)] });
    const app = createApp();
    const res = await request(app).get('/api/routes/shapes');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.headers.etag).toMatch(/^W\/"[a-f0-9]{16}"$/);
    expect(res.headers.vary).toMatch(/Accept-Encoding/i);
    expect(res.body).toEqual({ shapes: [makeShapeRow(10)] });
  });

  it('returns 304 Not Modified with empty body when If-None-Match matches ETag and invalidates on geometry change', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(10)] });
    const app = createApp();
    const first = await request(app).get('/api/routes/shapes');
    expect(first.status).toBe(200);
    const etag1 = first.headers.etag;

    const notModified = await request(app)
      .get('/api/routes/shapes')
      .set('If-None-Match', etag1);
    expect(notModified.status).toBe(304);
    expect(notModified.text).toBe('');
    expect(mockQuery).toHaveBeenCalledTimes(1);

    // After cache invalidation + updated geometry -> ETag changes and 200 is returned
    invalidateRouteShapesCache();
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(10), makeShapeRow(11)] });
    const updated = await request(app)
      .get('/api/routes/shapes')
      .set('If-None-Match', etag1);
    expect(updated.status).toBe(200);
    expect(updated.headers.etag).not.toBe(etag1);
    expect(updated.body.shapes).toHaveLength(2);
  });

  it('negotiates Accept-Encoding strictly (gzip, gzip;q=0, identity, missing, quality weights) and validates If-None-Match variants', async () => {
    const manyShapes = Array.from({ length: 15 }, (_, idx) => makeShapeRow(idx + 1));
    mockQuery.mockResolvedValueOnce({ rows: manyShapes });
    const app = createApp();

    // Accept-Encoding: gzip -> compressed response
    const gzRes = await request(app)
      .get('/api/routes/shapes')
      .set('Accept-Encoding', 'gzip');
    expect(gzRes.status).toBe(200);
    expect(gzRes.headers['content-encoding']).toBe('gzip');
    expect(gzRes.headers['content-type']).toMatch(/application\/json/i);
    expect(gzRes.headers.vary).toMatch(/Accept-Encoding/i);
    expect(gzRes.body.shapes).toHaveLength(15);
    const etag = gzRes.headers.etag;

    // Accept-Encoding: gzip;q=0 -> MUST NOT compress
    const rejectGzip = await request(app)
      .get('/api/routes/shapes')
      .set('Accept-Encoding', 'gzip;q=0');
    expect(rejectGzip.status).toBe(200);
    expect(rejectGzip.headers['content-encoding']).toBeUndefined();
    expect(rejectGzip.body.shapes).toHaveLength(15);

    // Accept-Encoding: br, gzip;q=0.0 -> MUST NOT compress
    const rejectGzipMulti = await request(app)
      .get('/api/routes/shapes')
      .set('Accept-Encoding', 'br, gzip;q=0.0');
    expect(rejectGzipMulti.status).toBe(200);
    expect(rejectGzipMulti.headers['content-encoding']).toBeUndefined();

    // Accept-Encoding: identity -> uncompressed
    const identityRes = await request(app)
      .get('/api/routes/shapes')
      .set('Accept-Encoding', 'identity');
    expect(identityRes.status).toBe(200);
    expect(identityRes.headers['content-encoding']).toBeUndefined();

    // Missing Accept-Encoding -> uncompressed
    const missingEnc = await request(app)
      .get('/api/routes/shapes')
      .set('Accept-Encoding', '');
    expect(missingEnc.status).toBe(200);
    expect(missingEnc.headers['content-encoding']).toBeUndefined();

    // Multiple encodings with positive gzip quality weight -> compressed
    const weightedGzip = await request(app)
      .get('/api/routes/shapes')
      .set('Accept-Encoding', 'deflate;q=0.5, gzip;q=0.8');
    expect(weightedGzip.status).toBe(200);
    expect(weightedGzip.headers['content-encoding']).toBe('gzip');

    // If-None-Match: strong equivalent, multiple tags, wildcard *, and non-matching
    const strongTag = etag.replace(/^W\//, '');
    const weakMatch = await request(app).get('/api/routes/shapes').set('If-None-Match', strongTag);
    expect(weakMatch.status).toBe(304);
    expect(weakMatch.text).toBe('');

    const multiMatch = await request(app)
      .get('/api/routes/shapes')
      .set('If-None-Match', `W/"deadbeef00000000", ${etag}`);
    expect(multiMatch.status).toBe(304);
    expect(multiMatch.text).toBe('');

    const starMatch = await request(app).get('/api/routes/shapes').set('If-None-Match', '*');
    expect(starMatch.status).toBe(304);
    expect(starMatch.text).toBe('');

    const nonMatch = await request(app)
      .get('/api/routes/shapes')
      .set('If-None-Match', 'W/"0000000000000000"');
    expect(nonMatch.status).toBe(200);

    // All of the above served from warm cache (1 DB query total)
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('isolates national vs region-scoped caches, rejects malformed region, and does not cache empty nonexistent regions', async () => {
    const app = createApp();
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(1), makeShapeRow(2)] });
    const allRes = await request(app).get('/api/routes/shapes');
    expect(allRes.status).toBe(200);
    expect(allRes.body.shapes).toHaveLength(2);

    // Region-scoped query is isolated from national cache
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(42)] });
    const diyRes = await request(app).get('/api/routes/shapes?region=diy_solo');
    expect(diyRes.status).toBe(200);
    expect(diyRes.body.shapes).toHaveLength(1);
    expect(diyRes.body.shapes[0].route_id).toBe(42);
    expect(diyRes.headers.etag).not.toBe(allRes.headers.etag);

    // Nonexistent region returning 0 rows does NOT pollute cache
    const entriesBefore = getRouteShapesCacheStats().entries;
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const emptyRes = await request(app).get('/api/routes/shapes?region=nonexistent_region');
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.shapes).toEqual([]);
    expect(getRouteShapesCacheStats().entries).toBe(entriesBefore);

    // Malformed region query is rejected with HTTP 400 without hitting DB or cache
    const callsBefore = mockQuery.mock.calls.length;
    const badRes = await request(app).get('/api/routes/shapes?region=bad;DROP');
    expect(badRes.status).toBe(400);
    expect(mockQuery.mock.calls.length).toBe(callsBefore);
    expect(getRouteShapesCacheStats().entries).toBe(entriesBefore);
  });
});
