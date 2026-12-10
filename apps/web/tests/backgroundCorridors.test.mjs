import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBackgroundCorridors } from '../src/components/map/backgroundCorridors.mjs';

const shape = (routeId, directionId, coords, mode = 'krl') => ({
  route_id: routeId,
  route_code: String(routeId),
  direction_id: directionId,
  mode,
  geometry: { type: 'LineString', coordinates: coords },
});
const stops = [{ mode: 'krl' }, { mode: 'ka_lokal' }, { mode: 'trans_metro_dewata' }];

test('background draws one direction and each shared edge only once', () => {
  const a = [106.8, -6.1];
  const b = [106.9, -6.2];
  const c = [107.0, -6.3];
  const d = [107.1, -6.4];
  const result = buildBackgroundCorridors(stops, [
    shape(10, 1, [d, c, b, a]),
    shape(10, 0, [a, b, c]),
    shape(11, 0, [a, b, c, d], 'ka_lokal'),
  ]);
  assert.equal(result.length, 2);
  assert.equal(result[0].direction_id, 0);
  assert.deepEqual(result[0].runs, [[[-6.1, 106.8], [-6.2, 106.9], [-6.3, 107.0]]]);
  assert.deepEqual(result[1].runs, [[[-6.3, 107.0], [-6.4, 107.1]]]);
});

test('shared edges in opposite orientation are not drawn twice', () => {
  const a = [115.1, -8.1];
  const b = [115.2, -8.2];
  const c = [115.3, -8.3];
  const result = buildBackgroundCorridors(stops, [
    shape(1, 0, [a, b, c], 'trans_metro_dewata'),
    shape(2, 0, [c, b, a], 'ka_lokal'),
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].runs[0].length, 3);
});

test('no OSM shape means no background line, including when stops are available', () => {
  assert.deepEqual(buildBackgroundCorridors(stops, []), []);
  assert.deepEqual(buildBackgroundCorridors(stops, [shape(1, 0, [[0, 0], [1, 1]], 'mrt')]), []);
});
