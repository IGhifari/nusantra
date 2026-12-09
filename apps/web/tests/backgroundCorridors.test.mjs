import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBackgroundCorridors } from '../src/components/map/backgroundCorridors.mjs';

const point = (code, latitude, longitude, mode = 'krl') =>
  ({ id: code, code, latitude, longitude, mode });
const shape = (routeId, directionId, stopPoints, mode = 'krl') => ({
  route_id: routeId,
  route_code: String(routeId),
  direction_id: directionId,
  mode,
  stop_points: stopPoints,
  geometry: { type: 'LineString', coordinates: stopPoints.map(([lat, lng]) => [lng, lat]) },
});

test('one direction per route; shaped and shared fallback edges disappear, uncovered edges remain', () => {
  const a = point('A', -6.1, 106.8);
  const b = point('B', -6.2, 106.9);
  const c = point('C', -6.3, 107.0);
  const d = point('D', -6.4, 107.1);
  const corridor = { id: 'main', mode: 'krl', codes: ['A', 'B', 'C', 'D'] };
  const secondary = { id: 'shared', mode: 'krl', codes: ['A', 'B'] };
  const coords = [[a.latitude, a.longitude], [b.latitude, b.longitude], [c.latitude, c.longitude]];
  const result = buildBackgroundCorridors([a, b, c, d], [
    shape(10, 1, [...coords].reverse()),
    shape(10, 0, coords),
    shape(11, 0, coords),
  ], [corridor, secondary]);
  assert.equal(result.shapes.length, 1);
  assert.equal(result.shapes[0].direction_id, 0);
  assert.deepEqual(result.fallback.map(({ coords: segment }) => segment), [
    [[c.latitude, c.longitude], [d.latitude, d.longitude]],
  ]);
});

test('unshaped routes retain a single stop-based fallback edge', () => {
  const a = point('A', -8.1, 115.1, 'ka_lokal');
  const b = point('B', -8.2, 115.2, 'ka_lokal');
  const corridor = { id: 'unshaped', mode: 'ka_lokal', codes: ['A', 'B'] };
  const result = buildBackgroundCorridors([a, b], [], [corridor, corridor]);
  assert.equal(result.shapes.length, 0);
  assert.equal(result.fallback.length, 1);
});

test('another mode sharing physical stops does not draw a straight line over a shape', () => {
  const stops = [point('R1', -6.1, 106.8, 'ka_lokal'), point('R2', -6.2, 106.9, 'ka_lokal'),
    point('S1', -6.1, 106.8, 'krl')];
  const curved = shape(20, 0, [[-6.1, 106.8], [-6.15, 106.83], [-6.2, 106.9]]);
  const result = buildBackgroundCorridors(stops, [curved], [
    { id: 'shared-rail', mode: 'ka_lokal', codes: ['R1', 'R2'] },
  ]);
  assert.equal(result.fallback.length, 0);
});
