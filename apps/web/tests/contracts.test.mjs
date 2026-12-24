import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isOwnReport, isSavedRoute, isReportMessage, isStopsResponse, isSearchResponse,
  readApiJson, readJson, isUpvoteResult, isRegionsResponse, isRoutePlan,
} from '../src/lib/contracts.ts';

test('regions accept legacy metadata but reject invalid coverage and invented confidence', () => {
  const region = { code: 'future', name: 'Future', status: 'active', available_modes: [],
    active_routes_count: 0, active_stops_count: 1 };
  const coverage = { classification: 'limited_corridor', served_active_routes: 1, served_stops: 1,
    inactive_owned_routes: 0, confidence: { scheduled_routes: 0, estimated_time_routes: 0,
      strict_window_routes: 0, assumed_window_routes: 0, active_fare_rules: 0, zero_base_fare_rules: 0,
      headway_verification: 'unknown', fare_verification: 'unknown' } };
  const accepts = value => isRegionsResponse({ regions: [{ ...region, coverage: value }] });
  assert.ok(accepts(undefined));
  assert.ok(accepts(coverage));
  assert.ok(!accepts({ ...coverage, classification: 'complete' }));
  assert.ok(!accepts({ ...coverage, served_stops: -1 }));
  assert.ok(!accepts({ ...coverage, confidence: { ...coverage.confidence, fare_verification: 'verified' } }));
});

test('valid JSON keeps its identity, extra fields, and optional/null values', async () => {
  const payload = { count: 0, stops: [], cached: true, futureField: { preserved: true } };
  const result = await readJson({ json: async () => payload }, isStopsResponse);
  assert.equal(result, payload);
  assert.deepEqual(result.futureField, { preserved: true });
});

test('malformed nested stop data is rejected before it can enter map state', async () => {
  for (const payload of [null, [], { stops: 2 }, { stops: [{ id: 1, mode: 'krl' }] }]) {
    await assert.rejects(readJson({ json: async () => payload }, isStopsResponse), TypeError);
  }
});

test('autocomplete accepts its narrower search DTO without inventing coordinates', () => {
  const stop = { id: 1, code: null, name: 'Unit-test fixture', mode: 'krl', region_code: 'jabodetabek' };
  assert.equal(isSearchResponse({ stops: [stop] }), true);
  assert.equal(isStopsResponse({ stops: [stop] }), false);
});

test('API status distinguishes error envelopes from partial successful report updates', async () => {
  const error = { error: 'Server error', diagnostic: 'preserved' };
  const failure = await readApiJson({ ok: false, json: async () => error }, isUpvoteResult);
  assert.equal(failure.ok, false);
  assert.equal(failure.data, error);
  const update = { report: { id: '7', upvote_count: 3 } };
  const success = await readApiJson({ ok: true, json: async () => update }, isUpvoteResult);
  assert.equal(success.ok, true);
  assert.equal(success.data, update);
  await assert.rejects(readApiJson({ ok: true, json: async () => ({ report: { upvote_count: '3' } }) }, isUpvoteResult), TypeError);
});

test('saved v1 entries retain nullable fares, mode lists, timestamps and legacy extensions', () => {
  const saved = {
    key: '1->2', fromId: '1', toId: '2', modes: ['krl'], estFareIdr: null,
    searchedAt: '2026-12-12T00:00:00Z', legacyExtension: true,
  };
  const own = { id: '7', stopId: '1', category: 'crowding', createdAt: '2026-12-12T00:00:00Z', legacyExtension: true };
  assert.equal(isSavedRoute(saved), true);
  assert.equal(isOwnReport(own), true);
  assert.equal(isSavedRoute({ ...saved, modes: [42] }), false);
  assert.equal(isOwnReport({ ...own, createdAt: null }), false);
  assert.deepEqual([null, saved, 2].filter(isSavedRoute), [saved]);
  assert.deepEqual([null, own, 2].filter(isOwnReport), [own]);
});

test('WebSocket guards ignore unknown/malformed messages and preserve valid removal IDs', () => {
  assert.equal(isReportMessage({ type: 'subscribed_all' }), false);
  assert.equal(isReportMessage({ type: 'new_report', data: { id: 1 } }), false);
  assert.equal(isReportMessage({ type: 'report_removed', stop_id: '3', report_id: 7 }), true);
  assert.equal(isReportMessage({ type: 'report_removed', stop_id: {} }), false);
});

test('RoutePlan guard accepts optional next_service_depart_at and TransferLeg transfer_uncertain while staying backward compatible', () => {
  const stop = { id: 1, code: 'S1', name: 'Stop 1', mode: 'krl', region_code: 'jabodetabek', latitude: -6.2, longitude: 106.8 };
  const legStop = { id: 1, name: 'Stop 1', latitude: -6.2, longitude: 106.8 };
  const transfer = { type: 'transfer', mode: 'walk', from_stop: legStop, to_stop: legStop, stops: [legStop, legStop], est_minutes: 1, walk_distance_m: 0 };
  const route = {
    legs: [{ ...transfer, transfer_uncertain: true, notes: null }],
    total_est_minutes: 1, total_est_fare_idr: 0, transfer_count: 1, total_distance_km: 0,
    normal_est_fare_idr: 0, fare_estimated: false, warnings: [], jaklingko: { applied: false, savings_idr: 0 },
  };
  const basePlan = { origin: stop, destination: stop, routes: [route], next_service_at: '13:00', service_notice: 'notice' };
  assert.equal(isRoutePlan(basePlan), true);
  assert.equal(isRoutePlan({ ...basePlan, depart_at: '2026-12-22T09:00:00+07:00', next_service_depart_at: '2026-12-23T13:00:00+07:00' }), true);
  assert.equal(isRoutePlan({ ...basePlan, next_service_depart_at: null }), true);
  assert.equal(isRoutePlan({ ...basePlan, next_service_depart_at: 12345 }), false);
  assert.equal(isRoutePlan({ ...basePlan, routes: [{ ...route, legs: [{ ...transfer, transfer_uncertain: 'yes' }] }] }), false);
});
