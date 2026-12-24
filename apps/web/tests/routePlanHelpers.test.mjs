import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_ROUTE_MODES,
  getDefaultWibHHMM,
  buildPlanQueryParams,
  applyRouteUrlParams,
  isValidDepartIso,
  isValidDepartAt,
  extractDepartTimeHHMM,
  extractDepartIsoDate,
} from '../src/lib/routePlanHelpers.ts';

test('applyRouteUrlParams serializes origin, destination, modes, sort, route, departAt, and avoidDisruptions', () => {
  const base = new URL('http://localhost:3100/?utm=keep');
  const out = applyRouteUrlParams(base, {
    fromId: 10,
    toId: 20,
    modes: ['krl', 'mrt'],
    availableModes: ALL_ROUTE_MODES,
    sortBy: 'cheapest',
    routeIdx: 2,
    departAt: '08:30',
    avoidDisruptions: true,
  });

  assert.equal(out.searchParams.get('utm'), 'keep');
  assert.equal(out.searchParams.get('from'), '10');
  assert.equal(out.searchParams.get('to'), '20');
  assert.equal(out.searchParams.get('modes'), 'krl,mrt');
  assert.equal(out.searchParams.get('sort'), 'cheapest');
  assert.equal(out.searchParams.get('route'), '2');
  assert.equal(out.searchParams.get('at'), '08:30');
  assert.equal(out.searchParams.get('avoid_disruptions'), '1');
});

test('applyRouteUrlParams omits default values and deletes stale route params', () => {
  const base = new URL('http://localhost:3100/?from=1&to=2&modes=krl&sort=cheapest&route=3&at=07:00&avoid_disruptions=1&keep=yes');
  const out = applyRouteUrlParams(base, {
    fromId: 5,
    toId: 6,
    modes: ALL_ROUTE_MODES,
    availableModes: ALL_ROUTE_MODES,
    sortBy: 'fastest',
    routeIdx: 0,
    departAt: 'invalid',
    avoidDisruptions: false,
  });

  assert.equal(out.searchParams.get('keep'), 'yes');
  assert.equal(out.searchParams.get('from'), '5');
  assert.equal(out.searchParams.get('to'), '6');
  assert.equal(out.searchParams.get('modes'), null);
  assert.equal(out.searchParams.get('sort'), null);
  assert.equal(out.searchParams.get('route'), null);
  assert.equal(out.searchParams.get('at'), null);
  assert.equal(out.searchParams.get('avoid_disruptions'), null);
});

test('applyRouteUrlParams clears all route params while preserving unrelated query params', () => {
  const base = new URL('http://localhost:3100/?from=1&to=2&modes=krl&sort=cheapest&route=1&at=09:00&avoid_disruptions=1&ref=share');
  const cleared = applyRouteUrlParams(base, { clear: true });

  assert.equal(cleared.searchParams.get('ref'), 'share');
  for (const key of ['from', 'to', 'modes', 'sort', 'route', 'at', 'avoid_disruptions']) {
    assert.equal(cleared.searchParams.get(key), null);
  }
});


test('departure defaults use the supplied canonical timezone and preserve HH:MM serialization', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-16T00:30:00Z') });
  assert.equal(getDefaultWibHHMM('Asia/Jakarta'), '07:30');
  assert.equal(getDefaultWibHHMM('Asia/Makassar'), '08:30');
  const params = buildPlanQueryParams({ fromId: 1, toId: 2, modes: [], availableModes: [], sortBy: 'fastest', departAt: '08:00', avoidDisruptions: false });
  assert.equal(params.get('depart_at'), '08:00');
  assert.equal(params.has('departureTime'), false);
});

test('offset-aware ISO departAt timestamps validate calendar dates and preserve local clock/date without browser TZ shift', () => {
  assert.equal(isValidDepartIso('2026-12-23T13:00:00+07:00'), true);
  assert.equal(isValidDepartIso('2026-12-29T13:00:00+09:00'), true);
  assert.equal(isValidDepartIso('2027-01-01T05:30:00+08:00'), true);
  assert.equal(isValidDepartIso('2026-02-30T10:00:00+07:00'), false);
  assert.equal(isValidDepartIso('2026-12-23T13:00:00'), false);
  assert.equal(isValidDepartAt('08:30'), true);
  assert.equal(isValidDepartAt('2026-12-23T13:00:00+07:00'), true);
  assert.equal(isValidDepartAt('invalid'), false);
  assert.equal(extractDepartTimeHHMM('2026-12-29T13:00:00+09:00'), '13:00');
  assert.equal(extractDepartIsoDate('2026-12-29T13:00:00+09:00'), '2026-12-29');

  const out = applyRouteUrlParams(new URL('http://localhost:3100/'), {
    fromId: 1, toId: 2, modes: ALL_ROUTE_MODES, availableModes: ALL_ROUTE_MODES,
    sortBy: 'fastest', departAt: '2026-12-23T13:00:00+07:00',
  });
  assert.equal(out.searchParams.get('at'), '2026-12-23T13:00:00+07:00');
});
