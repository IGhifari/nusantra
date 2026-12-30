import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_ROUTE_MODES,
  applyRouteUrlParams,
} from '../src/lib/routePlanHelpers.ts';
import {
  createPlannerRequestLifecycle,
  executeDisruptionReplanRequest,
  executePlanRequest,
  isAbortError,
} from '../src/lib/routePlanLifecycle.ts';

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeStop(id, name) {
  return {
    id,
    code: `S${id}`,
    name,
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.2 - Number(id) * 0.01,
    longitude: 106.8 + Number(id) * 0.01,
  };
}

function makeRoutePlan(fromId, toId, routeName = 'Bogor Line', extraStops = []) {
  const origin = makeStop(fromId, `Stop ${fromId}`);
  const destination = makeStop(toId, `Stop ${toId}`);
  const midStops = extraStops.map((id) => makeStop(id, `Stop ${id}`));
  return {
    origin,
    destination,
    routes: [
      {
        legs: [
          {
            type: 'ride',
            mode: 'krl',
            route_id: Number(fromId) * 100 + Number(toId),
            direction_id: 0,
            route_code: 'B',
            route_name: routeName,
            color_hex: '#e11d48',
            from_stop: origin,
            to_stop: destination,
            stops: [origin, ...midStops, destination],
            distance_km: 8.5,
            est_wait_minutes: 5,
            est_ride_minutes: 15,
            stop_count: 2 + midStops.length,
          },
        ],
        total_est_minutes: 20,
        total_est_fare_idr: 3000,
        transfer_count: 0,
        total_distance_km: 8.5,
        normal_est_fare_idr: 3000,
        fare_estimated: false,
        warnings: [],
        jaklingko: { applied: false, savings_idr: 0 },
      },
    ],
  };
}

function makeJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function createHarness(fetchImpl, { online = true, mobile = false } = {}) {
  const lifecycle = createPlannerRequestLifecycle();
  const state = {
    planning: false,
    replanning: false,
    result: null,
    selectedRouteIdx: 0,
    planError: '',
    modeHint: '',
    revealResults: false,
    online,
    syncedUrls: [],
    planSuccessCalls: [],
    planningHistory: [],
    replanningHistory: [],
    currentUrl: new URL('http://localhost:3100/'),
  };

  const deps = {
    apiUrl: 'http://localhost:4100',
    fetchImpl,
    isOnline: () => state.online,
    isMobileViewport: () => mobile,
    isPlanning: () => state.planning,
    setPlanning: (val) => {
      state.planning = val;
      state.planningHistory.push(val);
    },
    setReplanning: (val) => {
      state.replanning = val;
      state.replanningHistory.push(val);
    },
    setResult: (val) => {
      state.result = val;
    },
    setSelectedRouteIdx: (idx) => {
      state.selectedRouteIdx = idx;
    },
    setPlanError: (msg) => {
      state.planError = msg;
    },
    setModeHint: (msg) => {
      state.modeHint = msg;
    },
    setRevealResults: (val) => {
      state.revealResults = val;
    },
    syncUrl: (urlState) => {
      state.syncedUrls.push(urlState);
      state.currentUrl = applyRouteUrlParams(state.currentUrl, urlState);
    },
    onPlanSuccess: (plan, request) => {
      state.planSuccessCalls.push({ plan, request });
    },
  };

  const plan = (srcId, dstId, overrides = {}) =>
    executePlanRequest(
      lifecycle,
      {
        srcId,
        dstId,
        selectedModes: [...ALL_ROUTE_MODES],
        availableModes: ALL_ROUTE_MODES,
        sortBy: 'fastest',
        activeDepartAt: null,
        avoidDisruptions: false,
        overrides,
      },
      deps
    );

  const replan = (affectedStopId) =>
    executeDisruptionReplanRequest(
      lifecycle,
      {
        completed: state.result?.request ?? null,
        availableModes: ALL_ROUTE_MODES,
        affectedStopId,
      },
      deps
    );

  const reset = () => {
    state.revealResults = false;
    lifecycle.reset();
    deps.setPlanning(false);
    deps.setReplanning(false);
    deps.setResult(null);
    deps.setPlanError('');
    deps.setSelectedRouteIdx(0);
    deps.syncUrl({ clear: true });
  };

  return { lifecycle, state, deps, plan, replan, reset };
}

test('PLAN-01: normal route planning succeeds with AbortSignal, frozen snapshot, URL sync, and callback', async () => {
  const requests = [];
  const planA = makeRoutePlan(1, 2, 'Bogor Line');
  const h = createHarness(async (url, init) => {
    requests.push({ url, signal: init?.signal });
    return makeJsonResponse(planA, 200);
  });

  const outcome = await h.plan('1', '2', { sortBy: 'cheapest', departAt: '08:00' });

  assert.equal(outcome.status, 'ok');
  assert.equal(requests.length, 1);
  assert.ok(requests[0].signal instanceof AbortSignal);
  assert.equal(requests[0].signal.aborted, false);
  assert.equal(h.state.planning, false);
  assert.equal(h.state.planError, '');
  assert.equal(h.state.result?.plan.origin.id, 1);
  assert.equal(h.state.result?.plan.destination.id, 2);
  assert.equal(Object.isFrozen(h.state.result?.request), true);
  assert.equal(h.state.result?.request?.sortBy, 'cheapest');
  assert.equal(h.state.result?.request?.departAt, '08:00');
  assert.equal(h.state.syncedUrls.length, 1);
  assert.equal(h.state.planSuccessCalls.length, 1);
  assert.equal(h.lifecycle.isInFlight(), false);
});

test('PLAN-02: starting request B while request A is pending aborts A and supersedes it', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].signal.aborted, false);
  assert.equal(h.state.planning, true);

  const reqB = h.plan('3', '4');
  assert.equal(pending.length, 2);
  assert.equal(pending[0].signal.aborted, true, 'Request A must be aborted when request B starts');
  assert.equal(pending[1].signal.aborted, false, 'Request B must remain active');

  const abortErr = new DOMException('Aborted', 'AbortError');
  pending[0].deferred.reject(abortErr);
  const resA = await reqA;
  assert.equal(resA.status, 'superseded');

  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(3, 4, 'Cikarang Line'), 200));
  const resB = await reqB;
  assert.equal(resB.status, 'ok');
  assert.equal(h.state.result?.plan.origin.id, 3);
  assert.equal(h.state.result?.plan.destination.id, 4);
  assert.equal(h.state.planError, '');
});

test('PLAN-03: late response A cannot replace completed response B even if A resolves after B', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2', { sortBy: 'fastest' });
  const reqB = h.plan('10', '20', { sortBy: 'cheapest' });

  // B completes first
  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(10, 20, 'Winner Route'), 200));
  const resB = await reqB;
  assert.equal(resB.status, 'ok');
  assert.equal(h.state.result?.plan.routes[0].legs[0].route_name, 'Winner Route');

  // A resolves late with valid 200 JSON (simulating fetch that ignored abort)
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Stale Route'), 200));
  const resA = await reqA;
  assert.equal(resA.status, 'superseded');

  // Winner B must remain intact
  assert.equal(h.state.result?.plan.origin.id, 10);
  assert.equal(h.state.result?.plan.destination.id, 20);
  assert.equal(h.state.result?.plan.routes[0].legs[0].route_name, 'Winner Route');
  assert.equal(h.state.planSuccessCalls.length, 1);
  assert.equal(h.state.planSuccessCalls[0].request.fromId, '10');
});

test('PLAN-04: AbortError does not display an incorrect failure message', async () => {
  assert.equal(isAbortError(new DOMException('The operation was aborted.', 'AbortError')), true);
  assert.equal(isAbortError(new Error('Network error')), false);

  const h = createHarness(async () => {
    throw new DOMException('The operation was aborted.', 'AbortError');
  });

  const outcome = await h.plan('1', '2');
  assert.equal(outcome.status, 'superseded');
  assert.equal(h.state.planError, '');
  assert.equal(h.state.planning, false);
});

test('PLAN-05: a superseded request finally block cannot clear request B loading state', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2');
  const reqB = h.plan('3', '4');
  assert.equal(h.state.planning, true);

  // Settle A while B is still pending
  pending[0].deferred.reject(new DOMException('Aborted', 'AbortError'));
  await reqA;

  // B is still pending -> planning MUST still be true!
  assert.equal(h.state.planning, true, 'Stale finally from A must not clear planning while B is pending');
  assert.equal(h.lifecycle.getInFlightKind(), 'plan');

  // Now finish B -> planning becomes false
  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(3, 4), 200));
  await reqB;
  assert.equal(h.state.planning, false);
  assert.equal(h.lifecycle.getInFlightKind(), 'idle');
});

test('PLAN-06: reset during an active request aborts it and prevents stale results or errors', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2');
  assert.equal(h.state.planning, true);
  assert.equal(pending[0].signal.aborted, false);

  h.reset();
  assert.equal(pending[0].signal.aborted, true, 'Reset must abort active normal plan request');
  assert.equal(h.state.planning, false);
  assert.equal(h.state.result, null);
  assert.equal(h.state.planError, '');

  // Even if late response resolves after reset, no stale data appears
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2), 200));
  const resA = await reqA;
  assert.equal(resA.status, 'superseded');
  assert.equal(h.state.result, null);
  assert.equal(h.state.planError, '');
  assert.equal(h.state.planSuccessCalls.length, 0);
});

test('PLAN-07: unmount disposes and aborts the owned request for both normal plan and replan', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2');
  assert.equal(pending[0].signal.aborted, false);

  h.lifecycle.dispose();
  assert.equal(pending[0].signal.aborted, true, 'Unmount dispose must abort active normal plan request');
  assert.equal(h.lifecycle.isInFlight(), false);

  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2), 200));
  const resA = await reqA;
  assert.equal(resA.status, 'superseded');
  assert.equal(h.state.result, null);
  assert.equal(h.state.planSuccessCalls.length, 0);
});

test('PLAN-08: rapid repeated disruption clicks do not create duplicate concurrent replanning requests', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  // Establish completed journey first
  const initial = h.plan('1', '2', { departAt: '08:00' });
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Original', [5]), 200));
  await initial;
  assert.equal(pending.length, 1);

  // Fire 3 rapid concurrent disruption replan clicks
  const r1 = h.replan(5);
  const r2 = h.replan(5);
  const r3 = h.replan(5);

  assert.equal(pending.length, 2, 'Only one replanning fetch should be issued');
  assert.equal(h.state.replanning, true);
  assert.deepEqual(await r2, { status: 'ignored' });
  assert.deepEqual(await r3, { status: 'ignored' });

  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Detour'), 200));
  const res1 = await r1;
  assert.deepEqual(res1, { status: 'replaced', stillAffected: false });
  assert.equal(h.state.replanning, false);
});

test('PLAN-09: normal planning supersedes an older in-flight disruption replan', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  // Initial completed journey
  const initial = h.plan('1', '2');
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Original', [5]), 200));
  await initial;

  // Start disruption replan
  const replanPromise = h.replan(5);
  assert.equal(pending.length, 2);
  assert.equal(h.state.replanning, true);
  assert.equal(pending[1].signal.aborted, false);

  // User starts a new normal route plan -> must abort replan and clear replanning
  const newPlanPromise = h.plan('10', '20');
  assert.equal(pending.length, 3);
  assert.equal(pending[1].signal.aborted, true, 'Normal plan must abort older in-flight disruption replan');
  assert.equal(h.state.replanning, false);
  assert.equal(h.state.planning, true);

  // Older replan resolves late -> ignored/superseded, must not overwrite or clear planning
  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Late Detour'), 200));
  const replanOutcome = await replanPromise;
  assert.deepEqual(replanOutcome, { status: 'superseded' });
  assert.equal(h.state.planning, true);

  // New plan finishes
  pending[2].deferred.resolve(makeJsonResponse(makeRoutePlan(10, 20, 'New Journey'), 200));
  const newPlanOutcome = await newPlanPromise;
  assert.equal(newPlanOutcome.status, 'ok');
  assert.equal(h.state.planning, false);
  assert.equal(h.state.result?.plan.origin.id, 10);
  assert.equal(h.state.result?.plan.destination.id, 20);
});

test('PLAN-10: failed or empty disruption replan preserves previous usable itinerary and completed snapshot', async () => {
  const responses = [
    makeJsonResponse(makeRoutePlan(1, 2, 'Original Usable', [5]), 200),
    makeJsonResponse({ error: 'Server error' }, 500),
    makeJsonResponse({ origin: makeStop(1, 'Stop 1'), destination: makeStop(2, 'Stop 2'), routes: [] }, 200),
  ];
  let idx = 0;
  const h = createHarness(async () => responses[idx++]);

  await h.plan('1', '2', { sortBy: 'cheapest', departAt: '08:00' });
  const snapshotBefore = h.state.result?.request;
  const planBefore = h.state.result?.plan;

  const fail500 = await h.replan(5);
  assert.equal(fail500.status, 'failed');
  assert.equal(h.state.result?.plan, planBefore);
  assert.equal(h.state.result?.request, snapshotBefore);
  assert.equal(h.state.planError, '');
  assert.equal(h.state.replanning, false);

  const emptyOut = await h.replan(5);
  assert.equal(emptyOut.status, 'empty');
  assert.equal(h.state.result?.plan, planBefore);
  assert.equal(h.state.result?.request, snapshotBefore);
  assert.equal(h.state.planSuccessCalls.length, 1);
});

test('PLAN-11: offline handling preserves existing behavior for disruption replan and normal plan', async () => {
  let fetchCount = 0;
  const h = createHarness(async () => {
    fetchCount += 1;
    if (fetchCount === 1) return makeJsonResponse(makeRoutePlan(1, 2, 'Online Plan', [5]), 200);
    throw new TypeError('Failed to fetch');
  });

  await h.plan('1', '2');
  const snapshotBefore = h.state.result?.request;

  // Offline disruption replan returns offline without calling fetch and preserves prior itinerary
  h.state.online = false;
  const offlineReplan = await h.replan(5);
  assert.equal(offlineReplan.status, 'offline');
  assert.equal(fetchCount, 1);
  assert.equal(h.state.result?.request, snapshotBefore);

  // Normal plan network failure still sets standard network error message
  const netErr = await h.plan('1', '2');
  assert.equal(netErr.status, 'network_error');
  assert.match(h.state.planError, /Tidak dapat terhubung ke layanan rute/);
  assert.equal(h.state.planning, false);
});

test('PLAN-12: scheduled and dynamic-now departure semantics remain intact across plan and replan', async () => {
  const seenUrls = [];
  const h = createHarness(async (url) => {
    seenUrls.push(new URL(url));
    return makeJsonResponse(makeRoutePlan(1, 2, 'Line', [5]), 200);
  });

  // Scheduled ISO departure
  await h.plan('1', '2', { departAt: '2026-12-27T08:00+07:00', sortBy: 'cheapest' });
  assert.equal(seenUrls[0].searchParams.get('depart_at'), '2026-12-27T08:00+07:00');
  assert.equal(h.state.result?.request?.departAt, '2026-12-27T08:00+07:00');

  // Replan preserves scheduled ISO departure from completed snapshot
  await h.replan(5);
  assert.equal(seenUrls[1].searchParams.get('depart_at'), '2026-12-27T08:00+07:00');
  assert.equal(seenUrls[1].searchParams.get('avoid_disruptions'), 'true');
  assert.equal(seenUrls[1].searchParams.get('sort'), 'cheapest');

  // Dynamic-now departure (departAt: null)
  await h.plan('1', '2', { departAt: null });
  assert.equal(seenUrls[2].searchParams.get('depart_at'), null);
  assert.equal(h.state.result?.request?.departAt, null);

  await h.replan(5);
  assert.equal(seenUrls[3].searchParams.get('depart_at'), null);
  assert.equal(seenUrls[3].searchParams.get('avoid_disruptions'), 'true');
});

test('PLAN-13: URL, completed snapshot, and history callback remain consistent after supersession', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2', { modes: ['krl'], sortBy: 'fastest', departAt: '07:00' });
  const reqB = h.plan('3', '4', { modes: ['krl', 'mrt'], sortBy: 'cheapest', departAt: '09:30', avoidDisruptions: true });

  // B finishes, A settles late
  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(3, 4, 'B Route'), 200));
  await reqB;
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'A Route'), 200));
  await reqA;

  assert.equal(h.state.syncedUrls.length, 1);
  assert.equal(h.state.currentUrl.searchParams.get('from'), '3');
  assert.equal(h.state.currentUrl.searchParams.get('to'), '4');
  assert.equal(h.state.currentUrl.searchParams.get('modes'), 'krl,mrt');
  assert.equal(h.state.currentUrl.searchParams.get('sort'), 'cheapest');
  assert.equal(h.state.currentUrl.searchParams.get('at'), '09:30');
  assert.equal(h.state.currentUrl.searchParams.get('avoid_disruptions'), '1');

  assert.equal(h.state.planSuccessCalls.length, 1);
  assert.equal(h.state.planSuccessCalls[0].request.fromId, '3');
  assert.equal(h.state.planSuccessCalls[0].request.toId, '4');
  assert.deepEqual(h.state.planSuccessCalls[0].request.modes, ['krl', 'mrt']);
  assert.equal(h.state.planSuccessCalls[0].request.avoidDisruptions, true);
});

test('PLAN-07b: unmount aborts active disruption replan and Strict Mode activate restores lifecycle', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const initial = h.plan('1', '2');
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Initial', [5]), 200));
  await initial;

  const replanPromise = h.replan(5);
  assert.equal(pending[1].signal.aborted, false);

  h.lifecycle.dispose();
  assert.equal(pending[1].signal.aborted, true, 'Unmount dispose must abort active disruption replan');
  pending[1].deferred.reject(new DOMException('Aborted', 'AbortError'));
  assert.deepEqual(await replanPromise, { status: 'superseded' });

  // Simulated React Strict Mode remount re-activates lifecycle
  h.lifecycle.activate();
  const afterRemount = h.plan('3', '4');
  pending[2].deferred.resolve(makeJsonResponse(makeRoutePlan(3, 4, 'After Remount'), 200));
  assert.equal((await afterRemount).status, 'ok');
  assert.equal(h.state.result?.plan.origin.id, 3);
});

test('PLAN-02b: invalid submission supersedes and aborts active request without stale overwrite', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2');
  assert.equal(pending[0].signal.aborted, false);

  const invalid = await h.plan('1', '1');
  assert.equal(invalid.status, 'invalid');
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(h.state.planning, false);
  assert.match(h.state.planError, /tidak boleh sama/);

  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2), 200));
  assert.equal((await reqA).status, 'superseded');
  assert.equal(h.state.result, null);
  assert.match(h.state.planError, /tidak boleh sama/);
});

test('PLAN-04b: non-abort rejection from superseded request A cannot overwrite request B error or state', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const reqA = h.plan('1', '2');
  const reqB = h.plan('3', '4');

  pending[0].deferred.reject(new TypeError('Late network reset'));
  assert.equal((await reqA).status, 'superseded');
  assert.equal(h.state.planError, '');
  assert.equal(h.state.planning, true);

  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(3, 4), 200));
  assert.equal((await reqB).status, 'ok');
  assert.equal(h.state.planError, '');
  assert.equal(h.state.planning, false);
});

test('PLAN-08b: disruption replan triggered synchronously while normal plan is in-flight is ignored', async () => {
  const pending = [];
  const h = createHarness((url, init) => {
    const d = createDeferred();
    pending.push({ url, signal: init?.signal, deferred: d });
    return d.promise;
  });

  const initial = h.plan('1', '2');
  pending[0].deferred.resolve(makeJsonResponse(makeRoutePlan(1, 2, 'Initial', [5]), 200));
  await initial;

  const nextPlan = h.plan('3', '4');
  // Even if React state hasn't re-rendered yet, lifecycle.isInFlight() blocks replan synchronously
  const ignored = await h.replan(5);
  assert.deepEqual(ignored, { status: 'ignored' });
  assert.equal(pending.length, 2);
  assert.equal(pending[1].signal.aborted, false);

  pending[1].deferred.resolve(makeJsonResponse(makeRoutePlan(3, 4), 200));
  await nextPlan;
});
