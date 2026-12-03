import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MinHeap } from '../src/utils/minHeap.js';

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    on: vi.fn(),
  },
}));

import { pool } from '../src/config/db.js';
import { planRoutes, invalidateNetworkCache } from '../src/services/routing.js';

function mockMinimalNetworkDb() {
  pool.query
    .mockResolvedValueOnce({
      rows: [
        { id: 1, code: 'S1', name: 'Stop A', mode: 'krl', latitude: -6.1, longitude: 106.8, metadata: {} },
        { id: 2, code: 'S2', name: 'Stop B', mode: 'krl', latitude: -6.2, longitude: 106.8, metadata: {} },
      ],
    })
    .mockResolvedValueOnce({
      rows: [
        { id: 10, code: 'B', name: 'Bogor Line', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 10, avg_stop_minutes: 3 },
      ],
    })
    .mockResolvedValueOnce({
      rows: [
        { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 5, est_minutes_from_prev: 4 },
      ],
    })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({
      rows: [
        { code: 'KRL-REG', mode: 'krl', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 25, step_fare_idr: 1000, step_distance_km: 10, max_fare_idr: null, valid_from: '2020-01-01', valid_to: null, is_active: true },
      ],
    });
}

describe('Group F: MinHeap & routing network cache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateNetworkCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pops items in ascending order with deterministic tie-breaking', () => {
    const heap = new MinHeap((a, b) => a.cost - b.cost || a.seq - b.seq);
    heap.push({ cost: 10, seq: 1, id: 'a' });
    heap.push({ cost: 5, seq: 2, id: 'b' });
    heap.push({ cost: 5, seq: 3, id: 'c' });
    heap.push({ cost: 1, seq: 4, id: 'd' });
    heap.push({ cost: 8, seq: 5, id: 'e' });

    expect(heap.size).toBe(5);
    const popped = [];
    while (heap.size > 0) popped.push(heap.pop().id);
    expect(popped).toEqual(['d', 'b', 'c', 'e', 'a']);
    expect(heap.pop()).toBeUndefined();
  });

  it('caches network data for 5 minutes and reloads after invalidation or TTL expiry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    mockMinimalNetworkDb();
    const r1 = await planRoutes(1, 2);
    expect(r1.routes).toHaveLength(1);
    expect(pool.query).toHaveBeenCalledTimes(5);

    // Second call within TTL uses cache (no new DB queries)
    const r2 = await planRoutes(1, 2);
    expect(r2.routes).toHaveLength(1);
    expect(pool.query).toHaveBeenCalledTimes(5);

    // Manual invalidation triggers reload
    invalidateNetworkCache();
    mockMinimalNetworkDb();
    await planRoutes(1, 2);
    expect(pool.query).toHaveBeenCalledTimes(10);

    // Advance beyond 5 min TTL -> reloads automatically
    vi.advanceTimersByTime(5 * 60 * 1000 + 1000);
    mockMinimalNetworkDb();
    await planRoutes(1, 2);
    expect(pool.query).toHaveBeenCalledTimes(15);
  });
});
