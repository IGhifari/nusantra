import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_ROUTE_MODES,
  isValidStopIdParam,
  parseRouteUrlParams,
  parseSingleStopUrlParams,
} from '../src/lib/routePlanHelpers.ts';
import { createRouteStartupCoordinator } from '../src/lib/routeStartup.ts';

test('START-01/04/06: parseRouteUrlParams validates stop IDs, modes, sort, departure, and avoidance', () => {
  const valid = parseRouteUrlParams(
    ALL_ROUTE_MODES,
    '?from=10&to=25&modes=krl,mrt,invalid_mode&sort=cheapest&route=1&at=08:30&avoid_disruptions=1'
  );
  assert.deepEqual(valid, {
    from: '10',
    to: '25',
    modes: ['krl', 'mrt'],
    routeIdx: 1,
    departAt: '08:30',
    sortBy: 'cheapest',
    avoidDisruptions: true,
  });

  const isoDepart = parseRouteUrlParams(
    ALL_ROUTE_MODES,
    '?from=10&to=25&at=2026-12-30T08:30:00%2B08:00&avoid_disruptions=0'
  );
  assert.equal(isoDepart?.departAt, '2026-12-30T08:30:00+08:00');
  assert.equal(isoDepart?.avoidDisruptions, false);

  // Dynamic-now when at= is omitted or invalid
  const dynamicNow = parseRouteUrlParams(ALL_ROUTE_MODES, '?from=10&to=25&at=99:99');
  assert.equal(dynamicNow?.departAt, null);

  // Invalid or incomplete shared links return null safely
  assert.equal(parseRouteUrlParams(ALL_ROUTE_MODES, '?from=abc&to=-99999&modes=ufo&sort=bad'), null);
  assert.equal(parseRouteUrlParams(ALL_ROUTE_MODES, '?from=10'), null);
  assert.equal(parseRouteUrlParams(ALL_ROUTE_MODES, '?to=25'), null);
  assert.equal(parseRouteUrlParams(ALL_ROUTE_MODES, '?from=10&to=10'), null);
  assert.equal(parseRouteUrlParams(ALL_ROUTE_MODES, '?from=0&to=25'), null);

  assert.equal(isValidStopIdParam('123'), true);
  assert.equal(isValidStopIdParam('0'), false);
  assert.equal(isValidStopIdParam('-5'), false);
  assert.equal(isValidStopIdParam('abc'), false);

  assert.deepEqual(parseSingleStopUrlParams('?from=12&to=abc'), { from: '12', to: null });
  assert.deepEqual(parseSingleStopUrlParams('?from=abc&to=-99999'), { from: null, to: null });
});

test('START-02: claiming a deep-link prevents duplicate plans and blocks delayed default overwrite', () => {
  const coordinator = createRouteStartupCoordinator();
  const parsed = parseRouteUrlParams(ALL_ROUTE_MODES, '?from=10&to=25&at=08:00');
  assert.ok(parsed);

  const firstClaim = coordinator.tryClaimDeepLink(parsed);
  assert.deepEqual(firstClaim, parsed);
  assert.equal(coordinator.hasClaimedDeepLink(), true);

  // Re-running effect cannot claim a second initial plan
  assert.equal(coordinator.tryClaimDeepLink(parsed), null);

  // Delayed national stop-list resolution cannot overwrite with defaults
  assert.equal(coordinator.tryClaimDefaults('1', '2', { from: null, to: null }), null);
  assert.equal(coordinator.hasClaimedDefaults(), false);
});

test('START-03: no shared route preserves ordinary default initialization once', () => {
  const coordinator = createRouteStartupCoordinator();
  assert.equal(coordinator.tryClaimDeepLink(null), null);

  const defaults = coordinator.tryClaimDefaults('1', '2', { from: '12', to: null });
  assert.deepEqual(defaults, { from: '12', to: '2' });
  assert.equal(coordinator.hasClaimedDefaults(), true);

  // Second call is ignored
  assert.equal(coordinator.tryClaimDefaults('1', '2', { from: null, to: null }), null);
});

test('START-05: user interaction supersedes pending deep-link and default startup claims', () => {
  const coordinator = createRouteStartupCoordinator();
  coordinator.markUserInteraction();
  assert.equal(coordinator.hasUserInteracted(), true);

  const parsed = parseRouteUrlParams(ALL_ROUTE_MODES, '?from=10&to=25&at=08:00');
  assert.equal(coordinator.tryClaimDeepLink(parsed), null);
  assert.equal(coordinator.tryClaimDefaults('1', '2', { from: null, to: null }), null);
});
