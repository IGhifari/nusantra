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
    })
    .mockResolvedValueOnce({ rows: [] });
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
    expect(pool.query).toHaveBeenCalledTimes(6);

    // Second call within TTL uses cache (no new DB queries)
    const r2 = await planRoutes(1, 2);
    expect(r2.routes).toHaveLength(1);
    expect(pool.query).toHaveBeenCalledTimes(6);

    // Manual invalidation triggers reload
    invalidateNetworkCache();
    mockMinimalNetworkDb();
    await planRoutes(1, 2);
    expect(pool.query).toHaveBeenCalledTimes(12);

    // Advance beyond 5 min TTL -> reloads automatically
    vi.advanceTimersByTime(5 * 60 * 1000 + 1000);
    mockMinimalNetworkDb();
    await planRoutes(1, 2);
    expect(pool.query).toHaveBeenCalledTimes(18);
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
      })
      .mockResolvedValueOnce({ rows: [] });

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
      })
      .mockResolvedValueOnce({ rows: [] });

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

  it('integrates LRT Jabodebek Cibubur + Bekasi at Cawang while charging MRT separately', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'M01', name: 'Lebak Bulus Grab', mode: 'mrt', latitude: -6.289, longitude: 106.775, metadata: {} },
          { id: 2, code: 'M12', name: 'Dukuh Atas BNI', mode: 'mrt', latitude: -6.201, longitude: 106.823, metadata: {} },
          { id: 3, code: 'JB01', name: 'LRT Dukuh Atas', mode: 'lrt', latitude: -6.205, longitude: 106.826, metadata: { operator: 'lrt_jabodebek', distance_source: 'postgis_estimated' } },
          { id: 4, code: 'JB08', name: 'LRT Cawang', mode: 'lrt', latitude: -6.246, longitude: 106.872, metadata: { operator: 'lrt_jabodebek', distance_source: 'postgis_estimated' } },
          { id: 5, code: 'CB12', name: 'LRT Harjamukti', mode: 'lrt', latitude: -6.374, longitude: 106.896, metadata: { operator: 'lrt_jabodebek', distance_source: 'postgis_estimated' } },
          { id: 6, code: 'BK14', name: 'LRT Jatimulya', mode: 'lrt', latitude: -6.264, longitude: 107.021, metadata: { operator: 'lrt_jabodebek', distance_source: 'postgis_estimated' } },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { id: 10, code: 'M', name: 'MRT Jakarta', mode: 'mrt', color_hex: '#0D9488', avg_headway_minutes: 7.5, avg_stop_minutes: 2.5 },
          { id: 20, code: 'CB', name: 'LRT Cibubur', mode: 'lrt', color_hex: '#EA580C', avg_headway_minutes: 10, avg_stop_minutes: 3.5 },
          { id: 21, code: 'BK', name: 'LRT Bekasi', mode: 'lrt', color_hex: '#7C3AED', avg_headway_minutes: 10, avg_stop_minutes: 3.3 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 13.3, est_minutes_from_prev: 27.5 },
          { route_id: 20, stop_id: 5, direction_id: 1, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 20, stop_id: 4, direction_id: 1, stop_sequence: 2, distance_from_prev_km: 14.3, est_minutes_from_prev: 21 },
          { route_id: 21, stop_id: 3, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 21, stop_id: 4, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 8.3, est_minutes_from_prev: 18 },
          { route_id: 21, stop_id: 6, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 16.9, est_minutes_from_prev: 25 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { from_stop_id: 2, to_stop_id: 3, walk_distance_m: 535, walk_minutes: 7.0, is_bidirectional: true, notes: 'JPM Dukuh Atas' },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { code: 'MRT-REG', mode: 'mrt', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 1, step_fare_idr: 1000, step_distance_km: 1.2, max_fare_idr: 14000, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'LRT-JB-PEAK', mode: 'lrt', scheme: 'distance', base_fare_idr: 5000, base_distance_km: 1, step_fare_idr: 700, step_distance_km: 1, max_fare_idr: 20000, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'LRT-JB-OFFPEAK', mode: 'lrt', scheme: 'distance', base_fare_idr: 5000, base_distance_km: 1, step_fare_idr: 700, step_distance_km: 1, max_fare_idr: 10000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    // Harjamukti -> Jatimulya via Cawang: single integrated LRT Jabodebek fare (capped at 10000 off-peak or 20000 peak, never double-charged)
    const cibToBks = await planRoutes(5, 6);
    const lrtBest = cibToBks.routes[0];
    expect(lrtBest.legs.map((l) => l.route_code)).toEqual(['CB', 'BK']);
    expect(lrtBest.transfer_count).toBe(1);
    expect([10000, 20000]).toContain(lrtBest.total_est_fare_idr);
    expect(lrtBest.fare_estimated).toBe(true);

    // Lebak Bulus (M01) -> Dukuh Atas BNI (M12) -> LRT Jatimulya: MRT Rp14.000 + separate LRT fare
    const mrtToLrt = await planRoutes(1, 6);
    const multi = mrtToLrt.routes[0];
    expect(multi.legs.filter((l) => l.type === 'ride').map((l) => l.route_code)).toEqual(['M', 'BK']);
    expect(multi.legs[0].est_fare_idr).toBe(14000);
    expect([24000, 34000]).toContain(multi.total_est_fare_idr);
  });

  it('supports optional modes filtering and cheapest / fewest_transfers sorting', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'S1', name: 'Start', mode: 'krl', latitude: -6.2, longitude: 106.8, metadata: {} },
          { id: 2, code: 'S2', name: 'Mid', mode: 'krl', latitude: -6.21, longitude: 106.81, metadata: {} },
          { id: 3, code: 'S3', name: 'End', mode: 'krl', latitude: -6.22, longitude: 106.82, metadata: {} },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          // Fast expensive airport rail (10 min, 1 leg, Rp10.000..70.000)
          { id: 10, code: 'A', name: 'KA Bandara', mode: 'krl', color_hex: '#2D2A70', avg_headway_minutes: 6, avg_stop_minutes: 5 },
          // Slower direct TJ bus (25 min, 0 transfer, Rp3.500)
          { id: 20, code: '1', name: 'TJ Koridor 1', mode: 'transjakarta', color_hex: '#0055A5', avg_headway_minutes: 10, avg_stop_minutes: 20 },
          // Medium MRT 2-leg via Mid (14 min, 1 transfer, Rp3.000+Rp3.000)
          { id: 30, code: 'M', name: 'MRT', mode: 'mrt', color_hex: '#0F766E', avg_headway_minutes: 6, avg_stop_minutes: 4 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 10, est_minutes_from_prev: 7 },
          { route_id: 20, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 20, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 10, est_minutes_from_prev: 20 },
          { route_id: 30, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 30, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 4, est_minutes_from_prev: 5 },
          { route_id: 30, stop_id: 3, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 4, est_minutes_from_prev: 5 },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          { code: 'TJ-REG', mode: 'transjakarta', scheme: 'flat', base_fare_idr: 3500, base_distance_km: null, step_fare_idr: 0, step_distance_km: null, max_fare_idr: 3500, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'MRT-REG', mode: 'mrt', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 1, step_fare_idr: 1000, step_distance_km: 1.2, max_fare_idr: 14000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    // Fastest: KA Bandara (10 min, Rp35.000)
    const fastest = await planRoutes(1, 3, { sort: 'fastest' });
    expect(fastest.routes[0].legs[0].route_code).toBe('A');

    // Cheapest: TJ Koridor 1 (Rp3.500)
    const cheapest = await planRoutes(1, 3, { sort: 'cheapest' });
    expect(cheapest.routes[0].legs[0].route_code).toBe('1');
    expect(cheapest.routes[0].total_est_fare_idr).toBe(3500);

    // Filter modes=['mrt']: only MRT route returned
    const mrtOnly = await planRoutes(1, 3, { modes: ['mrt'] });
    expect(mrtOnly.routes).toHaveLength(1);
    expect(mrtOnly.routes[0].legs[0].mode).toBe('mrt');
  });

  it('uses effective JakLingko integrated fare when sorting by cheapest and separates KRL on mixed routes', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [
          { id: 1, code: 'S1', name: 'Start Hub', mode: 'transjakarta', latitude: -6.18, longitude: 106.82, metadata: {} },
          { id: 2, code: 'M06', name: 'Blok M BCA', mode: 'mrt', latitude: -6.244, longitude: 106.798, metadata: {} },
          { id: 3, code: 'M01', name: 'Lebak Bulus Grab', mode: 'mrt', latitude: -6.289, longitude: 106.775, metadata: {} },
          { id: 4, code: 'S4', name: 'Bogor Origin', mode: 'krl', latitude: -6.59, longitude: 106.79, metadata: {} },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          // Alternative A: Direct LRT Jabodebek BK (fast, non-eligible, Rp10.000 off-peak / Rp20.000 peak)
          { id: 10, code: 'BK', name: 'LRT Bekasi', mode: 'lrt', color_hex: '#6D28D9', avg_headway_minutes: 6, avg_stop_minutes: 5 },
          // Alternative B: TJ BRT 1 (Rp3.500, 4 km) + MRT M06->M01 (Rp8.000, 6 km) -> normal Rp11.500, JakLingko Rp5.000!
          { id: 20, code: '1', name: 'TJ Koridor 1', mode: 'transjakarta', color_hex: '#0055A5', avg_headway_minutes: 8, avg_stop_minutes: 10 },
          { id: 30, code: 'M', name: 'MRT Jakarta', mode: 'mrt', color_hex: '#0F766E', avg_headway_minutes: 6, avg_stop_minutes: 10 },
          // Feeder KRL leg for mixed route test: 4 -> 1 (Rp3.000)
          { id: 40, code: 'B', name: 'KRL Bogor Line', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 10, avg_stop_minutes: 15 },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 10, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 15, est_minutes_from_prev: 10 },
          { route_id: 20, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 20, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 4, est_minutes_from_prev: 12 },
          { route_id: 30, stop_id: 2, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 30, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 6, est_minutes_from_prev: 12 },
          { route_id: 40, stop_id: 4, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
          { route_id: 40, stop_id: 1, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 10, est_minutes_from_prev: 15 },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          { code: 'KRL-REG', mode: 'krl', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 25, step_fare_idr: 1000, step_distance_km: 10, max_fare_idr: 8000, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'TJ-REG', mode: 'transjakarta', scheme: 'flat', base_fare_idr: 3500, base_distance_km: null, step_fare_idr: 0, step_distance_km: null, max_fare_idr: 3500, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'MRT-REG', mode: 'mrt', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 1, step_fare_idr: 1000, step_distance_km: 1.2, max_fare_idr: 14000, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'LRT-JB-PEAK', mode: 'lrt', scheme: 'distance', base_fare_idr: 5000, base_distance_km: 1, step_fare_idr: 700, step_distance_km: 1, max_fare_idr: 20000, valid_from: '2020-01-01', valid_to: null, is_active: true },
          { code: 'LRT-JB-OFFPEAK', mode: 'lrt', scheme: 'distance', base_fare_idr: 5000, base_distance_km: 1, step_fare_idr: 700, step_distance_km: 1, max_fare_idr: 10000, valid_from: '2020-01-01', valid_to: null, is_active: true },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    // Without JakLingko, TJ+MRT would cost Rp11.500 (> LRT off-peak Rp10.000).
    // With JakLingko, TJ+MRT effective fare = 2500 + 10*250 = Rp5.000 -> wins sort=cheapest!
    const cheapestRes = await planRoutes(1, 3, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
    });
    const best = cheapestRes.routes[0];
    expect(best.jaklingko.applied).toBe(true);
    expect(best.normal_est_fare_idr).toBe(11500);
    expect(best.total_est_fare_idr).toBe(5000);
    expect(best.jaklingko.savings_idr).toBe(6500);
    expect(best.legs.map((l) => l.route_code)).toEqual(['1', 'M']);

    // Mixed KRL (Rp3.000) + TJ BRT + MRT (JakLingko Rp5.000) = Rp8.000 effective vs Rp14.500 normal
    const mixedRes = await planRoutes(4, 3, {
      modes: ['krl', 'transjakarta', 'mrt'],
      departAt: '2026-12-07T12:00:00+07:00',
    });
    const mixed = mixedRes.routes[0];
    expect(mixed.legs.map((l) => l.route_code)).toEqual(['B', '1', 'M']);
    expect(mixed.normal_est_fare_idr).toBe(14500);
    expect(mixed.total_est_fare_idr).toBe(8000);
    expect(mixed.jaklingko.applied).toBe(true);
    expect(mixed.jaklingko.fare_idr).toBe(5000);
    expect(mixed.jaklingko.savings_idr).toBe(6500);
  });
});
