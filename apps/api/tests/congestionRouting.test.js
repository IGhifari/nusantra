import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    on: vi.fn(),
  },
}));

import { pool } from '../src/config/db.js';
import {
  DISRUPTION_PENALTY_MINUTES,
  getSeverityPenaltyMinutes,
  evaluateRouteDisruptions,
} from '../src/services/routing/disruptionPenalties.js';
import { runDijkstra } from '../src/services/routing/pathfinder.js';
import { summarizePath } from '../src/services/routing/summarize/index.js';
import { planRoutes, invalidateNetworkCache } from '../src/services/routing.js';

function buildSyntheticHubNetwork() {
  const stopsById = new Map([
    [1, { id: 1, code: 'ORG', name: 'Stasiun Asal', mode: 'krl', region_code: 'jabodetabek', latitude: -6.20, longitude: 106.80, metadata: {} }],
    [2, { id: 2, code: 'HBA', name: 'Hub A Cepat', mode: 'krl', region_code: 'jabodetabek', latitude: -6.21, longitude: 106.82, metadata: {} }],
    [3, { id: 3, code: 'HBB', name: 'Hub B Normal', mode: 'krl', region_code: 'jabodetabek', latitude: -6.22, longitude: 106.83, metadata: {} }],
    [4, { id: 4, code: 'DST', name: 'Stasiun Tujuan', mode: 'krl', region_code: 'jabodetabek', latitude: -6.23, longitude: 106.85, metadata: {} }],
  ]);

  const routesById = new Map([
    [10, { id: 10, code: 'A', name: 'Jalur Cepat Hub A', mode: 'krl', region_code: 'jabodetabek', color_hex: '#D62828', avg_headway_minutes: 10, avg_stop_minutes: 4 }],
    [20, { id: 20, code: 'B', name: 'Jalur Alternatif Hub B', mode: 'krl', region_code: 'jabodetabek', color_hex: '#006BB3', avg_headway_minutes: 10, avg_stop_minutes: 7 }],
  ]);

  // Route 10 (via Hub A): wait 5 + 4 + 4 = 13 min actual
  // Route 20 (via Hub B): wait 5 + 7 + 7 = 19 min actual
  const adj = new Map([
    [1, [
      { kind: 'ride', toStopId: 2, routeId: 10, directionId: 0, minutes: 4, distanceKm: 3 },
      { kind: 'ride', toStopId: 3, routeId: 20, directionId: 0, minutes: 7, distanceKm: 4.5 },
    ]],
    [2, [
      { kind: 'ride', toStopId: 4, routeId: 10, directionId: 0, minutes: 4, distanceKm: 3 },
    ]],
    [3, [
      { kind: 'ride', toStopId: 4, routeId: 20, directionId: 0, minutes: 7, distanceKm: 4.5 },
    ]],
    [4, []],
  ]);

  const fareRules = [
    {
      code: 'KRL-REG',
      mode: 'krl',
      region_code: 'jabodetabek',
      scheme: 'distance',
      base_fare_idr: 3000,
      base_distance_km: 25,
      step_fare_idr: 1000,
      step_distance_km: 10,
      max_fare_idr: null,
      valid_from: '2020-01-01',
      valid_to: null,
      is_active: true,
    },
  ];

  return {
    regionCode: 'jabodetabek',
    stopsById,
    routesById,
    serviceWindowsByRouteId: new Map(),
    adj,
    fareRules,
  };
}

function mockHubNetworkDbQueries() {
  pool.query
    .mockResolvedValueOnce({
      rows: [
        { id: 1, code: 'ORG', name: 'Stasiun Asal', mode: 'krl', region_code: 'jabodetabek', latitude: -6.20, longitude: 106.80, metadata: {} },
        { id: 2, code: 'HBA', name: 'Hub A Cepat', mode: 'krl', region_code: 'jabodetabek', latitude: -6.21, longitude: 106.82, metadata: {} },
        { id: 3, code: 'HBB', name: 'Hub B Normal', mode: 'krl', region_code: 'jabodetabek', latitude: -6.22, longitude: 106.83, metadata: {} },
        { id: 4, code: 'DST', name: 'Stasiun Tujuan', mode: 'krl', region_code: 'jabodetabek', latitude: -6.23, longitude: 106.85, metadata: {} },
      ],
    })
    .mockResolvedValueOnce({
      rows: [
        { id: 10, code: 'B', name: 'Jalur Cepat Hub A', mode: 'krl', region_code: 'jabodetabek', color_hex: '#D62828', avg_headway_minutes: 10, avg_stop_minutes: 4 },
        { id: 20, code: 'C', name: 'Jalur Alternatif Hub B', mode: 'krl', region_code: 'jabodetabek', color_hex: '#006BB3', avg_headway_minutes: 10, avg_stop_minutes: 7 },
      ],
    })
    .mockResolvedValueOnce({
      rows: [
        { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 3, est_minutes_from_prev: 4 },
        { route_id: 10, stop_id: 4, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 3, est_minutes_from_prev: 4 },
        { route_id: 20, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 20, stop_id: 3, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 4.5, est_minutes_from_prev: 7 },
        { route_id: 20, stop_id: 4, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 4.5, est_minutes_from_prev: 7 },
      ],
    })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({
      rows: [
        {
          code: 'KRL-REG',
          mode: 'krl',
          region_code: 'jabodetabek',
          scheme: 'distance',
          base_fare_idr: 3000,
          base_distance_km: 25,
          step_fare_idr: 1000,
          step_distance_km: 10,
          max_fare_idr: null,
          valid_from: '2020-01-01',
          valid_to: null,
          is_active: true,
        },
      ],
    })
    .mockResolvedValueOnce({ rows: [] });
}

describe('Congestion-Aware Routing unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateNetworkCache();
  });

  it('maps severity values to expected virtual penalty weights and ignores lengang', () => {
    expect(getSeverityPenaltyMinutes('jalur_terganggu')).toBe(DISRUPTION_PENALTY_MINUTES.jalur_terganggu);
    expect(getSeverityPenaltyMinutes('keterlambatan')).toBe(20);
    expect(getSeverityPenaltyMinutes('penuh_sesak')).toBe(18);
    expect(getSeverityPenaltyMinutes('lainnya')).toBe(15);
    expect(getSeverityPenaltyMinutes('ramai')).toBe(6);
    expect(getSeverityPenaltyMinutes('lengang')).toBe(0);
    expect(getSeverityPenaltyMinutes('unknown')).toBe(0);
  });

  it('pathfinder picks Hub A by default and switches to Hub B when Hub A is heavily disrupted without polluting total_est_minutes', () => {
    const network = buildSyntheticHubNetwork();

    // Standard routing (no penalties) -> Hub A (13 min)
    const defaultPath = runDijkstra(1, 4, network, new Map(), { enforceServiceHours: false });
    expect(defaultPath).toBeTruthy();
    const defaultSummary = summarizePath(defaultPath, network, null);
    expect(defaultSummary.legs[0].stops.map((s) => s.id)).toEqual([1, 2, 4]);
    expect(defaultSummary.total_est_minutes).toBe(13);

    // Congestion-aware routing -> Hub A has jalur_terganggu (+35 min virtual penalty)
    const stopPenalties = new Map([
      [2, {
        stopId: 2,
        stopName: 'Hub A Cepat',
        category: 'disruption',
        severity: 'jalur_terganggu',
        reportCount: 3,
        penaltyMinutes: 35,
      }],
    ]);

    const avoidedPath = runDijkstra(1, 4, network, new Map(), {
      enforceServiceHours: false,
      stopPenalties,
    });
    expect(avoidedPath).toBeTruthy();
    const avoidedSummary = summarizePath(avoidedPath, network, null, {
      enabled: true,
      fromStopId: 1,
      toStopId: 4,
      stopPenalties,
      baselineAffectedIds: [2],
    });

    expect(avoidedSummary.legs[0].stops.map((s) => s.id)).toEqual([1, 3, 4]);
    // Actual travel time must remain 19 min (5 wait + 7 + 7 ride), NOT polluted by virtual penalty
    expect(avoidedSummary.total_est_minutes).toBe(19);
    expect(avoidedSummary.disruption_avoidance.avoided_stops).toHaveLength(1);
    expect(avoidedSummary.disruption_avoidance.avoided_stops[0].stop_id).toBe(2);
    expect(avoidedSummary.disruption_avoidance.affected_stops).toEqual([]);
    expect(avoidedSummary.disruption_avoidance.virtual_penalty_minutes).toBe(0);
  });

  it('keeps actual total_est_minutes clean when no alternative exists and reports affected_stops', () => {
    const network = buildSyntheticHubNetwork();
    // Remove Hub B path so Hub A is the sole route
    network.adj.set(1, [network.adj.get(1)[0]]);

    const stopPenalties = new Map([
      [2, {
        stopId: 2,
        stopName: 'Hub A Cepat',
        category: 'disruption',
        severity: 'jalur_terganggu',
        reportCount: 2,
        penaltyMinutes: 35,
      }],
    ]);

    const forcedPath = runDijkstra(1, 4, network, new Map(), {
      enforceServiceHours: false,
      stopPenalties,
    });
    expect(forcedPath).toBeTruthy();

    const summary = summarizePath(forcedPath, network, null, {
      enabled: true,
      fromStopId: 1,
      toStopId: 4,
      stopPenalties,
      baselineAffectedIds: [2],
    });

    // Must still report actual 13 min, never 13 + 35 = 48
    expect(summary.total_est_minutes).toBe(13);
    expect(summary.disruption_avoidance.avoided_stops).toEqual([]);
    expect(summary.disruption_avoidance.affected_stops).toHaveLength(1);
    expect(summary.disruption_avoidance.affected_stops[0].stop_id).toBe(2);
    expect(summary.disruption_avoidance.virtual_penalty_minutes).toBe(35);
  });

  it('never penalizes origin (fromStopId) or destination (toStopId)', () => {
    const network = buildSyntheticHubNetwork();
    const stopPenalties = new Map([
      [1, { stopId: 1, stopName: 'Stasiun Asal', category: 'disruption', severity: 'jalur_terganggu', reportCount: 4, penaltyMinutes: 35 }],
      [4, { stopId: 4, stopName: 'Stasiun Tujuan', category: 'disruption', severity: 'jalur_terganggu', reportCount: 4, penaltyMinutes: 35 }],
    ]);

    const path = runDijkstra(1, 4, network, new Map(), {
      enforceServiceHours: false,
      stopPenalties,
    });
    const summary = summarizePath(path, network, null);
    expect(summary.legs[0].stops.map((s) => s.id)).toEqual([1, 2, 4]);
    expect(summary.total_est_minutes).toBe(13);

    const evalRes = evaluateRouteDisruptions(summary.legs, {
      fromStopId: 1,
      toStopId: 4,
      stopPenalties,
      baselineAffectedIds: [],
    });
    expect(evalRes.affected_stops).toEqual([]);
    expect(evalRes.avoided_stops).toEqual([]);
    expect(evalRes.virtual_penalty_minutes).toBe(0);
  });

  it('planRoutes keeps default avoidDisruptions=false at 0 extra DB queries and loads fresh active_reports only when true', async () => {
    mockHubNetworkDbQueries();

    // 1. Cold cache with avoidDisruptions=false (default) -> 6 network queries, 0 active_reports queries
    const stdResult = await planRoutes(1, 4, { departAt: '08:00' });
    expect(pool.query).toHaveBeenCalledTimes(6);
    expect(stdResult.disruption_avoidance).toEqual({
      enabled: false,
      active_disrupted_stops_count: 0,
      avoided_stops: [],
      affected_stops_on_route: [],
    });
    expect(stdResult.routes[0].legs[0].stops.map((s) => s.id)).toEqual([1, 2, 4]);
    expect(stdResult.routes[0].total_est_minutes).toBe(13);
    expect(stdResult.routes[0].disruption_avoidance).toBeUndefined();

    // 2. Warm cache with avoidDisruptions=true -> ONLY 1 fresh query to active_reports
    pool.query.mockResolvedValueOnce({
      rows: [
        { stop_id: 2, report_count: 2, category: 'disruption', severity: 'jalur_terganggu' },
        { stop_id: 3, report_count: 1, category: 'crowding', severity: 'lengang' },
      ],
    });

    const avoidResult = await planRoutes(1, 4, {
      departAt: '08:00',
      avoidDisruptions: true,
    });
    expect(pool.query).toHaveBeenCalledTimes(7);

    // Primary route switches to Hub B (19 min real, not polluted by +35 virtual penalty)
    expect(avoidResult.routes[0].legs[0].stops.map((s) => s.id)).toEqual([1, 3, 4]);
    expect(avoidResult.routes[0].total_est_minutes).toBe(19);
    expect(avoidResult.disruption_avoidance.enabled).toBe(true);
    // lengang is ignored, so only Hub A counts as disrupted
    expect(avoidResult.disruption_avoidance.active_disrupted_stops_count).toBe(1);
    expect(avoidResult.disruption_avoidance.avoided_stops).toEqual([
      {
        stop_id: 2,
        stop_name: 'Hub A Cepat',
        category: 'disruption',
        severity: 'jalur_terganggu',
        report_count: 2,
        penalty_minutes: 35,
      },
    ]);
    expect(avoidResult.disruption_avoidance.affected_stops_on_route).toEqual([]);

    // 3. Subsequent call with avoidDisruptions=true re-queries active_reports (never cached in 5-min graph)
    pool.query.mockResolvedValueOnce({ rows: [] });
    const clearedResult = await planRoutes(1, 4, {
      departAt: '08:00',
      avoidDisruptions: true,
    });
    expect(pool.query).toHaveBeenCalledTimes(8);
    expect(clearedResult.routes[0].legs[0].stops.map((s) => s.id)).toEqual([1, 2, 4]);
    expect(clearedResult.disruption_avoidance.active_disrupted_stops_count).toBe(0);
    expect(clearedResult.disruption_avoidance.avoided_stops).toEqual([]);
  });
});
