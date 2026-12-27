import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLANNER_PREFERENCES,
  arePlannerDefaultsCustomized,
  describeThemeMode,
  formatSortPreferenceLabel,
  summarizeHistoryMetadata,
  summarizeSavedRoutePreferences,
} from '../src/lib/personalizationPresentation.ts';

test('formatSortPreferenceLabel maps valid sort modes and returns null for unknown values', () => {
  assert.equal(formatSortPreferenceLabel('fastest'), 'Tercepat');
  assert.equal(formatSortPreferenceLabel('cheapest'), 'Termurah');
  assert.equal(formatSortPreferenceLabel('fewest_transfers'), 'Minim transit');
  assert.equal(formatSortPreferenceLabel('unknown'), null);
  assert.equal(formatSortPreferenceLabel(undefined), null);
});

test('describeThemeMode and arePlannerDefaultsCustomized reflect actual theme and preference defaults', () => {
  assert.equal(describeThemeMode('light'), 'Terang');
  assert.equal(describeThemeMode('dark'), 'Gelap');
  assert.equal(describeThemeMode('system'), 'Ikuti sistem');
  assert.equal(describeThemeMode('invalid'), 'Ikuti sistem');

  assert.equal(arePlannerDefaultsCustomized(DEFAULT_PLANNER_PREFERENCES), false);
  assert.equal(arePlannerDefaultsCustomized({ sortBy: 'cheapest', avoidDisruptions: false }), true);
  assert.equal(arePlannerDefaultsCustomized({ sortBy: 'fastest', avoidDisruptions: true }), true);
});

test('summarizeSavedRoutePreferences only emits fields actually present on SavedRoute', () => {
  const minimal = summarizeSavedRoutePreferences(
    {
      key: '1->2',
      fromId: '1',
      toId: '2',
      fromName: 'Bogor',
      toName: 'Manggarai',
    },
    10,
  );
  assert.deepEqual(minimal.tags, []);
  assert.equal(minimal.modesSummary, null);
  assert.equal(minimal.sortLabel, null);
  assert.equal(minimal.avoidDisruptions, false);

  const rich = summarizeSavedRoutePreferences(
    {
      key: '1->2',
      fromId: '1',
      toId: '2',
      modes: ['krl', 'mrt', 'transjakarta', 'lrt'],
      sort: 'cheapest',
      avoidDisruptions: true,
    },
    10,
  );
  assert.equal(rich.sortLabel, 'Termurah');
  assert.equal(rich.avoidDisruptions, true);
  assert.match(rich.modesSummary ?? '', /\+2$/);
  assert.equal(rich.tags.length, 3);
  assert.ok(rich.tags.includes('Termurah'));
  assert.ok(rich.tags.includes('Hindari gangguan'));
});

test('summarizeHistoryMetadata formats actual stored duration/fare or falls back honestly', () => {
  assert.equal(
    summarizeHistoryMetadata({
      key: '1->2',
      fromId: '1',
      toId: '2',
      estMinutes: 42,
      estFareIdr: 5000,
    }),
    '~42 mnt · Rp5.000',
  );
  assert.equal(
    summarizeHistoryMetadata({
      key: '1->2',
      fromId: '1',
      toId: '2',
      sort: 'fewest_transfers',
    }),
    'Pencarian terakhir · Minim transit',
  );
  assert.equal(
    summarizeHistoryMetadata({
      key: '1->2',
      fromId: '1',
      toId: '2',
    }),
    'Pencarian terakhir',
  );
});
