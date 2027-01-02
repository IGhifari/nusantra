import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const rideLegRowSource = readFileSync(
  new URL('../src/components/timeline/RideLegRow.tsx', import.meta.url),
  'utf8',
);
const plannerEndpointsSource = readFileSync(
  new URL('../src/components/planner/PlannerEndpoints.tsx', import.meta.url),
  'utf8',
);
const useRouteLayerSource = readFileSync(
  new URL('../src/components/map/useRouteLayer.ts', import.meta.url),
  'utf8',
);

test('UX-241-01: RideLegRow discloses fallback map geometry textually when leg.geometry_source is absent', () => {
  assert.match(rideLegRowSource, /!leg\.geometry_source/);
  assert.match(rideLegRowSource, /Jalur peta perkiraan/);
  assert.match(useRouteLayerSource, /tc-route-fallback-leg/);
  assert.match(useRouteLayerSource, /tc-route-shape-leg/);
});

test('UX-241-02: PlannerEndpoints disables swap button with accessible hint when both origin and destination are empty', () => {
  assert.match(plannerEndpointsSource, /disabled=\{!fromId && !toId\}/);
  assert.match(plannerEndpointsSource, /Pilih asal atau tujuan terlebih dahulu untuk menukar/);
});
