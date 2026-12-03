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

  it('integrates KRL distance fare across two KRL lines without double base fare, increments transfer_count, and flags fare_estimated for PostGIS distances', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'B26', name: 'Bogor', mode: 'krl', latitude: -6.59, longitude: 106.79, metadata: {} },
          { id: 2, code: 'B09', name: 'Manggarai', mode: 'krl', latitude: -6.21, longitude: 106.85, metadata: {} },
          { id: 3, code: 'C21', name: 'Bekasi', mode: 'krl', latitude: -6.24, longitude: 107.0, metadata: { distance_source: 'postgis_estimated' } },
          { id: 4, code: 'B10', name: 'Tebet', mode: 'krl', latitude: -6.22, longitude: 106.86, metadata: {} },
          { id: 5, code: 'C12', name: 'Sudirman', mode: 'krl', latitude: -6.20, longitude: 106.82, metadata: { distance_source: 'postgis_estimated' } },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: 10, code: 'B', name: 'Bogor Line', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 10, avg_stop_minutes: 3 },
          { id: 20, code: 'C', name: 'Cikarang Line', mode: 'krl', color_hex: '#0084D6', avg_headway_minutes: 15, avg_stop_minutes: 3 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 4, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 41.8, est_minutes_from_prev: 45 },
          { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 2.6, est_minutes_from_prev: 3 },
          { route_id: 20, stop_id: 2, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 20, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 17.0, est_minutes_from_prev: 24 },
          { route_id: 20, stop_id: 2, direction_id: 1, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 20, stop_id: 5, direction_id: 1, stop_sequence: 2, distance_from_prev_km: 3.0, est_minutes_from_prev: 3 },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          { code: 'KRL-REG', mode: 'krl', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 25, step_fare_idr: 1000, step_distance_km: 10, max_fare_idr: 8000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      });

    // Long transfer: 44.4 km + 17.0 km = 61.4 km -> Rp7.000 (not Rp5.000 + Rp3.000 = Rp8.000)
    const longRes = await planRoutes(1, 3);
    const longRoute = longRes.routes[0];
    expect(longRoute.legs).toHaveLength(2);
    expect(longRoute.transfer_count).toBe(1);
    expect(longRoute.total_est_fare_idr).toBe(7000);
    expect(longRoute.legs[0].est_fare_idr).toBe(5000);
    expect(longRoute.legs[1].est_fare_idr).toBe(2000);
    expect(longRoute.fare_estimated).toBe(true);

    // Short transfer: 2.6 km + 3.0 km = 5.6 km -> Rp3.000 (not Rp6.000)
    const shortRes = await planRoutes(4, 5);
    const shortRoute = shortRes.routes[0];
    expect(shortRoute.legs).toHaveLength(2);
    expect(shortRoute.transfer_count).toBe(1);
    expect(shortRoute.total_est_fare_idr).toBe(3000);
    expect(shortRoute.legs[0].est_fare_idr).toBe(3000);
    expect(shortRoute.legs[1].est_fare_idr).toBe(0);
    expect(shortRoute.fare_estimated).toBe(true);

    // Pure Bogor Line leg (no PostGIS-estimated stops): fare_estimated stays false
    const bogorOnly = await planRoutes(1, 2);
    expect(bogorOnly.routes[0].fare_estimated).toBe(false);
    expect(bogorOnly.routes[0].transfer_count).toBe(0);
    expect(bogorOnly.routes[0].total_est_fare_idr).toBe(5000);
  });

  it('charges KA Bandara Soekarno-Hatta (route code A) separately from KRL-REG distance integration', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'B26', name: 'Bogor', mode: 'krl', latitude: -6.59, longitude: 106.79, metadata: {} },
          { id: 2, code: 'B09', name: 'Manggarai', mode: 'krl', latitude: -6.21, longitude: 106.85, metadata: {} },
          { id: 3, code: 'T09', name: 'Batu Ceper', mode: 'krl', latitude: -6.17, longitude: 106.66, metadata: {} },
          { id: 4, code: 'A05', name: 'Bandara Soekarno-Hatta', mode: 'krl', latitude: -6.13, longitude: 106.65, metadata: { distance_source: 'postgis_estimated' } },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: 10, code: 'B', name: 'Bogor Line', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 10, avg_stop_minutes: 3 },
          { id: 30, code: 'A', name: 'KA Bandara Soekarno-Hatta', mode: 'krl', color_hex: '#2D2A70', avg_headway_minutes: 30, avg_stop_minutes: 9 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 44.4, est_minutes_from_prev: 48 },
          { route_id: 30, stop_id: 2, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 30, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 24.2, est_minutes_from_prev: 37 },
          { route_id: 30, stop_id: 4, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 5.1, est_minutes_from_prev: 11 },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          { code: 'KRL-REG', mode: 'krl', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 25, step_fare_idr: 1000, step_distance_km: 10, max_fare_idr: 8000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      });

    // Bogor -> SHIA: KRL B Rp5.000 + KA Bandara A Rp70.000 = Rp75.000 (not merged into KRL-REG)
    const bogorToAir = await planRoutes(1, 4);
    const best = bogorToAir.routes[0];
    expect(best.legs.map((l) => l.route_code)).toEqual(['B', 'A']);
    expect(best.legs[0].est_fare_idr).toBe(5000);
    expect(best.legs[1].est_fare_idr).toBe(70000);
    expect(best.total_est_fare_idr).toBe(75000);
    expect(best.transfer_count).toBe(1);
    expect(best.fare_estimated).toBe(true);

    // Batu Ceper -> SHIA: partial airport fare Rp35.000
    const bprToAir = await planRoutes(3, 4);
    expect(bprToAir.routes[0].total_est_fare_idr).toBe(35000);
    expect(bprToAir.routes[0].fare_estimated).toBe(true);
  });
});
