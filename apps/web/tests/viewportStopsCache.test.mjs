import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildViewportCacheKey,
  createViewportStopsController,
  filterStopsByBbox,
  MAX_VIEWPORT_CACHE_ENTRIES,
  stripLiveStatusFromStops,
} from '../src/lib/viewportStopsCache.ts';

function makeStop(id, overrides = {}) {
  return {
    id,
    code: `S${id}`,
    name: `Stop ${id}`,
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.2,
    longitude: 106.8,
    live_status: null,
    ...overrides,
  };
}

test('CACHE-01: viewport cache hit/miss, filter isolation, LRU refresh, and bounded eviction', () => {
  let clock = 1_000;
  const ctrl = createViewportStopsController({ maxEntries: 3, now: () => clock });
  ctrl.activate();

  const k1 = buildViewportCacheKey('all', 'all', false, '106.7,-6.3,106.9,-6.1');
  const k2 = buildViewportCacheKey('all', 'krl', false, '106.7,-6.3,106.9,-6.1');
  const k3 = buildViewportCacheKey('all', 'all', true, '106.7,-6.3,106.9,-6.1');
  const k4 = buildViewportCacheKey('all', 'all', false, '107.5,-7.0,107.7,-6.8');

  assert.equal(ctrl.getCached(k1), null);

  const h1 = ctrl.beginRequest(k1);
  assert.equal(ctrl.commitSuccess(h1, { stops: [makeStop(1)], totalCount: 1, truncated: false }, false), true);
  clock += 10;

  const h2 = ctrl.beginRequest(k2);
  assert.equal(ctrl.commitSuccess(h2, { stops: [makeStop(2)], totalCount: 1, truncated: false }, false), true);
  clock += 10;

  const h3 = ctrl.beginRequest(k3);
  assert.equal(ctrl.commitSuccess(h3, { stops: [makeStop(3)], totalCount: 1, truncated: false }, false), true);
  clock += 10;

  assert.equal(ctrl.getCacheSize(), 3);
  // Touch k1 so k2 becomes oldest
  assert.equal(ctrl.getCached(k1)?.stops[0].id, 1);

  const h4 = ctrl.beginRequest(k4);
  assert.equal(ctrl.commitSuccess(h4, { stops: [makeStop(4)], totalCount: 1, truncated: false }, false), true);

  assert.equal(ctrl.getCacheSize(), 3);
  assert.equal(ctrl.getCached(k2), null, 'oldest LRU entry should be evicted');
  assert.equal(ctrl.getCached(k1)?.stops[0].id, 1);
  assert.equal(ctrl.getCached(k3)?.stops[0].id, 3);
  assert.equal(ctrl.getCached(k4)?.stops[0].id, 4);
  assert.equal(MAX_VIEWPORT_CACHE_ENTRIES, 16);
});

test('CACHE-02: offline stripping clears live_status including viewport-only stops without mutating input', () => {
  const live = { category: 'disruption', severity: 'gangguan', report_count: 2, latest_at: '2026-12-30T08:00:00Z' };
  const viewportOnlyStop = makeStop(99999, { live_status: live });
  const inListStop = makeStop(10, { live_status: null });

  const stripped = stripLiveStatusFromStops([viewportOnlyStop, inListStop]);
  assert.equal(stripped[0].live_status, null);
  assert.equal(stripped[1].live_status, null);
  assert.equal(viewportOnlyStop.live_status, live, 'original object must not be mutated');

  const bboxFiltered = filterStopsByBbox([viewportOnlyStop, makeStop(50, { latitude: 1.0, longitude: 120.0, live_status: live })], '106.7,-6.3,106.9,-6.1', { stripLive: true });
  assert.equal(bboxFiltered.length, 1);
  assert.equal(bboxFiltered[0].id, 99999);
  assert.equal(bboxFiltered[0].live_status, null);
});

test('CACHE-03 & CACHE-04: offline invalidates cache, aborts pre-offline request, blocks stale writes, and online recovery refetches without WS', () => {
  let clock = 5_000;
  const ctrl = createViewportStopsController({ now: () => clock });
  ctrl.activate();

  const key = buildViewportCacheKey('all', 'all', false, '106.7,-6.3,106.9,-6.1');
  const staleHandle = ctrl.beginRequest(key);
  assert.equal(staleHandle.signal.aborted, false);

  // Transition offline while request is still in-flight
  ctrl.handleOffline();
  assert.equal(staleHandle.signal.aborted, true);
  assert.equal(ctrl.isOffline(), true);
  assert.equal(ctrl.getCacheSize(), 0);
  assert.equal(ctrl.isCurrent(staleHandle), false);

  // Delayed pre-offline response attempts to commit after offline transition
  const live = { category: 'crowding', severity: 'padat', report_count: 3, latest_at: '2026-12-30T08:00:00Z' };
  const staleCommitted = ctrl.commitSuccess(
    staleHandle,
    { stops: [makeStop(99999, { live_status: live })], totalCount: 1, truncated: false },
    false
  );
  assert.equal(staleCommitted, false, 'stale pre-offline response must not repopulate cache');
  assert.equal(ctrl.getCacheSize(), 0);

  // HTTP-only online recovery (no WS required)
  assert.equal(ctrl.requestRecovery(key), true);
  assert.equal(ctrl.isOffline(), false);

  // Even after recovery, the old pre-offline handle still cannot commit
  assert.equal(
    ctrl.commitSuccess(staleHandle, { stops: [makeStop(99999, { live_status: live })], totalCount: 1, truncated: false }, false),
    false
  );

  // Fresh authoritative fetch commits cleanly
  const freshHandle = ctrl.beginRequest(key);
  assert.equal(
    ctrl.commitSuccess(freshHandle, { stops: [makeStop(99999, { live_status: null })], totalCount: 1, truncated: false }, false),
    true
  );
  assert.equal(ctrl.getCached(key)?.stops[0].live_status, null);
});

test('CACHE-05: repeated online and WS reconnect triggers coalesce without duplicate requests', () => {
  let clock = 10_000;
  const ctrl = createViewportStopsController({ coalesceWindowMs: 1500, now: () => clock });
  ctrl.activate();

  const key = buildViewportCacheKey('all', 'all', false, '106.7,-6.3,106.9,-6.1');
  ctrl.handleOffline();

  // First online event triggers recovery
  assert.equal(ctrl.requestRecovery(key), true);
  const recoveryHandle = ctrl.beginRequest(key);

  // Rapid WS reconnect while recovery fetch is still in flight -> coalesced
  assert.equal(ctrl.requestRecovery(key), false);
  assert.equal(recoveryHandle.signal.aborted, false);

  // Recovery fetch finishes
  clock += 200;
  assert.equal(ctrl.commitSuccess(recoveryHandle, { stops: [makeStop(1)], totalCount: 1, truncated: false }, false), true);

  // Another reconnect 300ms later (within 1500ms coalesce window) -> coalesced
  clock += 300;
  assert.equal(ctrl.requestRecovery(key), false);

  // After coalesce window expires, a legitimate later WS reconnect refreshes
  clock += 1600;
  assert.equal(ctrl.requestRecovery(key), true);
});

test('CACHE-06: cancelActive and dispose abort in-flight work and block late writes', () => {
  const ctrl = createViewportStopsController();
  ctrl.activate();

  const key = buildViewportCacheKey('all', 'all', false, '106.7,-6.3,106.9,-6.1');
  const h1 = ctrl.beginRequest(key);
  ctrl.cancelActive();
  assert.equal(h1.signal.aborted, true);
  assert.equal(ctrl.commitSuccess(h1, { stops: [makeStop(1)], totalCount: 1, truncated: false }, false), false);
  assert.equal(ctrl.finishError(h1), false);

  const h2 = ctrl.beginRequest(key);
  ctrl.dispose();
  assert.equal(h2.signal.aborted, true);
  assert.equal(ctrl.commitSuccess(h2, { stops: [makeStop(2)], totalCount: 1, truncated: false }, false), false);
  assert.equal(ctrl.getCacheSize(), 0);
  assert.equal(ctrl.requestRecovery(key), false);
});
