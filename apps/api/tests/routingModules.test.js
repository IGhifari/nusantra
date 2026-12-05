import { describe, it, expect } from 'vitest';
import { buildRideEdges, buildTransferEdges } from '../src/services/routing/networkLoader.js';
import { runDijkstra } from '../src/services/routing/pathfinder.js';
import { compareRoutes, VALID_ROUTE_SORTS } from '../src/services/routing/sorting.js';
import { computeBasoettaFareIdr, priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import { collectRouteWarnings } from '../src/services/routing/summarize/warnings.js';

describe('Extracted routing modules — pure unit tests', () => {
  describe('networkLoader: buildRideEdges & buildTransferEdges', () => {
    it('collapses single and consecutive inactive (is_active=FALSE) intermediate stops with accumulated time and distance', () => {
      // Active stops: 1 and 4; stops 2 and 3 are inactive (omitted from stopsById)
      const stopsById = new Map([
        [1, { id: 1, code: 'S1', name: 'Start', mode: 'lrt' }],
        [4, { id: 4, code: 'S4', name: 'End', mode: 'lrt' }],
      ]);
      const routesById = new Map([
        [10, { id: 10, code: 'LJ', mode: 'lrt', avg_stop_minutes: 3 }],
      ]);
      const routeStopsRows = [
        { route_id: 10, stop_id: 1, direction_id: 0, stop_sequence: 1, distance_from_prev_km: 0, est_minutes_from_prev: 0 },
        { route_id: 10, stop_id: 2, direction_id: 0, stop_sequence: 2, distance_from_prev_km: 1.15, est_minutes_from_prev: 2.5 },
        { route_id: 10, stop_id: 3, direction_id: 0, stop_sequence: 3, distance_from_prev_km: 0.85, est_minutes_from_prev: null },
        { route_id: 10, stop_id: 4, direction_id: 0, stop_sequence: 4, distance_from_prev_km: 1.2, est_minutes_from_prev: 2.0 },
      ];

      const adj = new Map();
      const addEdge = (fromId, edge) => {
        if (!adj.has(fromId)) adj.set(fromId, []);
        adj.get(fromId).push(edge);
      };

      buildRideEdges(routeStopsRows, stopsById, routesById, addEdge);
      buildTransferEdges(
        [
          { from_stop_id: 1, to_stop_id: 2, walk_distance_m: 100, walk_minutes: 2, is_bidirectional: true, notes: 'Inactive' },
          { from_stop_id: 1, to_stop_id: 4, walk_distance_m: 200, walk_minutes: 3, is_bidirectional: false, notes: 'Active' },
        ],
        stopsById,
        addEdge
      );

      expect(adj.has(2)).toBe(false);
      expect(adj.has(3)).toBe(false);
      const from1 = adj.get(1);
      expect(from1).toHaveLength(2);
      // Ride edge: 2.5 + 3 (avg_stop_minutes fallback) + 2.0 = 7.5 min; 1.15 + 0.85 + 1.2 = 3.2 km
      expect(from1[0]).toEqual({
        kind: 'ride',
        toStopId: 4,
        routeId: 10,
        directionId: 0,
        minutes: 7.5,
        distanceKm: 3.2,
      });
      // Only transfer between active stops is added
      expect(from1[1].kind).toBe('transfer');
      expect(from1[1].toStopId).toBe(4);
    });
  });

  describe('pathfinder: runDijkstra', () => {
    function buildTinyNetwork() {
      const routesById = new Map([
        [1, { id: 1, code: 'R1', mode: 'krl', avg_headway_minutes: 6 }],
        [2, { id: 2, code: 'R2', mode: 'transjakarta', avg_headway_minutes: 10 }],
      ]);
      const adj = new Map([
        [
          1,
          [
            { kind: 'ride', toStopId: 2, routeId: 1, directionId: 0, minutes: 5, distanceKm: 3 },
            { kind: 'ride', toStopId: 3, routeId: 2, directionId: 0, minutes: 9, distanceKm: 4 },
          ],
        ],
        [2, [{ kind: 'ride', toStopId: 4, routeId: 1, directionId: 0, minutes: 5, distanceKm: 3 }]],
        [3, [{ kind: 'ride', toStopId: 4, routeId: 2, directionId: 0, minutes: 8, distanceKm: 4 }]],
        [4, []],
        [5, []], // disconnected node
      ]);
      return { routesById, serviceWindowsByRouteId: new Map(), adj };
    }

    it('finds the shortest path without penalty and shifts to alternate route when edges are penalized', () => {
      const network = buildTinyNetwork();

      // Path via route 1: wait 3 + 5 + 5 = 13 min; via route 2: wait 5 + 9 + 8 = 22 min
      const best = runDijkstra(1, 4, network);
      expect(best).not.toBeNull();
      expect(best.map((s) => s.edge.toStopId)).toEqual([2, 4]);
      expect(best[0].waitMin).toBe(3);
      expect(best[1].waitMin).toBe(0); // same route boarding wait charged only once

      // Penalize route 1 edges heavily (hitCount = 2 -> 1.8^2 = 3.24x) -> route 2 wins
      const penalties = new Map([
        ['1->2:1', 2],
        ['2->4:1', 2],
      ]);
      const alt = runDijkstra(1, 4, network, penalties);
      expect(alt).not.toBeNull();
      expect(alt.map((s) => s.edge.toStopId)).toEqual([3, 4]);
    });

    it('returns null when destination is unreachable or excluded by allowedModes', () => {
      const network = buildTinyNetwork();
      expect(runDijkstra(1, 5, network)).toBeNull();
      expect(runDijkstra(1, 4, network, new Map(), { allowedModes: new Set(['mrt']) })).toBeNull();
    });
  });

  describe('sorting: VALID_ROUTE_SORTS & compareRoutes', () => {
    const routes = [
      { id: 'fast-expensive', total_est_minutes: 25, total_est_fare_idr: 14000, transfer_count: 1 },
      { id: 'cheap-slow', total_est_minutes: 45, total_est_fare_idr: 3500, transfer_count: 2 },
      { id: 'direct-mid', total_est_minutes: 35, total_est_fare_idr: 7000, transfer_count: 0 },
      { id: 'tie-a', total_est_minutes: 35, total_est_fare_idr: 7000, transfer_count: 1 },
    ];

    it('exposes the three valid sort keys', () => {
      expect([...VALID_ROUTE_SORTS]).toEqual(['fastest', 'cheapest', 'fewest_transfers']);
    });

    it('sorts deterministically by fastest, cheapest, and fewest_transfers with tie-breakers', () => {
      expect([...routes].sort((a, b) => compareRoutes(a, b, 'fastest')).map((r) => r.id)).toEqual([
        'fast-expensive',
        'direct-mid',
        'tie-a',
        'cheap-slow',
      ]);

      expect([...routes].sort((a, b) => compareRoutes(a, b, 'cheapest')).map((r) => r.id)).toEqual([
        'cheap-slow',
        'direct-mid',
        'tie-a',
        'fast-expensive',
      ]);

      expect(
        [...routes].sort((a, b) => compareRoutes(a, b, 'fewest_transfers')).map((r) => r.id)
      ).toEqual(['direct-mid', 'fast-expensive', 'tie-a', 'cheap-slow']);
    });
  });

  describe('summarize: legFares & warnings', () => {
    const fareRules = [
      { code: 'KRL-REG', mode: 'krl', scheme: 'distance', base_fare_idr: 3000, base_distance_km: 25, step_fare_idr: 1000, step_distance_km: 10, max_fare_idr: 8000, valid_from: '2020-01-01', valid_to: null, is_active: true },
      { code: 'TJ-REG', mode: 'transjakarta', scheme: 'flat', base_fare_idr: 3500, base_distance_km: null, step_fare_idr: 0, step_distance_km: null, max_fare_idr: 3500, valid_from: '2020-01-01', valid_to: null, is_active: true },
    ];

    it('computes Basoetta partial fares across airport, outer, and city segments', () => {
      expect(computeBasoettaFareIdr({ from_stop: { code: 'B09' }, to_stop: { code: 'A05' } })).toBe(70000);
      expect(computeBasoettaFareIdr({ from_stop: { code: 'T09' }, to_stop: { code: 'A05' } })).toBe(35000);
      expect(computeBasoettaFareIdr({ from_stop: { code: 'B09' }, to_stop: { code: 'C09' } })).toBe(10000);
      expect(computeBasoettaFareIdr({ from_stop: { code: 'B09' }, to_stop: { code: 'T09' } })).toBe(35000);
    });

    it('keeps TransJakarta transfer free only for internal <=150m TransJakarta transfers', () => {
      const stopsById = new Map();
      const departInfo = { date: new Date('2026-12-07T03:00:00Z') };

      const internalLegs = [
        { type: 'ride', mode: 'transjakarta', route_code: '1', distance_km: 4, est_wait_minutes: 3, est_ride_minutes: 10, stops: [] },
        { type: 'transfer', mode: 'walk', walk_distance_m: 120, est_minutes: 2, notes: 'Jembatan TransJakarta CSW' },
        { type: 'ride', mode: 'transjakarta', route_code: '13', distance_km: 5, est_wait_minutes: 4, est_ride_minutes: 12, stops: [] },
      ];
      const internalTotals = priceRouteLegs(internalLegs, stopsById, fareRules, departInfo);
      expect(internalTotals.totalFareIdr).toBe(3500);
      expect(internalLegs[0].est_fare_idr).toBe(3500);
      expect(internalLegs[2].est_fare_idr).toBe(0);

      const externalLegs = [
        { type: 'ride', mode: 'transjakarta', route_code: '1', distance_km: 4, est_wait_minutes: 3, est_ride_minutes: 10, stops: [] },
        { type: 'transfer', mode: 'walk', walk_distance_m: 260, est_minutes: 4, notes: 'Jalan kaki antar halte' },
        { type: 'ride', mode: 'transjakarta', route_code: '6', distance_km: 5, est_wait_minutes: 4, est_ride_minutes: 12, stops: [] },
      ];
      const externalTotals = priceRouteLegs(externalLegs, stopsById, fareRules, departInfo);
      expect(externalTotals.totalFareIdr).toBe(7000);
      expect(externalLegs[2].est_fare_idr).toBe(3500);
    });

    it('collects deduplicated service warnings and appends assumed-hours notice once', () => {
      const legs = [
        { type: 'ride', route_name: 'KRL Bogor', service_warning: 'Kereta terakhir sekitar 23:55 WIB', hours_assumed: true },
        { type: 'transfer', mode: 'walk' },
        { type: 'ride', route_name: 'KRL Bogor', service_warning: 'Kereta terakhir sekitar 23:55 WIB', hours_assumed: true },
        { type: 'ride', route_name: 'MRT Jakarta', service_warning: null, hours_assumed: false },
      ];
      const res = collectRouteWarnings(legs);
      expect(res.hasAssumedHours).toBe(true);
      expect(res.warnings).toEqual([
        'KRL Bogor: Kereta terakhir sekitar 23:55 WIB',
        'Sebagian layanan memakai jam perkiraan — cek aplikasi operator sebelum berangkat.',
      ]);
    });
  });
});
