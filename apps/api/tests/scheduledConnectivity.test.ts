import { describe, expect, it } from 'vitest';
import { runDijkstra } from '../src/services/routing/pathfinder.js';
import { buildTransferEdges } from '../src/services/routing/networkLoader.js';
import { summarizePath } from '../src/services/routing/summarize/index.js';
import type { GraphEdge, NetworkData } from '../src/services/routing/types.js';
import { parseDepartAt } from '../src/utils/wibTime.js';

// Synthetic capability probes only: these are not imported transport services.
function network(departure = 960, arrival = 2340): NetworkData {
  return {
    regionCode: 'sulteng',
    stopsById: new Map([1, 2, 3].map((id) => [id, {
      id, code: `PROBE-${id}`, name: `Synthetic endpoint ${id}`, mode: 'damri',
      region_code: 'sulteng', latitude: 0, longitude: 0, metadata: {},
    }])),
    intercityStopIds: new Set(), fareRules: [],
    serviceWindowsByRouteId: new Map(),
    routesById: new Map([[1, {
      id: 1, code: 'PROBE', name: 'Synthetic schedule probe', mode: 'damri',
      region_code: 'sulteng', color_hex: null, avg_headway_minutes: 10, avg_stop_minutes: 1,
    }]]),
    adj: new Map<number, GraphEdge[]>([[1, [{
      kind: 'ride', toStopId: 2, routeId: 1, directionId: 0,
      tripCode: 'probe', validFrom: '2026-01-01', departure, arrival,
      minutes: arrival - departure, distanceKm: 0,
      fromCall: 1, toCall: 2, departureEstimated: false,
      arrivalEstimated: true, fareDistanceKm: null,
    }]]]),
  };
}

function path(at: string, data = network(), from = 1, to = 2) {
  const departInfo = parseDepartAt(at, new Date('2026-12-15T00:00:00Z'), 'Asia/Makassar');
  if ('error' in departInfo) throw new Error(departInfo.error);
  return runDijkstra(from, to, data, new Map(), { departInfo });
}

function summary(at: string, data: NetworkData, to = 2) {
  const departInfo = parseDepartAt(at, new Date('2026-12-15T00:00:00Z'), 'Asia/Makassar');
  if ('error' in departInfo) throw new Error(departInfo.error);
  const result = runDijkstra(1, to, data, new Map(), { departInfo });
  if (!result) throw new Error('Synthetic itinerary unavailable');
  return summarizePath(result, data, departInfo);
}

describe('Scheduled connectivity capability gate (synthetic, no active services)', () => {
  it('cannot unlock tomorrow by walking in circles, but can arrive on foot after midnight', () => {
    const data = network(480, 555);
    const walk = { kind: 'transfer', minutes: 2, routeId: null, walkDistanceM: 100, notes: null } as const;
    data.adj.get(1)?.push({ ...walk, toStopId: 3 });
    data.adj.set(3, [{ ...walk, toStopId: 1 }]);
    const at = '2026-12-15T23:59:00+08:00';
    expect(path(at, data)).toBeNull();
    expect(path(at, data, 3, 2)?.map(s => s.edge.kind)).toEqual(['transfer', 'ride']);
  });

  it('rejects a walk back to the alighting stop but allows a return by another trip', () => {
    const data = network(1380, 1439);
    const walk = { kind: 'transfer', minutes: 1, routeId: null, walkDistanceM: 50, notes: null } as const;
    const ride = network(480, 555).adj.get(1)?.[0];
    if (ride?.kind !== 'ride') throw new Error('Missing synthetic ride');
    data.adj.set(2, [{ ...walk, toStopId: 3 }, { ...ride, tripCode: 'morning', toStopId: 4 }]);
    data.adj.set(3, [{ ...walk, toStopId: 2 }]);
    const at = '2026-12-15T22:59:00+08:00';
    expect(path(at, data, 1, 4)).toBeNull();
    data.adj.set(3, [{ ...ride, tripCode: 'return', departure: 0, arrival: 75 }]);
    expect(path(at, data, 1, 4)?.map(s => s.edge.tripCode)).toEqual(['probe', undefined, 'return', 'morning']);
  });

  it('collapses equivalent reciprocal walks and keeps a distinct directed path', () => {
    const row = { from_stop_id: '1', to_stop_id: '2', walk_minutes: '1.0', walk_distance_m: 50, is_bidirectional: true, notes: null };
    const walks: number[][] = [];
    buildTransferEdges([
      row, { ...row, from_stop_id: '2', to_stop_id: '1' },
      { ...row, walk_minutes: '3', is_bidirectional: false, notes: 'Ramp' },
    ], network().stopsById, (from, edge) => walks.push([from, edge.toStopId, edge.minutes]));
    expect(walks).toEqual([[1, 2, 1], [2, 1, 1], [1, 2, 3]]);
  });

  it('boards an explicit WITA departure and retains a next-day arrival', () => {
    const result = path('2026-12-15T15:59:00+08:00');
    expect(result).toHaveLength(1);
    expect(result?.[0]?.waitMin).toBe(1);
    expect(result?.[0]?.edge.minutes).toBe(1380);
    expect(summary('2026-12-15T15:59:00+08:00', network())).toMatchObject({
      total_est_minutes: 1381, est_arrival_at: '2026-12-16T15:00:00+08:00',
      est_arrival_local: '15:00', arrival_zone_label: 'WITA',
    });
  });

  it('does not invent a later same-day departure after a published trip', () => {
    expect(path('2026-12-15T16:00:01+08:00')).toBeNull();
  });

  it('does not infer a reverse-direction service', () => {
    expect(path('2026-12-15T15:59:00+08:00', network(), 2, 1)).toBeNull();
  });

  it('demonstrates daily recurrence: explicit trips cannot restrict Tuesday/Thursday/Saturday', () => {
    for (const date of ['2026-12-15', '2026-12-16']) {
      expect(path(`${date}T08:59:00+08:00`, network(540, 1200))).toHaveLength(1);
    }
  });

  it('can traverse a greater-than-24-hour ride within the stored minute range', () => {
    expect(path('2026-12-15T00:59:00+08:00', network(60, 1620))?.[0]?.edge.minutes)
      .toBe(1560);
    expect(summary('2026-12-15T00:59:00+08:00', network(60, 1620))).toMatchObject({
      total_est_minutes: 1561, est_arrival_at: '2026-12-16T03:00:00+08:00',
      est_arrival_local: '03:00', arrival_zone_label: 'WITA',
    });
  });

  it('can board an intermediate call after midnight on the preceding service date', () => {
    const result = path('2026-12-16T00:29:00+08:00', network(1470, 1620));
    expect(result?.[0]?.waitMin).toBe(1);
    expect(result?.[0]?.edge.minutes).toBe(150);
  });

  it('can wait for a connecting scheduled trip across the WITA midnight boundary', () => {
    const data = network(1380, 1500);
    data.adj.set(2, [{
      kind: 'ride', toStopId: 3, routeId: 1, directionId: 0,
      tripCode: 'connection', validFrom: '2026-01-01', departure: 1530, arrival: 1590,
      minutes: 60, distanceKm: 0, fromCall: 1, toCall: 2,
      departureEstimated: false, arrivalEstimated: false, fareDistanceKm: null,
    }]);
    const result = path('2026-12-15T22:59:00+08:00', data, 1, 3);
    expect(result).toHaveLength(2);
    expect(result?.[1]?.waitMin).toBe(30);
    expect(summary('2026-12-15T22:59:00+08:00', data, 3)).toMatchObject({
      total_est_minutes: 211, est_arrival_at: '2026-12-16T02:30:00+08:00',
      est_arrival_local: '02:30', arrival_zone_label: 'WITA',
    });
  });
});
