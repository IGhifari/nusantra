import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNearbyStopsUrl,
  fetchNearbyStops,
  selectNearestOriginStop,
} from '../src/lib/nearbyStops.ts';
import { SUPPORTED_REGION_CODES } from '../src/hooks/useUnifiedNetwork.ts';

function makeStop(overrides) {
  return {
    id: 1,
    code: 'ST1',
    name: 'Stasiun Uji',
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.2,
    longitude: 106.8,
    distance_m: 150,
    ...overrides,
  };
}

test('buildNearbyStopsUrl emits a single multi-region URL with deduplicated supported regions', () => {
  const url = buildNearbyStopsUrl({
    apiUrl: 'http://localhost:4100',
    lat: -6.175392,
    lng: 106.827153,
    radius: 3000,
    limit: 20,
    regionCodes: [...SUPPORTED_REGION_CODES, 'jabodetabek', 'bali'],
  });

  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/api/stops/nearby');
  assert.equal(parsed.searchParams.get('lat'), '-6.175392');
  assert.equal(parsed.searchParams.get('lng'), '106.827153');
  assert.equal(parsed.searchParams.get('radius'), '3000');
  assert.equal(parsed.searchParams.get('limit'), '20');
  assert.equal(parsed.searchParams.get('region'), null);
  const regions = parsed.searchParams.get('regions')?.split(',') ?? [];
  assert.equal(regions.length, SUPPORTED_REGION_CODES.length);
  assert.deepEqual(regions, [...SUPPORTED_REGION_CODES]);
});

test('buildNearbyStopsUrl emits regions=all when national regionsParam is requested', () => {
  const url = buildNearbyStopsUrl({
    apiUrl: 'http://localhost:4100',
    lat: -6.175392,
    lng: 106.827153,
    radius: 5000,
    limit: 50,
    regionsParam: 'all',
  });

  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/api/stops/nearby');
  assert.equal(parsed.searchParams.get('regions'), 'all');
  assert.equal(parsed.searchParams.get('region'), null);
});

test('fetchNearbyStops issues exactly one HTTP request and sorts stops nearest-first', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        count: 2,
        stops: [
          makeStop({ id: 2, name: 'Lebih Jauh', distance_m: 420 }),
          makeStop({ id: 1, name: 'Terdekat', distance_m: 120 }),
        ],
      }),
    };
  };

  const stops = await fetchNearbyStops({
    apiUrl: 'http://localhost:4100',
    lat: -6.2,
    lng: 106.8,
    radius: 3000,
    limit: 20,
    regionCodes: SUPPORTED_REGION_CODES,
    fetchImpl: mockFetch,
    fallbackError: 'Gagal memuat data perhentian terdekat.',
  });

  assert.equal(calls.length, 1);
  assert.deepEqual(
    stops.map((s) => s.id),
    [1, 2]
  );
});

test('fetchNearbyStops handles empty responses, HTTP 429 rate limits, and server errors', async () => {
  const emptyStops = await fetchNearbyStops({
    apiUrl: 'http://localhost:4100',
    lat: 0,
    lng: 120,
    radius: 5000,
    limit: 50,
    regionCodes: SUPPORTED_REGION_CODES,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ count: 0, stops: [] }),
    }),
    fallbackError: 'Fallback',
  });
  assert.deepEqual(emptyStops, []);

  await assert.rejects(
    fetchNearbyStops({
      apiUrl: 'http://localhost:4100',
      lat: -6.2,
      lng: 106.8,
      radius: 3000,
      limit: 20,
      regionCodes: SUPPORTED_REGION_CODES,
      fetchImpl: async () => ({
        ok: false,
        status: 429,
        json: async () => ({ error: 'Terlalu banyak permintaan.' }),
      }),
      fallbackError: 'Fallback',
    }),
    /Terlalu banyak permintaan/
  );

  await assert.rejects(
    fetchNearbyStops({
      apiUrl: 'http://localhost:4100',
      lat: -6.2,
      lng: 106.8,
      radius: 3000,
      limit: 20,
      regionCodes: SUPPORTED_REGION_CODES,
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        json: async () => ({}),
      }),
      fallbackError: 'Gagal memuat data perhentian terdekat.',
    }),
    /Gagal memuat data perhentian terdekat/
  );
});

test('fetchNearbyStops forwards AbortSignal for cancellation', async () => {
  const controller = new AbortController();
  let receivedSignal;
  const mockFetch = async (_url, init) => {
    receivedSignal = init?.signal;
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  };

  controller.abort();
  await assert.rejects(
    fetchNearbyStops({
      apiUrl: 'http://localhost:4100',
      lat: -6.2,
      lng: 106.8,
      radius: 3000,
      limit: 20,
      regionCodes: SUPPORTED_REGION_CODES,
      signal: controller.signal,
      fetchImpl: mockFetch,
      fallbackError: 'Fallback',
    }),
    /Aborted/
  );
  assert.equal(receivedSignal, controller.signal);
});

test('selectNearestOriginStop prefers selectedModes and falls back to nearest stop or null', () => {
  const stops = [
    makeStop({ id: 10, mode: 'transjakarta', distance_m: 100 }),
    makeStop({ id: 20, mode: 'mrt', distance_m: 250 }),
  ];

  assert.equal(selectNearestOriginStop(stops, ['mrt'])?.id, 20);
  assert.equal(selectNearestOriginStop(stops, ['krl'])?.id, 10);
  assert.equal(selectNearestOriginStop([], ['krl']), null);
});
