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

  it('sets public Cache-Control header on GET /api/routes/shapes and preserves response contract', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [makeShapeRow(10)] });
    const app = createApp();
    const res = await request(app).get('/api/routes/shapes');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.body).toEqual({ shapes: [makeShapeRow(10)] });
  });
});
