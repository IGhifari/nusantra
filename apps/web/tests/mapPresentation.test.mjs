import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveRouteStopRoles,
  buildStopPlannerHref,
  classifyStopMarkerState,
  describeClusterAccessibility,
  extractStopMetadataFacts,
  formatStopDistance,
  hasStopInterchangeMetadata,
  resolveStopRegionLabel,
} from '../src/lib/mapPresentation.ts';

test('operator facts preserve branding and acronyms without exposing slugs', () => {
  const label = operator => extractStopMetadataFacts({ metadata: { operator } })[0]?.value;
  assert.equal(label('trans_wibawa_mukti'), 'BisKita Trans Wibawa Mukti (Kab. Bekasi)');
  assert.equal(label('unknown_operator'), 'Unknown Operator');
  assert.equal(label('lrt_jakarta'), 'LRT Jakarta');
  assert.equal(label('ABC_express'), 'ABC Express');
  assert.equal(label('KAI Commuter'), 'KAI Commuter');
  assert.equal(label(undefined), undefined);
  assert.equal(label('  '), undefined);
});

test('classifyStopMarkerState enforces deterministic visual priority without inventing state', () => {
  assert.equal(classifyStopMarkerState({}), 'normal');
  assert.equal(classifyStopMarkerState({ isNearby: true }), 'nearby');
  assert.equal(classifyStopMarkerState({ routeRole: 'on_route', isNearby: true }), 'on_route');
  assert.equal(classifyStopMarkerState({ hasActiveReport: true, routeRole: 'on_route' }), 'reported');
  assert.equal(classifyStopMarkerState({ routeRole: 'transfer', hasActiveReport: true }), 'transfer');
  assert.equal(classifyStopMarkerState({ routeRole: 'destination', hasActiveReport: true }), 'destination');
  assert.equal(classifyStopMarkerState({ routeRole: 'origin', hasActiveReport: true }), 'origin');
  assert.equal(
    classifyStopMarkerState({ isSelected: true, routeRole: 'origin', hasActiveReport: true }),
    'selected',
  );
});

test('buildActiveRouteStopRoles identifies origin, intermediate, transfer, and destination stops', () => {
  const roles = buildActiveRouteStopRoles({
    legs: [
      {
        type: 'ride',
        mode: 'krl',
        route_id: 1,
        direction_id: 0,
        route_code: 'B',
        route_name: 'KRL Bogor',
        color_hex: '#d92d20',
        distance_km: 12,
        est_wait_minutes: 5,
        est_ride_minutes: 25,
        stop_count: 3,
        from_stop: { id: 10, name: 'Bogor', latitude: -6.59, longitude: 106.79 },
        to_stop: { id: 12, name: 'Manggarai', latitude: -6.21, longitude: 106.85 },
        stops: [
          { id: 10, name: 'Bogor', latitude: -6.59, longitude: 106.79 },
          { id: 11, name: 'Depok', latitude: -6.4, longitude: 106.82 },
          { id: 12, name: 'Manggarai', latitude: -6.21, longitude: 106.85 },
        ],
      },
      {
        type: 'transfer',
        walk_distance_m: 140,
        est_minutes: 3,
        from_stop: { id: 12, name: 'Manggarai', latitude: -6.21, longitude: 106.85 },
        to_stop: { id: 20, name: 'Halte Manggarai', latitude: -6.211, longitude: 106.851 },
        stops: [
          { id: 12, name: 'Manggarai', latitude: -6.21, longitude: 106.85 },
          { id: 20, name: 'Halte Manggarai', latitude: -6.211, longitude: 106.851 },
        ],
      },
      {
        type: 'ride',
        mode: 'transjakarta',
        route_id: 2,
        direction_id: 0,
        route_code: '4',
        route_name: 'TJ Koridor 4',
        color_hex: '#0056a6',
        distance_km: 6,
        est_wait_minutes: 4,
        est_ride_minutes: 18,
        stop_count: 2,
        from_stop: { id: 20, name: 'Halte Manggarai', latitude: -6.211, longitude: 106.851 },
        to_stop: { id: 21, name: 'Dukuh Atas', latitude: -6.2, longitude: 106.82 },
        stops: [
          { id: 20, name: 'Halte Manggarai', latitude: -6.211, longitude: 106.851 },
          { id: 21, name: 'Dukuh Atas', latitude: -6.2, longitude: 106.82 },
        ],
      },
    ],
    total_est_minutes: 55,
    total_est_fare_idr: 8500,
    transfer_count: 1,
    total_distance_km: 18,
  });

  assert.equal(roles.get(10), 'origin');
  assert.equal(roles.get(11), 'on_route');
  assert.equal(roles.get(12), 'transfer');
  assert.equal(roles.get(20), 'transfer');
  assert.equal(roles.get(21), 'destination');
  assert.equal(buildActiveRouteStopRoles(null).size, 0);
});

test('formatStopDistance, describeClusterAccessibility, and interchange helpers handle real and missing inputs safely', () => {
  assert.equal(formatStopDistance(185.4), '185 m');
  assert.equal(formatStopDistance(1450), '1,5 km');
  assert.equal(formatStopDistance(0), '0 m');
  assert.equal(formatStopDistance(null), null);
  assert.equal(formatStopDistance(undefined), null);
  assert.equal(formatStopDistance(-10), null);
  assert.equal(formatStopDistance(Number.NaN), null);

  assert.equal(describeClusterAccessibility(14, false), '14 stasiun dan halte');
  assert.equal(describeClusterAccessibility(14, true), '14 stasiun dan halte (termasuk laporan aktif)');

  assert.equal(hasStopInterchangeMetadata({ metadata: { bus_transit: 'Terminal Bus Manggarai' } }), true);
  assert.equal(hasStopInterchangeMetadata({ metadata: { bus_transit: '   ' } }), false);
  assert.equal(hasStopInterchangeMetadata({ metadata: null }), false);
});

test('resolveStopRegionLabel, extractStopMetadataFacts, and buildStopPlannerHref avoid fabricated fields', () => {
  const regions = [
    {
      code: 'jabodetabek',
      name: 'Jabodetabek',
      status: 'active',
      available_modes: [],
      active_routes_count: 10,
      active_stops_count: 100,
    },
  ];
  assert.equal(resolveStopRegionLabel('jabodetabek', regions), 'Jabodetabek');
  assert.equal(resolveStopRegionLabel('sumatera_utara', regions), 'Sumatera Utara');
  assert.equal(resolveStopRegionLabel('', regions), null);

  const facts = extractStopMetadataFacts({
    metadata: {
      operator: 'KAI Commuter',
      bus_transit: 'Terminal Bus Manggarai',
      notes: '  Stasiun pertukaran utama  ',
      branch: '',
    },
  });
  assert.deepEqual(facts, [
    { label: 'Operator', value: 'KAI Commuter' },
    { label: 'Integrasi & Transit', value: 'Terminal Bus Manggarai' },
    { label: 'Catatan Operasional', value: 'Stasiun pertukaran utama' },
  ]);
  assert.deepEqual(extractStopMetadataFacts({ metadata: null }), []);

  assert.equal(buildStopPlannerHref(42, 'from'), '/?from=42');
  assert.equal(buildStopPlannerHref('99/x', 'to'), '/?to=99%2Fx');
});
