import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildEnv } from '../src/config/env.js';

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    on: vi.fn(),
  },
}));

import { pool } from '../src/config/db.js';
import { planRoutes, invalidateNetworkCache } from '../src/services/routing.js';
import { getNetwork } from '../src/services/routing/networkLoader.js';
import { compareRoutes } from '../src/services/routing/sorting.js';
import { summarizePath } from '../src/services/routing/summarize/index.js';
import { priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import {
  collectRouteWarnings,
  TJ_TRANSIT_UNCERTAIN_WARNING,
} from '../src/services/routing/summarize/warnings.js';
import { parseDepartAt } from '../src/utils/wibTime.js';

const STANDARD_FARES = [
  { code: 'KRL-REG', mode: 'krl', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 25, step_fare_idr: 1000, step_distance_km: 10, max_fare_idr: 8000, valid_from: '2020-01-01', valid_to: null, is_active: true },
  { code: 'TJ-REG', mode: 'transjakarta', scheme: 'flat', base_fare_idr: 3500, base_distance_km: null, step_fare_idr: 0, step_distance_km: null, max_fare_idr: 3500, valid_from: '2020-01-01', valid_to: null, is_active: true },
  { code: 'MRT-REG', mode: 'mrt', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 1, step_fare_idr: 1000, step_distance_km: 1.2, max_fare_idr: 14000, valid_from: '2020-01-01', valid_to: null, is_active: true },
  { code: 'LRT-JKT', mode: 'lrt', scheme: 'flat', base_fare_idr: 5000, base_distance_km: null, step_fare_idr: 0, step_distance_km: null, max_fare_idr: 5000, valid_from: '2020-01-01', valid_to: null, is_active: true },
  { code: 'LRT-JB-PEAK', mode: 'lrt', scheme: 'distance', base_fare_idr: 5000, base_distance_km: 1, step_fare_idr: 700, step_distance_km: 1, max_fare_idr: 20000, valid_from: '2020-01-01', valid_to: null, is_active: true },
  { code: 'LRT-JB-OFFPEAK', mode: 'lrt', scheme: 'distance', base_fare_idr: 5000, base_distance_km: 1, step_fare_idr: 700, step_distance_km: 1, max_fare_idr: 10000, valid_from: '2020-01-01', valid_to: null, is_active: true },
];

function mockNetworkDb({ stops, routes, routeStops, transfers = [], fares = STANDARD_FARES, windows = [] }) {
  pool.query
    .mockResolvedValueOnce({ rows: stops })
    .mockResolvedValueOnce({ rows: routes })
    .mockResolvedValueOnce({ rows: routeStops })
    .mockResolvedValueOnce({ rows: transfers })
    .mockResolvedValueOnce({ rows: fares })
    .mockResolvedValueOnce({ rows: windows });
}

/**
 * Enumerates all simple paths (no revisited stopId) from `fromStopId` to `toStopId`
 * on a small graph and returns their summarized route objects.
 */
function bruteForceSimplePaths(fromStopId, toStopId, network, departInfo) {
  const summaries = [];
  const visitedStops = new Set([fromStopId]);

  function dfs(currStopId, currRouteId, pathSteps) {
    if (currStopId === toStopId) {
      if (pathSteps.length > 0) {
        summaries.push(summarizePath(pathSteps, network, departInfo));
      }
      return;
    }
    const edges = network.adj.get(currStopId) || [];
    for (const edge of edges) {
      if (visitedStops.has(edge.toStopId)) continue;
      let waitMin = 0;
      const nextRouteId = edge.kind === 'ride' ? edge.routeId : null;
      if (edge.kind === 'ride' && currRouteId !== edge.routeId) {
        const r = network.routesById.get(edge.routeId);
        waitMin = Number((Number(r?.avg_headway_minutes || 10) / 2).toFixed(1));
      }
      visitedStops.add(edge.toStopId);
      pathSteps.push({
        edge,
        fromStopId: currStopId,
        edgeSig: `${currStopId}->${edge.toStopId}:${edge.routeId ?? 'walk'}`,
        waitMin,
        serviceEval: null,
      });
      dfs(edge.toStopId, nextRouteId, pathSteps);
      pathSteps.pop();
      visitedStops.delete(edge.toStopId);
    }
  }

  dfs(fromStopId, null, []);
  return summaries;
}

describe('Bagian C: Cheapest candidate coverage, CHEAPEST_MAX_TIME_RATIO, and brute-force verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateNetworkCache();
  });

  it('parses CHEAPEST_MAX_TIME_RATIO safely (defaults to 2.5, 0 disables, accepts positive float, warns on invalid)', () => {
    const warnings = [];
    const defEnv = buildEnv({ NODE_ENV: 'test' }, { warn: (m) => warnings.push(m) });
    expect(defEnv.routing.cheapestMaxTimeRatio).toBe(2.5);

    const disabledEnv = buildEnv(
      { NODE_ENV: 'test', CHEAPEST_MAX_TIME_RATIO: '0' },
      { warn: (m) => warnings.push(m) }
    );
    expect(disabledEnv.routing.cheapestMaxTimeRatio).toBe(0);

    const activeEnv = buildEnv(
      { NODE_ENV: 'test', CHEAPEST_MAX_TIME_RATIO: '1.75' },
      { warn: (m) => warnings.push(m) }
    );
    expect(activeEnv.routing.cheapestMaxTimeRatio).toBe(1.75);

    const invalidEnv = buildEnv(
      { NODE_ENV: 'test', CHEAPEST_MAX_TIME_RATIO: '-2' },
      { warn: (m) => warnings.push(m) }
    );
    expect(invalidEnv.routing.cheapestMaxTimeRatio).toBe(2.5);
    expect(warnings.some((w) => w.includes('CHEAPEST_MAX_TIME_RATIO'))).toBe(true);
  });

  it('enforces default CHEAPEST_MAX_TIME_RATIO=2.5 (drops >2.5x slow routes, keeps fallback if none qualify)', async () => {
    // Fast KRL: wait 3 + ride 17 = 20m, Rp5.000 (40 km)
    // Absurdly slow TJ: wait 5 + ride 60 = 65m (3.25x > 2.5x!), Rp3.500
    mockNetworkDb({
      stops: [
        { id: 1, code: 'S1', name: 'Origin', mode: 'krl', latitude: -6.18, longitude: 106.82, metadata: {} },
        { id: 2, code: 'S2', name: 'Dest', mode: 'krl', latitude: -6.28, longitude: 106.82, metadata: {} },
      ],
      routes: [
        { id: 10, code: 'B', name: 'KRL Bogor', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 6, avg_stop_minutes: 5 },
        { id: 20, code: '1', name: 'TJ Koridor 1', mode: 'transjakarta', color_hex: '#0055A5', avg_headway_minutes: 10, avg_stop_minutes: 20 },
      ],
      routeStops: [
        { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 40, est_minutes_from_prev: 17 },
        { route_id: 20, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 20, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 20, est_minutes_from_prev: 60 },
      ],
    });

    // Default ratio 2.5 drops 65m TJ (3.25x), returning 20m KRL (Rp5.000)
    const defaultRes = await planRoutes(1, 2, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
    });
    expect(defaultRes.routes).toHaveLength(1);
    expect(defaultRes.routes[0].legs[0].route_code).toBe('B');
    expect(defaultRes.routes[0].total_est_fare_idr).toBe(5000);

    // Ratio 0 disables cap: 65m TJ (Rp3.500) wins cheapest
    const uncappedRes = await planRoutes(1, 2, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
      cheapestMaxTimeRatio: 0,
    });
    expect(uncappedRes.routes[0].legs[0].route_code).toBe('1');
    expect(uncappedRes.routes[0].total_est_fare_idr).toBe(3500);

    // Extreme ratio (0.5) where no candidate qualifies: fallback still returns candidates
    const fallbackRes = await planRoutes(1, 2, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
      cheapestMaxTimeRatio: 0.5,
    });
    expect(fallbackRes.routes.length).toBeGreaterThanOrEqual(1);
  });

  it('flags uncertain free TransJakarta transfers (P11->BRT and walk 80m) without flagging same-stop BRT->BRT or affecting sort', () => {
    const stopsById = new Map();
    const departInfo = { date: new Date('2026-12-07T05:00:00Z') };

    // 1. P11 -> BRT at same stop -> Rp0 unchanged, flagged fareEstimated + warning
    const p11ToBrt = [
      { type: 'ride', mode: 'transjakarta', route_code: 'P11', route_name: 'TJ P11', distance_km: 40, est_wait_minutes: 10, est_ride_minutes: 80, stops: [] },
      { type: 'ride', mode: 'transjakarta', route_code: '1', route_name: 'TJ 1', distance_km: 5, est_wait_minutes: 4, est_ride_minutes: 12, stops: [] },
    ];
    const p11Pricing = priceRouteLegs(p11ToBrt, stopsById, STANDARD_FARES, departInfo, 'jabodetabek');
    expect(p11Pricing.totalFareIdr).toBe(3500);
    expect(p11ToBrt[1].est_fare_idr).toBe(0);
    expect(p11Pricing.fareEstimated).toBe(true);
    expect(p11Pricing.tjTransitFareUncertain).toBe(true);
    const p11Warn = collectRouteWarnings(p11ToBrt, { tjTransitFareUncertain: p11Pricing.tjTransitFareUncertain });
    expect(p11Warn.warnings).toContain(TJ_TRANSIT_UNCERTAIN_WARNING);

    // 2. BRT -> BRT at same stop -> Rp0 unchanged, NOT flagged!
    const brtSameStop = [
      { type: 'ride', mode: 'transjakarta', route_code: '1', route_name: 'TJ 1', distance_km: 5, est_wait_minutes: 4, est_ride_minutes: 12, stops: [] },
      { type: 'ride', mode: 'transjakarta', route_code: '6A', route_name: 'TJ 6A', distance_km: 6, est_wait_minutes: 4, est_ride_minutes: 15, stops: [] },
    ];
    const sameStopPricing = priceRouteLegs(brtSameStop, stopsById, STANDARD_FARES, departInfo, 'jabodetabek');
    expect(sameStopPricing.totalFareIdr).toBe(3500);
    expect(brtSameStop[1].est_fare_idr).toBe(0);
    expect(sameStopPricing.fareEstimated).toBe(false);
    expect(sameStopPricing.tjTransitFareUncertain).toBe(false);
    const sameStopWarn = collectRouteWarnings(brtSameStop, { tjTransitFareUncertain: sameStopPricing.tjTransitFareUncertain });
    expect(sameStopWarn.warnings).not.toContain(TJ_TRANSIT_UNCERTAIN_WARNING);

    // 3. BRT -> BRT via 80m internal walk transfer -> Rp0 unchanged, flagged fareEstimated + warning
    const brtWalk80m = [
      { type: 'ride', mode: 'transjakarta', route_code: '1', route_name: 'TJ 1', distance_km: 5, est_wait_minutes: 4, est_ride_minutes: 12, stops: [] },
      { type: 'transfer', mode: 'walk', walk_distance_m: 80, est_minutes: 2, notes: 'Transfer TransJakarta internal' },
      { type: 'ride', mode: 'transjakarta', route_code: '13', route_name: 'TJ 13', distance_km: 6, est_wait_minutes: 4, est_ride_minutes: 15, stops: [] },
    ];
    const walkPricing = priceRouteLegs(brtWalk80m, stopsById, STANDARD_FARES, departInfo, 'jabodetabek');
    expect(walkPricing.totalFareIdr).toBe(3500);
    expect(brtWalk80m[2].est_fare_idr).toBe(0);
    expect(walkPricing.fareEstimated).toBe(true);
    expect(walkPricing.tjTransitFareUncertain).toBe(true);
    const walkWarn = collectRouteWarnings(brtWalk80m, { tjTransitFareUncertain: walkPricing.tjTransitFareUncertain });
    expect(walkWarn.warnings).toContain(TJ_TRANSIT_UNCERTAIN_WARNING);

    // 4. fare_estimated does not affect compareRoutes ordering
    const routeEstimated = { total_est_fare_idr: 3500, total_est_minutes: 30, transfer_count: 1, fare_estimated: true };
    const routeVerified = { total_est_fare_idr: 3500, total_est_minutes: 30, transfer_count: 1, fare_estimated: false };
    expect(compareRoutes(routeEstimated, routeVerified, 'cheapest')).toBe(0);
  });

  it('discovers a cheaper JakLingko TJ BRT + MRT route that biased preferCheapModes would otherwise miss', async () => {
    // Graph where:
    // - Fast KRL+TJ path (1->2->4): KRL 40 km (Rp5.000, 15m) + TJ 5 km (Rp3.500, 10m) = Rp8.500, ~35m (NO JakLingko)
    // - Secondary KRL-only path (1->5->4): KRL 50 km (Rp6.000, 22m) + KRL 15 km (+Rp1.000, 14m) = Rp7.000, ~46m
    // - Slower TJ BRT + MRT path (1->3->4): TJ 4 km (Rp3.500, 26m) + MRT M06->M01 4 km (Rp8.000, 24m)
    //   -> Normal Rp11.500, JakLingko = 2500 + 8*250 = Rp4.500! (Penalized +25m by preferCheapModes AND slower than both KRL paths)
    mockNetworkDb({
      stops: [
        { id: 1, code: 'S1', name: 'Origin Hub', mode: 'krl', latitude: -6.18, longitude: 106.82, metadata: {} },
        { id: 2, code: 'S2', name: 'KRL Mid', mode: 'krl', latitude: -6.20, longitude: 106.82, metadata: {} },
        { id: 3, code: 'M06', name: 'Blok M BCA', mode: 'mrt', latitude: -6.244, longitude: 106.798, metadata: {} },
        { id: 4, code: 'M01', name: 'Lebak Bulus Grab', mode: 'mrt', latitude: -6.289, longitude: 106.775, metadata: {} },
        { id: 5, code: 'S5', name: 'KRL Loop', mode: 'krl', latitude: -6.23, longitude: 106.85, metadata: {} },
      ],
      routes: [
        { id: 10, code: 'B', name: 'KRL Bogor', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 6, avg_stop_minutes: 5 },
        { id: 11, code: 'C', name: 'KRL Cikarang', mode: 'krl', color_hex: '#0084D6', avg_headway_minutes: 6, avg_stop_minutes: 5 },
        { id: 20, code: '1', name: 'TJ Koridor 1', mode: 'transjakarta', color_hex: '#0055A5', avg_headway_minutes: 8, avg_stop_minutes: 10 },
        { id: 30, code: 'M', name: 'MRT Jakarta', mode: 'mrt', color_hex: '#0F766E', avg_headway_minutes: 6, avg_stop_minutes: 8 },
      ],
      routeStops: [
        // KRL B: 1 -> 2 -> 5
        { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 40, est_minutes_from_prev: 15 },
        { route_id: 10, stop_id: 5, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 10, est_minutes_from_prev: 7 },
        // KRL C: 5 -> 4
        { route_id: 11, stop_id: 5, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 11, stop_id: 4, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 15, est_minutes_from_prev: 14 },
        // TJ 1 (dir 0): 2 -> 4 (feeder for KRL+TJ)
        { route_id: 20, stop_id: 2, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 20, stop_id: 4, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 5, est_minutes_from_prev: 10 },
        // TJ 1 (dir 1): 1 -> 3 (for JakLingko TJ+MRT)
        { route_id: 20, stop_id: 1, direction_id: 1, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 20, stop_id: 3, direction_id: 1, stop_sequence: 2, distance_from_prev_km: 4, est_minutes_from_prev: 26 },
        // MRT M: 3 -> 4
        { route_id: 30, stop_id: 3, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 30, stop_id: 4, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 4, est_minutes_from_prev: 24 },
      ],
    });

    const res = await planRoutes(1, 4, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
    });
    expect(res.routes.length).toBeGreaterThanOrEqual(2);
    // Must discover TJ BRT + MRT with JakLingko Rp4.500 as #1 cheapest!
    expect(res.routes[0].total_est_fare_idr).toBe(4500);
    expect(res.routes[0].jaklingko.applied).toBe(true);
    expect(res.routes[0].legs.map((l) => l.route_code)).toEqual(['1', 'M']);

    // With CHEAPEST_MAX_TIME_RATIO=1.3 (fastest is ~32m -> cap ~41.6m):
    // absurdly slow 57m TJ+MRT route is filtered out, leaving faster KRL+TJ (~32m) as #1!
    const cappedRes = await planRoutes(1, 4, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
      cheapestMaxTimeRatio: 1.3,
    });
    expect(cappedRes.routes[0].total_est_minutes).toBeLessThanOrEqual(42);
    expect(cappedRes.routes[0].legs.map((l) => l.route_code)).toEqual(['B', '1']);

    // With CHEAPEST_MAX_TIME_RATIO=0 (disabled): same full cheapest result
    const disabledRes = await planRoutes(1, 4, {
      sort: 'cheapest',
      departAt: '2026-12-07T12:00:00+07:00',
      cheapestMaxTimeRatio: 0,
    });
    expect(disabledRes.routes[0].total_est_fare_idr).toBe(4500);
  });

  it('matches brute-force minimum fare across all simple paths on a small multimodal graph', async () => {
    // 6-node graph with KRL, Basoetta (A), TJ BRT, MRT, LRT Jakarta (LJ), and LRT Jabodebek (BK)
    mockNetworkDb({
      stops: [
        { id: 1, code: 'B09', name: 'Start', mode: 'krl', latitude: -6.21, longitude: 106.85, metadata: {} },
        { id: 2, code: 'M06', name: 'Mid South', mode: 'mrt', latitude: -6.24, longitude: 106.80, metadata: {} },
        { id: 3, code: 'TJ3', name: 'Mid East', mode: 'transjakarta', latitude: -6.20, longitude: 106.87, metadata: {} },
        { id: 4, code: 'LJ01', name: 'North Hub', mode: 'lrt', latitude: -6.16, longitude: 106.91, metadata: {} },
        { id: 5, code: 'M01', name: 'South Hub', mode: 'mrt', latitude: -6.28, longitude: 106.78, metadata: {} },
        { id: 6, code: 'A05', name: 'Dest', mode: 'krl', latitude: -6.13, longitude: 106.66, metadata: {} },
      ],
      routes: [
        { id: 10, code: 'A', name: 'KA Bandara', mode: 'krl', color_hex: '#2D2A70', avg_headway_minutes: 6, avg_stop_minutes: 4 },
        { id: 11, code: 'B', name: 'KRL Bogor', mode: 'krl', color_hex: '#D62828', avg_headway_minutes: 8, avg_stop_minutes: 5 },
        { id: 20, code: '1', name: 'TJ Koridor 1', mode: 'transjakarta', color_hex: '#0055A5', avg_headway_minutes: 8, avg_stop_minutes: 6 },
        { id: 30, code: 'M', name: 'MRT Jakarta', mode: 'mrt', color_hex: '#0F766E', avg_headway_minutes: 6, avg_stop_minutes: 5 },
        { id: 40, code: 'LJ', name: 'LRT Jakarta', mode: 'lrt', color_hex: '#B45309', avg_headway_minutes: 10, avg_stop_minutes: 5 },
        { id: 41, code: 'BK', name: 'LRT Bekasi', mode: 'lrt', color_hex: '#7C3AED', avg_headway_minutes: 8, avg_stop_minutes: 5 },
      ],
      routeStops: [
        // Fast expensive Basoetta direct: 1 -> 6 (Rp70.000, 12m)
        { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 10, stop_id: 6, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 20, est_minutes_from_prev: 12 },
        // KRL B: 1 -> 3 -> 6 (38 km -> Rp5.000, 34m)
        { route_id: 11, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 11, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 18, est_minutes_from_prev: 16 },
        { route_id: 11, stop_id: 6, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 20, est_minutes_from_prev: 18 },
        // TJ 1: 1 -> 2 -> 4 -> 6 (flat Rp3.500, slower 55m!)
        { route_id: 20, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 20, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 5, est_minutes_from_prev: 18 },
        { route_id: 20, stop_id: 4, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 6, est_minutes_from_prev: 20 },
        { route_id: 20, stop_id: 6, direction_id: 0, stop_sequence: 4, distance_from_prev_km: 5, est_minutes_from_prev: 17 },
        // MRT M: 2 -> 5 -> 6 (expensive Rp8.000+ without JakLingko, faster 20m)
        { route_id: 30, stop_id: 2, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 30, stop_id: 5, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 6, est_minutes_from_prev: 10 },
        { route_id: 30, stop_id: 6, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 5, est_minutes_from_prev: 10 },
        // LRT Jakarta LJ: 3 -> 4 -> 6 (Rp5.000 flat)
        { route_id: 40, stop_id: 3, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 40, stop_id: 4, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 4, est_minutes_from_prev: 9 },
        { route_id: 40, stop_id: 6, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 4, est_minutes_from_prev: 9 },
        // LRT Jabodebek BK: 1 -> 5 -> 6 (Rp10.000 off-peak, fast 16m)
        { route_id: 41, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 41, stop_id: 5, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 8, est_minutes_from_prev: 8 },
        { route_id: 41, stop_id: 6, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 8, est_minutes_from_prev: 8 },
      ],
      transfers: [
        { from_stop_id: 2, to_stop_id: 3, walk_distance_m: 200, walk_minutes: 3, is_bidirectional: true, notes: 'Jalan kaki' },
      ],
    });

    const departIso = '2026-12-07T12:00:00+07:00';
    const departInfo = parseDepartAt(departIso);
    const network = await getNetwork('jabodetabek');

    const allSimple = bruteForceSimplePaths(1, 6, network, departInfo);
    expect(allSimple.length).toBeGreaterThanOrEqual(8);
    const bruteMinFare = Math.min(...allSimple.map((r) => r.total_est_fare_idr));

    const planned = await planRoutes(1, 6, {
      sort: 'cheapest',
      departAt: departIso,
      cheapestMaxTimeRatio: 0,
    });
    expect(planned.routes.length).toBeGreaterThanOrEqual(1);
    expect(planned.routes[0].total_est_fare_idr).toBe(bruteMinFare);
  });
});
