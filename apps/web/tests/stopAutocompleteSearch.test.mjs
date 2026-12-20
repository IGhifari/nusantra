import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStopSearchParams,
  filterLocalStops,
  getLocalMatchRank,
  LOCAL_DISPLAY_LIMIT,
  orderRegionCodes,
  REMOTE_SEARCH_DEBOUNCE_MS,
  REMOTE_SEARCH_LIMIT,
  REMOTE_SEARCH_MIN_CHARS,
} from '../src/hooks/useStopAutocompleteSearch.ts';

test('orderRegionCodes prioritizes activeRegionCode and deduplicates entries', () => {
  assert.deepEqual(orderRegionCodes(['bandung_raya', 'jabodetabek', 'bandung_raya'], 'jabodetabek'), [
    'jabodetabek',
    'bandung_raya',
  ]);
  assert.deepEqual(orderRegionCodes(null, 'aceh'), ['aceh']);
  assert.deepEqual(orderRegionCodes([], null), []);
});

test('filterLocalStops ranks exact, prefix, and substring matches with region tie-breaking', () => {
  const stops = [
    { id: 1, code: 'B09', name: 'Manggarai', mode: 'krl', region_code: 'jabodetabek' },
    { id: 2, code: 'TJ1', name: 'Terminal Manggarai', mode: 'transjakarta', region_code: 'jabodetabek' },
    { id: 3, code: 'M01', name: 'Manggarai Barat', mode: 'mrt', region_code: 'bandung_raya' },
    { id: 4, code: 'B26', name: 'Bogor', mode: 'krl', region_code: 'jabodetabek' },
  ];

  assert.equal(getLocalMatchRank(stops[0], 'b09'), 0);
  assert.equal(getLocalMatchRank(stops[0], 'mangg'), 1);
  assert.equal(getLocalMatchRank(stops[1], 'mangg'), 2);

  const ranked = filterLocalStops(stops, 'manggarai', false, ['jabodetabek', 'bandung_raya']);
  assert.deepEqual(
    ranked.map((s) => s.id),
    [1, 3, 2]
  );

  // Showing selected text returns top LOCAL_DISPLAY_LIMIT unfiltered slice
  const showingSelected = filterLocalStops(stops, 'manggarai', true, ['jabodetabek']);
  assert.equal(showingSelected.length, Math.min(stops.length, LOCAL_DISPLAY_LIMIT));
});

test('buildStopSearchParams preserves query, limit, optional regions and mode parameters', () => {
  assert.equal(REMOTE_SEARCH_MIN_CHARS, 2);
  assert.equal(REMOTE_SEARCH_DEBOUNCE_MS, 200);
  assert.equal(REMOTE_SEARCH_LIMIT, 25);

  const full = buildStopSearchParams('Manggarai', 'jabodetabek,bandung_raya', 'krl');
  assert.equal(full.get('q'), 'Manggarai');
  assert.equal(full.get('limit'), '25');
  assert.equal(full.get('regions'), 'jabodetabek,bandung_raya');
  assert.equal(full.get('mode'), 'krl');

  const minimal = buildStopSearchParams('Bogor', '', '');
  assert.equal(minimal.get('q'), 'Bogor');
  assert.equal(minimal.has('regions'), false);
  assert.equal(minimal.has('mode'), false);
});
