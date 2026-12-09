import { describe, expect, it } from 'vitest';
import { runDijkstra } from '../src/services/routing/pathfinder.js';
import { buildRouteLegs } from '../src/services/routing/summarize/buildLegs.js';

describe('direction-aware ride legs', () => {
  it('boards again and splits a leg when the same route changes direction', () => {
    const stopsById = new Map([1, 2, 3].map((id) => [id, {
      id, code: `S${id}`, name: `Stop ${id}`, latitude: -6.2, longitude: 106.8 + id * 0.01,
    }]));
    const routesById = new Map([[10, {
      id: 10, code: 'LOOP', name: 'Loop', mode: 'trans_jogja',
      color_hex: '#D62828', avg_headway_minutes: 10,
    }]]);
    const network = {
      stopsById, routesById, serviceWindowsByRouteId: new Map(),
      adj: new Map([
        [1, [{ kind: 'ride', toStopId: 2, routeId: 10, directionId: 0, minutes: 4, distanceKm: 1 }]],
        [2, [{ kind: 'ride', toStopId: 3, routeId: 10, directionId: 1, minutes: 4, distanceKm: 1 }]],
      ]),
    };
    const path = runDijkstra(1, 3, network, new Map(), { enforceServiceHours: false });
    expect(path.map((step) => step.boardingRide)).toEqual([true, true]);
    const legs = buildRouteLegs(path, stopsById, routesById);
    expect(legs.map((leg) => leg.direction_id)).toEqual([0, 1]);
    expect(legs.map((leg) => leg.est_wait_minutes)).toEqual([5, 5]);
  });
});
