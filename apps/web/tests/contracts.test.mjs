import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isOwnReport, isSavedRoute, isReportMessage, isStopsResponse, isSearchResponse,
  readApiJson, readJson, isUpvoteResult,
} from '../src/lib/contracts.ts';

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
