import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createTransitWebSocketController } from '../src/lib/transitWebSocket.ts';
import {
  computeReconnectDelayMs,
  WS_HEALTHY_CONNECTION_MS,
  WS_RECONNECT_MAX_MS,
} from '../src/lib/wsReconnect.ts';
import { createBoundedReportIdTracker } from '../src/lib/liveReportTracker.ts';
import {
  buildSummaryFromReports,
  filterActiveReports,
  reconcileStopReports,
} from '../src/lib/stopReportState.ts';
import { mergeAuthoritativeLiveStatuses } from '../src/lib/homeLiveSync.ts';
import {
  deriveRouteAlert,
  pruneTrackedUrgentReports,
  upsertTrackedUrgentReport,
} from '../src/lib/routeAlertLifecycle.ts';
import { buildDisruptionReplanRequest } from '../src/lib/disruptionReplan.ts';

function createFakeEnvironment(initial = {}) {
  const windowListeners = new Map();
  const documentListeners = new Map();

  const add = (map, type, fn) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
  };
  const remove = (map, type, fn) => {
    map.get(type)?.delete(fn);
  };
  const emit = (map, type) => {
    for (const fn of [...(map.get(type) ?? [])]) {
      fn();
    }
  };

  const nav = { onLine: initial.onLine ?? true };
  const doc = {
    visibilityState: initial.visibilityState ?? 'visible',
    addEventListener: (type, fn) => add(documentListeners, type, fn),
    removeEventListener: (type, fn) => remove(documentListeners, type, fn),
  };
  const win = {
    addEventListener: (type, fn) => add(windowListeners, type, fn),
    removeEventListener: (type, fn) => remove(windowListeners, type, fn),
  };

  const sockets = [];
  let shouldThrowOnConstruct = false;

  class FakeWebSocket {
    constructor(url) {
      if (shouldThrowOnConstruct) {
        throw new Error('simulated constructor failure');
      }
      this.url = url;
      this.readyState = 0; // CONNECTING
      this.onopen = null;
      this.onmessage = null;
      this.onclose = null;
      this.onerror = null;
      this.sent = [];
      this.closeCalls = 0;
      sockets.push(this);
    }

    send(payload) {
      if (this.readyState !== 1) {
        throw new Error('socket not open');
      }
      this.sent.push(payload);
    }

    close() {
      this.closeCalls += 1;
      this.readyState = 3; // CLOSED
    }

    emitOpen() {
      this.readyState = 1; // OPEN
      this.onopen?.({});
    }

    emitMessage(payload) {
      const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
      this.onmessage?.({ data });
    }

    emitClose() {
      this.readyState = 3; // CLOSED
      this.onclose?.({});
    }

    emitError(nextReadyState = 3) {
      this.readyState = nextReadyState;
      this.onerror?.({});
    }
  }

  return {
    FakeWebSocket,
    sockets,
    win,
    doc,
    nav,
    setOnline(value) {
      nav.onLine = value;
      emit(windowListeners, value ? 'online' : 'offline');
    },
    setVisibility(state) {
      doc.visibilityState = state;
      emit(documentListeners, 'visibilitychange');
    },
    setThrowOnConstruct(flag) {
      shouldThrowOnConstruct = flag;
    },
    listenerCounts() {
      let winCount = 0;
      for (const set of windowListeners.values()) winCount += set.size;
      let docCount = 0;
      for (const set of documentListeners.values()) docCount += set.size;
      return { window: winCount, document: docCount };
    },
  };
}

function makeReport(overrides = {}) {
  return {
    id: 1,
    stop_id: 42,
    category: 'crowding',
    severity: 'ramai',
    note: null,
    upvote_count: 0,
    resolve_count: 0,
    created_at: '2026-12-26T05:00:00.000Z',
    expires_at: '2026-12-26T06:00:00.000Z',
    ...overrides,
  };
}

test('WS-01: initial home WebSocket connection subscribes with subscribe_all without spurious resync', () => {
  const env = createFakeEnvironment();
  const connectedStates = [];
  let reconnectCount = 0;

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: (connected) => connectedStates.push(connected),
    onMessage: () => {},
    onReconnect: () => {
      reconnectCount += 1;
    },
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  assert.equal(env.sockets.length, 1);
  assert.equal(env.sockets[0].url, 'ws://localhost:4000/ws');
  assert.equal(controller.isConnected(), false);

  env.sockets[0].emitOpen();
  assert.equal(controller.isConnected(), true);
  assert.deepEqual(connectedStates, [true]);
  assert.deepEqual(env.sockets[0].sent, [JSON.stringify({ type: 'subscribe_all' })]);
  assert.equal(reconnectCount, 0);

  controller.dispose();
});

test('WS-02: initial stop-detail connection subscribes to the selected stop ID', () => {
  const env = createFakeEnvironment();
  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '42' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  assert.equal(env.sockets.length, 1);
  env.sockets[0].emitOpen();
  assert.deepEqual(env.sockets[0].sent, [JSON.stringify({ type: 'subscribe', stopId: '42' })]);

  controller.dispose();
});

test('WS-03: unexpected disconnect applies exponential backoff and resets attempt only after healthy threshold', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  const observedAttempts = [];
  const computeDelay = (attempt) => {
    observedAttempts.push(attempt);
    return computeReconnectDelayMs(attempt, { random: () => 0.5 });
  };

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    computeDelay,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  // Drop immediately (before WS_HEALTHY_CONNECTION_MS) -> attempt 0 (1000ms)
  env.sockets[0].emitClose();
  assert.deepEqual(observedAttempts, [0]);

  t.mock.timers.tick(999);
  assert.equal(env.sockets.length, 1);
  t.mock.timers.tick(1);
  assert.equal(env.sockets.length, 2);

  // Open briefly (2000ms < 5000ms) then drop -> attempt 1 (2000ms), NOT reset
  env.sockets[1].emitOpen();
  t.mock.timers.tick(2000);
  env.sockets[1].emitClose();
  assert.deepEqual(observedAttempts, [0, 1]);

  t.mock.timers.tick(1999);
  assert.equal(env.sockets.length, 2);
  t.mock.timers.tick(1);
  assert.equal(env.sockets.length, 3);

  // Stay healthy for WS_HEALTHY_CONNECTION_MS -> attempt resets to 0
  env.sockets[2].emitOpen();
  t.mock.timers.tick(WS_HEALTHY_CONNECTION_MS);
  env.sockets[2].emitClose();
  assert.deepEqual(observedAttempts, [0, 1, 0]);
  assert.equal(computeReconnectDelayMs(10, { random: () => 1 }), WS_RECONNECT_MAX_MS);

  controller.dispose();
});

test('WS-04: successful reconnect restores subscription and triggers authoritative resync callback', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  let resyncCalls = 0;

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '77' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    onReconnect: () => {
      resyncCalls += 1;
    },
    computeDelay: () => 1000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  assert.equal(resyncCalls, 0);

  env.sockets[0].emitClose();
  t.mock.timers.tick(1000);
  assert.equal(env.sockets.length, 2);

  env.sockets[1].emitOpen();
  assert.deepEqual(env.sockets[1].sent, [JSON.stringify({ type: 'subscribe', stopId: '77' })]);
  assert.equal(resyncCalls, 1);

  controller.dispose();
});

test('WS-05: repeated reconnect triggers do not create duplicate sockets or duplicate reconnect timers', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  let delayCalls = 0;

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    computeDelay: () => {
      delayCalls += 1;
      return 1000;
    },
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  // Error with readyState=3 followed by close should only schedule once
  env.sockets[0].emitError(3);
  env.sockets[0].emitClose();
  assert.equal(delayCalls, 1);

  t.mock.timers.tick(1000);
  assert.equal(env.sockets.length, 2);

  // While socket 2 is CONNECTING (readyState=0), online/visibility events must not create a 3rd socket
  env.setOnline(true);
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 2);

  // Once OPEN, online/visibility events must still not create a 3rd socket
  env.sockets[1].emitOpen();
  env.setOnline(true);
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 2);

  controller.dispose();
});

test('WS-06: stale callbacks from an older socket cannot mutate active connection state', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  const received = [];
  const connectedStates = [];
  let resyncCalls = 0;

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: (c) => connectedStates.push(c),
    onMessage: (data) => received.push(data),
    onReconnect: () => {
      resyncCalls += 1;
    },
    computeDelay: () => 1000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  const socket1 = env.sockets[0];
  socket1.emitOpen();
  // Offline closes socket1 and increments generation
  env.setOnline(false);
  env.setOnline(true);

  const socket2 = env.sockets[1];
  socket2.emitOpen();
  assert.equal(controller.isConnected(), true);
  assert.equal(resyncCalls, 1);

  const countBeforeStale = connectedStates.length;
  // Fire late stale callbacks from socket1
  socket1.emitOpen();
  socket1.emitMessage({ type: 'new_report', data: makeReport({ id: 999 }) });
  socket1.emitError(3);
  socket1.emitClose();

  assert.equal(controller.isConnected(), true);
  assert.equal(connectedStates.length, countBeforeStale);
  assert.equal(received.length, 0);
  assert.equal(resyncCalls, 1);
  assert.equal(env.sockets.length, 2);

  // Active socket2 still delivers messages
  socket2.emitMessage({ type: 'new_report', data: makeReport({ id: 1000 }) });
  assert.equal(received.length, 1);

  controller.dispose();
});

test('WS-07: offline mode closes active socket and prevents unnecessary reconnect attempts', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  const disconnectReasons = [];

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    onDisconnect: (reason) => disconnectReasons.push(reason),
    computeDelay: () => 1000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  env.setOnline(false);

  assert.equal(env.sockets[0].closeCalls, 1);
  assert.equal(controller.isConnected(), false);
  assert.deepEqual(disconnectReasons, ['offline']);

  // Advance timers well past reconnect delays -> no new sockets created while offline
  t.mock.timers.tick(60_000);
  assert.equal(env.sockets.length, 1);

  // Visibility change while offline must not attempt reconnect
  env.setVisibility('hidden');
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 1);

  controller.dispose();
});

test('WS-08: returning online resets backoff and triggers immediate recovery with resync', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  const attempts = [];
  let resyncCalls = 0;

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    onReconnect: () => {
      resyncCalls += 1;
    },
    computeDelay: (attempt) => {
      attempts.push(attempt);
      return 1000 * 2 ** attempt;
    },
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  env.sockets[0].emitClose(); // attempt 0 scheduled
  assert.deepEqual(attempts, [0]);

  env.setOnline(false); // cancels pending timer
  t.mock.timers.tick(5000);
  assert.equal(env.sockets.length, 1);

  // Returning online connects immediately without waiting for backoff timer
  env.setOnline(true);
  assert.equal(env.sockets.length, 2);
  env.sockets[1].emitOpen();
  assert.equal(resyncCalls, 1);

  // Next disconnect starts fresh at attempt 0 because online reset attempt
  env.sockets[1].emitClose();
  assert.deepEqual(attempts, [0, 0]);

  controller.dispose();
});

test('WS-09: healthy hidden-tab connection stays open while disconnected hidden tab pauses reconnects', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  const received = [];

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: (data) => received.push(data),
    computeDelay: () => 1000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();

  // Hiding tab does NOT close healthy socket
  env.setVisibility('hidden');
  assert.equal(env.sockets[0].closeCalls, 0);
  assert.equal(controller.isConnected(), true);
  env.sockets[0].emitMessage({ type: 'new_report', data: makeReport({ id: 5 }) });
  assert.equal(received.length, 1);

  // If socket drops while tab is hidden, no reconnect timer is scheduled until visible again
  env.sockets[0].emitClose();
  t.mock.timers.tick(60_000);
  assert.equal(env.sockets.length, 1);

  controller.dispose();
});

test('WS-10: visibility recovery reconnects when disconnected without duplicating active sockets', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    computeDelay: () => 5000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  env.setVisibility('hidden');
  env.sockets[0].emitClose();
  assert.equal(env.sockets.length, 1);

  // Returning visible immediately reconnects
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 2);

  // Repeated visibility visible while socket 2 is still CONNECTING does not duplicate
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 2);

  env.sockets[1].emitOpen();
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 2);

  controller.dispose();
});

test('WS-11: unmount/dispose cleans up sockets, timers, and window/document listeners', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  let disposedCalled = 0;

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    onDispose: () => {
      disposedCalled += 1;
    },
    computeDelay: () => 1000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  assert.deepEqual(env.listenerCounts(), { window: 2, document: 1 });
  env.sockets[0].emitOpen();
  env.sockets[0].emitClose(); // schedules reconnect timer

  controller.dispose();
  assert.equal(disposedCalled, 1);
  assert.deepEqual(env.listenerCounts(), { window: 0, document: 0 });

  // Pending reconnect timer must be cleared
  t.mock.timers.tick(30_000);
  assert.equal(env.sockets.length, 1);

  // Online/visibility events after dispose do nothing
  env.setOnline(true);
  env.setVisibility('visible');
  assert.equal(env.sockets.length, 1);
});

test('WS-12: changing selected stop isolates previous subscription from stale events', () => {
  const env = createFakeEnvironment();
  const stopAMessages = [];
  const stopBMessages = [];

  const controllerA = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '10' }),
    onConnectedChange: () => {},
    onMessage: (data) => stopAMessages.push(data),
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controllerA.start();
  const socketA = env.sockets[0];
  socketA.emitOpen();
  assert.deepEqual(socketA.sent, [JSON.stringify({ type: 'subscribe', stopId: '10' })]);

  // User navigates from stop 10 to stop 20
  controllerA.dispose();
  assert.equal(socketA.closeCalls, 1);

  const controllerB = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '20' }),
    onConnectedChange: () => {},
    onMessage: (data) => stopBMessages.push(data),
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });
  controllerB.start();
  const socketB = env.sockets[1];
  socketB.emitOpen();
  assert.deepEqual(socketB.sent, [JSON.stringify({ type: 'subscribe', stopId: '20' })]);

  // Late message from stop A socket must be ignored
  socketA.emitMessage({ type: 'new_report', data: makeReport({ id: 501, stop_id: 10 }) });
  assert.equal(stopAMessages.length, 0);
  assert.equal(stopBMessages.length, 0);

  // Message on stop B socket is accepted
  socketB.emitMessage({ type: 'new_report', data: makeReport({ id: 502, stop_id: 20 }) });
  assert.equal(stopBMessages.length, 1);

  controllerB.dispose();
});

test('WS-13: stop-detail fallback polling starts on disconnect/recovery and stops on open, offline, hidden, and dispose', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const env = createFakeEnvironment();
  let pollTimer = null;
  let pollFires = 0;

  const stopPolling = () => {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };
  const startPolling = () => {
    if (!env.nav.onLine || env.doc.visibilityState === 'hidden') return;
    if (pollTimer === null) {
      pollTimer = setInterval(() => {
        pollFires += 1;
      }, 15_000);
    }
  };

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '42' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    onOpen: stopPolling,
    onDisconnect: (reason) => {
      if (reason === 'offline') stopPolling();
      else startPolling();
    },
    onVisibilityChange: (visible, { online, socketActive }) => {
      if (!visible) {
        stopPolling();
        return;
      }
      if (online && !socketActive) {
        startPolling();
      }
    },
    onDispose: stopPolling,
    computeDelay: () => 60_000,
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  assert.equal(pollTimer, null);

  // Disconnect starts 15s polling
  env.sockets[0].emitClose();
  assert.notEqual(pollTimer, null);
  t.mock.timers.tick(15_000);
  assert.equal(pollFires, 1);

  // Hidden tab stops polling
  env.setVisibility('hidden');
  assert.equal(pollTimer, null);
  t.mock.timers.tick(30_000);
  assert.equal(pollFires, 1);

  // Visible while disconnected restarts polling and reconnects
  env.setVisibility('visible');
  assert.notEqual(pollTimer, null);
  assert.equal(env.sockets.length, 2);

  // Open stops polling
  env.sockets[1].emitOpen();
  assert.equal(pollTimer, null);

  // Constructor throw starts polling
  env.setThrowOnConstruct(true);
  env.sockets[1].emitClose();
  assert.notEqual(pollTimer, null);
  t.mock.timers.tick(60_000);
  assert.notEqual(pollTimer, null);

  // Offline stops polling
  env.setOnline(false);
  assert.equal(pollTimer, null);

  controller.dispose();
  assert.equal(pollTimer, null);

  // Independent case: constructor throw on initial start() with clean pollTimer === null
  // proves onDisconnect('connect_error') starts 15s fallback polling and fires ticks.
  const errEnv = createFakeEnvironment();
  errEnv.setThrowOnConstruct(true);
  let connectErrPollTimer = null;
  let connectErrPollFires = 0;
  const connectErrReasons = [];

  const stopErrPolling = () => {
    if (connectErrPollTimer !== null) {
      clearInterval(connectErrPollTimer);
      connectErrPollTimer = null;
    }
  };
  const startErrPolling = () => {
    if (!errEnv.nav.onLine || errEnv.doc.visibilityState === 'hidden') return;
    if (connectErrPollTimer === null) {
      connectErrPollTimer = setInterval(() => {
        connectErrPollFires += 1;
      }, 15_000);
    }
  };

  assert.equal(connectErrPollTimer, null);
  const errController = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '42' }),
    onConnectedChange: () => {},
    onMessage: () => {},
    onOpen: stopErrPolling,
    onDisconnect: (reason) => {
      connectErrReasons.push(reason);
      if (reason === 'offline') stopErrPolling();
      else startErrPolling();
    },
    onDispose: stopErrPolling,
    computeDelay: () => 60_000,
    WebSocketImpl: errEnv.FakeWebSocket,
    windowTarget: errEnv.win,
    documentTarget: errEnv.doc,
    navigatorTarget: errEnv.nav,
  });

  errController.start();
  assert.deepEqual(connectErrReasons, ['connect_error']);
  assert.notEqual(connectErrPollTimer, null);
  assert.equal(errEnv.sockets.length, 0);

  t.mock.timers.tick(15_000);
  assert.equal(connectErrPollFires, 1);
  t.mock.timers.tick(15_000);
  assert.equal(connectErrPollFires, 2);

  errController.dispose();
  assert.equal(connectErrPollTimer, null);
  t.mock.timers.tick(30_000);
  assert.equal(connectErrPollFires, 2);
});

test('WS-14: report addition, removal, and expiry converge consistently with WS events', () => {
  const env = createFakeEnvironment();
  const nowMs = Date.parse('2026-12-26T05:10:00.000Z');
  let reports = [makeReport({ id: 10, expires_at: '2026-12-26T05:20:00.000Z' })];

  const controller = createTransitWebSocketController({
    url: 'ws://localhost:4000/ws',
    subscribeMessage: JSON.stringify({ type: 'subscribe', stopId: '42' }),
    onConnectedChange: () => {},
    onMessage: (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'new_report' && msg.data) {
        reports = filterActiveReports([msg.data, ...reports], nowMs);
      } else if (msg.type === 'report_removed' && msg.report_id != null) {
        reports = reports.filter((r) => Number(r.id) !== Number(msg.report_id));
      }
    },
    WebSocketImpl: env.FakeWebSocket,
    windowTarget: env.win,
    documentTarget: env.doc,
    navigatorTarget: env.nav,
  });

  controller.start();
  env.sockets[0].emitOpen();
  env.sockets[0].emitMessage({
    type: 'new_report',
    data: makeReport({ id: 11, severity: 'penuh_sesak', expires_at: '2026-12-26T05:15:00.000Z' }),
  });
  assert.deepEqual(reports.map((r) => r.id), [11, 10]);

  env.sockets[0].emitMessage({ type: 'report_removed', stop_id: 42, report_id: 10 });
  assert.deepEqual(reports.map((r) => r.id), [11]);

  // After report 11 expires, active list and summary converge to empty/null
  const afterExpiry = filterActiveReports(reports, Date.parse('2026-12-26T05:16:00.000Z'));
  assert.equal(afterExpiry.length, 0);
  assert.equal(buildSummaryFromReports(afterExpiry, Date.parse('2026-12-26T05:16:00.000Z')), null);

  controller.dispose();
});

test('WS-15: duplicate report messages do not double-count or resurrect expired reports', () => {
  const nowMs = Date.parse('2026-12-26T05:10:00.000Z');
  const tracker = createBoundedReportIdTracker();
  const activeReport = makeReport({ id: 20, created_at: '2026-12-26T05:09:00.000Z' });
  const expiredReport = makeReport({
    id: 21,
    created_at: '2026-12-26T04:00:00.000Z',
    expires_at: '2026-12-26T05:00:00.000Z',
  });

  assert.equal(tracker.record(activeReport.id), true);
  assert.equal(tracker.record(activeReport.id), false);

  const reconciled = reconcileStopReports(
    [activeReport],
    [activeReport, expiredReport],
    new Set(),
    nowMs
  );
  assert.deepEqual(reconciled.map((r) => r.id), [20]);

  const baseStop = {
    id: 42,
    code: 'S42',
    name: 'Stop 42',
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.2,
    longitude: 106.8,
    live_status: { category: 'crowding', severity: 'ramai', report_count: 1, latest_at: '2026-12-26T05:10:00.000Z' },
  };
  const merged = mergeAuthoritativeLiveStatuses(
    [baseStop],
    [baseStop],
    [{ type: 'add', report: activeReport }]
  );
  assert.equal(merged[0].live_status?.report_count, 1);
});

test('WS-16: disruption alerts and passenger-controlled replanning remain intact', () => {
  const env = createFakeEnvironment();
  const activeNowMs = Date.parse('2026-12-26T05:10:00.000Z');
  const expiredNowMs = Date.parse('2026-12-26T05:31:00.000Z');
  let tracked = [];

  // Guard global fetch to prove WS disruption receipt does not trigger any automatic /api/routes replan
  const originalFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = (...args) => {
    fetchCalls.push(args);
    return Promise.reject(new Error('unexpected fetch during WS disruption receipt'));
  };

  try {
    const controller = createTransitWebSocketController({
      url: 'ws://localhost:4000/ws',
      subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
      onConnectedChange: () => {},
      onMessage: (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'new_report' && msg.data) {
          tracked = upsertTrackedUrgentReport(tracked, {
            id: msg.data.id,
            stopId: Number(msg.data.stop_id),
            stopName: 'Manggarai',
            category: msg.data.category,
            severity: msg.data.severity,
            expiresAtMs: Date.parse(msg.data.expires_at),
          });
        }
      },
      WebSocketImpl: env.FakeWebSocket,
      windowTarget: env.win,
      documentTarget: env.doc,
      navigatorTarget: env.nav,
    });

    controller.start();
    env.sockets[0].emitOpen();
    env.sockets[0].emitMessage({
      type: 'new_report',
      data: makeReport({
        id: 301,
        stop_id: 42,
        category: 'disruption',
        severity: 'gangguan',
        expires_at: '2026-12-26T05:30:00.000Z',
      }),
    });

    assert.equal(fetchCalls.length, 0);

    // Static contract guard: WS transport & home live hook do not invoke route planning or replanning
    const liveReportsSrc = fs.readFileSync(
      new URL('../src/hooks/useLiveReports.ts', import.meta.url),
      'utf8'
    );
    const transitWsSrc = fs.readFileSync(
      new URL('../src/lib/transitWebSocket.ts', import.meta.url),
      'utf8'
    );
    for (const src of [liveReportsSrc, transitWsSrc]) {
      assert.doesNotMatch(src, /\b(planRoute|replanAvoidingDisruptions)\b/);
      assert.doesNotMatch(src, /\/api\/routes/);
    }

    const alert = deriveRouteAlert(tracked, new Set([42]), new Set([42]));
    assert.ok(alert);
    assert.equal(alert.affectsActiveRoute, true);
    assert.equal(alert.severity, 'gangguan');

    // Only explicit passenger-controlled buildDisruptionReplanRequest creates a replan payload
    const req = buildDisruptionReplanRequest({
      fromId: '10',
      toId: '20',
      sortBy: 'fastest',
      departAt: '2026-12-26T08:00+07:00',
      avoidDisruptions: false,
    });
    assert.equal(req?.avoidDisruptions, true);
    assert.equal(req?.departAt, '2026-12-26T08:00+07:00');
    assert.equal(fetchCalls.length, 0);

    // Still active at 05:10:00Z while stop.live_status is non-null
    const stopWithActiveStatus = {
      id: 42,
      code: 'MRI',
      name: 'Manggarai',
      mode: 'krl',
      region_code: 'jabodetabek',
      latitude: -6.2,
      longitude: 106.8,
      live_status: {
        category: 'crowding',
        severity: 'ramai',
        report_count: 1,
        latest_at: '2026-12-26T05:25:00.000Z',
      },
    };
    const beforeExpiry = pruneTrackedUrgentReports(tracked, [stopWithActiveStatus], activeNowMs);
    assert.equal(beforeExpiry.length, 1);
    assert.ok(deriveRouteAlert(beforeExpiry, new Set([42]), new Set([42])));

    // Timestamp-based expiry at 05:31:00Z clears alert even while stop.live_status remains non-null
    const afterTimestampExpiry = pruneTrackedUrgentReports(
      tracked,
      [stopWithActiveStatus],
      expiredNowMs
    );
    assert.equal(afterTimestampExpiry.length, 0);
    assert.equal(deriveRouteAlert(afterTimestampExpiry, new Set([42]), new Set([42])), null);

    // Offline strip (live_status: null) also clears immediately before expires_at
    const afterOfflineStrip = pruneTrackedUrgentReports(
      tracked,
      [{ ...stopWithActiveStatus, live_status: null }],
      activeNowMs
    );
    assert.equal(afterOfflineStrip.length, 0);
    assert.equal(deriveRouteAlert(afterOfflineStrip, new Set([42]), new Set([42])), null);

    controller.dispose();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('WS-17: React StrictMode double-mount/cleanup/remount does not leak sockets, timers, or listeners', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const env = createFakeEnvironment();
  const connectedStates = [];
  const messages = [];

  const mountEffect = () => {
    const controller = createTransitWebSocketController({
      url: 'ws://localhost:4000/ws',
      subscribeMessage: JSON.stringify({ type: 'subscribe_all' }),
      onConnectedChange: (c) => connectedStates.push(c),
      onMessage: (data) => messages.push(data),
      computeDelay: () => 1000,
      WebSocketImpl: env.FakeWebSocket,
      windowTarget: env.win,
      documentTarget: env.doc,
      navigatorTarget: env.nav,
    });
    controller.start();
    return () => controller.dispose();
  };

  // StrictMode pass 1: mount -> immediate cleanup while socket 1 is still CONNECTING
  const cleanup1 = mountEffect();
  assert.equal(env.sockets.length, 1);
  assert.deepEqual(env.listenerCounts(), { window: 2, document: 1 });
  cleanup1();
  assert.equal(env.sockets[0].closeCalls, 1);
  assert.deepEqual(env.listenerCounts(), { window: 0, document: 0 });

  // StrictMode pass 2: remount
  const cleanup2 = mountEffect();
  assert.equal(env.sockets.length, 2);
  assert.deepEqual(env.listenerCounts(), { window: 2, document: 1 });

  // Late events on disposed socket 1 must be ignored
  env.sockets[0].emitOpen();
  env.sockets[0].emitMessage({ type: 'new_report', data: makeReport({ id: 999 }) });
  env.sockets[0].emitClose();
  assert.equal(messages.length, 0);
  assert.equal(connectedStates.length, 0);

  // Socket 2 works normally
  env.sockets[1].emitOpen();
  assert.deepEqual(connectedStates, [true]);
  assert.deepEqual(env.sockets[1].sent, [JSON.stringify({ type: 'subscribe_all' })]);

  // Final unmount cleans up everything
  cleanup2();
  assert.equal(env.sockets[1].closeCalls, 1);
  assert.deepEqual(env.listenerCounts(), { window: 0, document: 0 });

  t.mock.timers.tick(30_000);
  assert.equal(env.sockets.length, 2);
});
