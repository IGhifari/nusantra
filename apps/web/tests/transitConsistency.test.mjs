import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isBusMode,
  isRailMode,
  MODE_ORDER,
  TRANSIT_MODE_CATEGORY,
  TRANSIT_MODES,
} from '@transit/shared';
import { countStopsByMode } from '../src/lib/stopCounts.ts';

test('shared MODE_ORDER and TRANSIT_MODE_CATEGORY cover all canonical transit modes consistently', () => {
  const allModes = Object.values(TRANSIT_MODES);
  assert.equal(MODE_ORDER.length, allModes.length);
  assert.equal(Object.keys(TRANSIT_MODE_CATEGORY).length, allModes.length);

  // Specifically verify previously inconsistent modes from Finding #10
  for (const busMode of [
    'damri',
    'trans_metro_dewata',
    'trans_sarbagita',
    'bus_antarkota',
    'trans_metro_pekanbaru',
    'bacitra',
    'trans_banjarbakula',
  ]) {
    assert.equal(isBusMode(busMode), true, `${busMode} should be classified as bus`);
    assert.equal(isRailMode(busMode), false);
  }

  assert.equal(isRailMode('ka_bandara'), true);
  assert.equal(isBusMode('ka_bandara'), false);
  assert.equal(TRANSIT_MODE_CATEGORY.kapal_feri, 'ferry');
  assert.equal(isBusMode('kapal_feri'), false);
  assert.equal(isRailMode('kapal_feri'), false);
  assert.equal(isBusMode('unknown_mode'), false);
  assert.equal(isRailMode('unknown_mode'), false);
});

test('countStopsByMode initializes all modes to zero and preserves tj alias', () => {
  const empty = countStopsByMode([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.reported, 0);
  assert.equal(empty.tj, 0);
  for (const mode of MODE_ORDER) {
    assert.equal(empty[mode], 0);
  }
});

test('countStopsByMode counts mixed modes accurately and does not misclassify unknown modes as tj', () => {
  const stops = [
    { id: 1, mode: 'krl', live_status: { category: 'crowding', severity: 'ramai', report_count: 1, latest_at: null } },
    { id: 2, mode: 'transjakarta', live_status: null },
    { id: 3, mode: 'transjakarta', live_status: null },
    { id: 4, mode: 'trans_metro_dewata', live_status: null },
    { id: 5, mode: 'ka_bandara', live_status: null },
    { id: 6, mode: 'kapal_feri', live_status: null },
    { id: 7, mode: 'unexpected_future_mode', live_status: null },
  ];

  const counts = countStopsByMode(stops);
  assert.equal(counts.total, 7);
  assert.equal(counts.reported, 1);
  assert.equal(counts.krl, 1);
  assert.equal(counts.transjakarta, 2);
  assert.equal(counts.tj, 2); // Legacy alias matches transjakarta, NOT incremented by unknown mode!
  assert.equal(counts.trans_metro_dewata, 1);
  assert.equal(counts.ka_bandara, 1);
  assert.equal(counts.kapal_feri, 1);
  assert.equal(counts.mrt, 0);
});
