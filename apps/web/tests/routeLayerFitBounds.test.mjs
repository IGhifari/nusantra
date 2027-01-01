import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  getActiveRouteBoundsCoordinates,
  getLegMapCoordinates,
} from '../src/components/map/routeGeometry.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const useRouteLayerSource = fs.readFileSync(
  path.resolve(__dirname, '../src/components/map/useRouteLayer.ts'),
  'utf8',
);
const transitMapSource = fs.readFileSync(
  path.resolve(__dirname, '../src/components/TransitMap.tsx'),
  'utf8',
);

test('MAP-01: getLegMapCoordinates prefers valid GeoJSON LineString geometry and flips [lng, lat] to [lat, lng]', () => {
  const leg = {
    type: 'ride',
    mode: 'krl',
    stops: [
      { id: 1, name: 'A', latitude: -6.1, longitude: 106.8 },
      { id: 2, name: 'B', latitude: -6.2, longitude: 106.9 },
    ],
    geometry: {
      type: 'LineString',
      coordinates: [
        [106.81, -6.11],
        [106.85, -6.15],
        [106.91, -6.21],
      ],
    },
  };

  assert.deepEqual(getLegMapCoordinates(leg), [
    [-6.11, 106.81],
    [-6.15, 106.85],
    [-6.21, 106.91],
  ]);
});

test('MAP-02: getLegMapCoordinates falls back to leg.stops when geometry is absent or invalid', () => {
  const noGeometryLeg = {
    type: 'transfer',
    stops: [
      { id: 1, name: 'A', latitude: -6.21, longitude: 106.82 },
      { id: 2, name: 'B', latitude: -6.22, longitude: 106.83 },
    ],
  };
  const badGeometryLeg = {
    type: 'ride',
    mode: 'mrt',
    stops: [
      { id: 3, name: 'C', latitude: -6.23, longitude: 106.84 },
      { id: 4, name: 'D', latitude: -6.24, longitude: 106.85 },
    ],
    geometry: {
      type: 'LineString',
      coordinates: [[Number.NaN, -6.23], [106.85, -6.24]],
    },
  };

  assert.deepEqual(getLegMapCoordinates(noGeometryLeg), [
    [-6.21, 106.82],
    [-6.22, 106.83],
  ]);
  assert.deepEqual(getLegMapCoordinates(badGeometryLeg), [
    [-6.23, 106.84],
    [-6.24, 106.85],
  ]);
});

test('MAP-03: getActiveRouteBoundsCoordinates aggregates all drawable legs with coordinate parity', () => {
  const route = {
    legs: [
      {
        type: 'ride',
        mode: 'krl',
        stops: [
          { id: 1, name: 'A', latitude: -6.1, longitude: 106.8 },
          { id: 2, name: 'B', latitude: -6.2, longitude: 106.9 },
        ],
        geometry: {
          type: 'LineString',
          coordinates: [
            [106.8, -6.1],
            [106.85, -6.15],
            [106.9, -6.2],
          ],
        },
      },
      {
        type: 'transfer',
        stops: [
          { id: 2, name: 'B', latitude: -6.2, longitude: 106.9 },
          { id: 3, name: 'C', latitude: -6.201, longitude: 106.901 },
        ],
      },
    ],
  };

  assert.deepEqual(getActiveRouteBoundsCoordinates(route), [
    [-6.1, 106.8],
    [-6.15, 106.85],
    [-6.2, 106.9],
    [-6.2, 106.9],
    [-6.201, 106.901],
  ]);
  assert.deepEqual(getActiveRouteBoundsCoordinates(null), []);
  assert.deepEqual(getActiveRouteBoundsCoordinates({ legs: [] }), []);
});

test('MAP-04..05: useRouteLayer does not call map.fitBounds or reset viewport on isDark changes', () => {
  assert.doesNotMatch(useRouteLayerSource, /\bfitBounds\s*\(/);
  assert.doesNotMatch(useRouteLayerSource, /\bgetDesktopPadding\b/);
  assert.doesNotMatch(useRouteLayerSource, /\brouteBounds\b/);
});

test('MAP-06: useRouteLayer preserves geometry, markers, transfer indicators, labels, and dark-mode strokes', () => {
  assert.match(useRouteLayerSource, /createHubIcon/);
  assert.match(useRouteLayerSource, /createStartIcon/);
  assert.match(useRouteLayerSource, /createPinIcon/);
  assert.match(useRouteLayerSource, /tc-pin-label/);
  assert.match(useRouteLayerSource, /tc-route-shape-leg/);
  assert.match(useRouteLayerSource, /positionLabels\(\)/);
  assert.match(useRouteLayerSource, /map\.on\('moveend resize', positionLabels\)/);
  assert.match(useRouteLayerSource, /\},\s*\[mapRef,\s*routeLayerRef,\s*activeRoute,\s*isDark\]\);/);
});

test('MAP-07..08: TransitMap is the single active-route fitBounds owner with sheet/summary padding and maxZoom 14', () => {
  const fitBoundsMatches = transitMapSource.match(/map\.fitBounds\(/g) ?? [];
  assert.equal(fitBoundsMatches.length, 2, 'TransitMap should call map.fitBounds only for activeRoute effect and handleRecenter');
  assert.match(
    transitMapSource,
    /useEffect\(\(\) => \{[\s\S]*?getActiveRouteBoundsCoordinates\(activeRoute\)[\s\S]*?hasFitInitialRef\.current = true;[\s\S]*?map\.fitBounds\(coords,\s*\{[\s\S]*?getDesktopPadding\(sheetSnapRef\.current,\s*hasSummaryCardRef\.current\)[\s\S]*?maxZoom:\s*14[\s\S]*?\}\);[\s\S]*?\},\s*\[activeRoute\]\);/,
  );
});

test('MAP-09: useRouteLayer visually distinguishes verified geometry (solid) from fallback stop-to-stop geometry (dashed) via explicit metadata', () => {
  assert.match(useRouteLayerSource, /Boolean\(leg\.geometry_source\)/);
  assert.match(useRouteLayerSource, /tc-route-fallback-leg/);
  assert.match(useRouteLayerSource, /dashArray:\s*isVerifiedShape\s*\?\s*undefined\s*:\s*'8 6'/);
});
