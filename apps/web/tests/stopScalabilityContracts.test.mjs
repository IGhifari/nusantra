import test from 'node:test';
import assert from 'node:assert/strict';
import { isStopsResponse } from '../src/lib/contracts.ts';
import { buildServiceWorkerScript } from '../src/lib/swScript.ts';

test('isStopsResponse accepts additive completeness and cursor metadata', () => {
  assert.equal(
    isStopsResponse({
      count: 1,
      total_count: 5001,
      has_more: true,
      truncated: true,
      next_cursor: 'WzAsImtybCIsIkJvZ29yIiw1XQ',
      stops: [
        {
          id: '1',
          code: 'B26',
          name: 'Bogor',
          mode: 'krl',
          region_code: 'jabodetabek',
          latitude: -6.595,
          longitude: 106.79,
        },
      ],
    }),
    true
  );

  assert.equal(isStopsResponse({ count: 0, total_count: 0, has_more: false, truncated: false, next_cursor: null, stops: [] }), true);
  assert.equal(isStopsResponse({ total_count: 'bad' }), false);
});

test('service worker excludes bbox and cursor stop queries from offline STOPS_CACHE', () => {
  const sw = buildServiceWorkerScript('test-build');
  assert.match(sw, /url\.searchParams\.has\('bbox'\)/);
  assert.match(sw, /url\.searchParams\.has\('cursor'\)/);
  assert.match(sw, /url\.searchParams\.has\('q'\)/);
  assert.match(sw, /url\.searchParams\.has\('has_reports'\)/);
});
