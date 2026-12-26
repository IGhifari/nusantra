import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeReconnectDelayMs,
  WS_RECONNECT_INITIAL_MS,
  WS_RECONNECT_MAX_MS,
} from '../src/lib/wsReconnect.ts';
import {
  buildSummaryFromReports,
  filterActiveReports,
  getNextReportTransitionMs,
  reconcileStopReports,
  SUMMARY_WINDOW_MS,
} from '../src/lib/stopReportState.ts';
import {
  getNextHomeLiveSyncDelayMs,
  HOME_LIVE_SYNC_INTERVAL_MS,
  HOME_LIVE_SYNC_MIN_DELAY_MS,
  mergeAuthoritativeLiveStatuses,
} from '../src/lib/homeLiveSync.ts';
import {
  buildDisruptionReplanRequest,
  isRouteStillAffectedByStop,
  routeContainsStop,
} from '../src/lib/disruptionReplan.ts';
import {
  deriveRouteAlert,
  getNextUrgentExpiryDelayMs,
  isUrgentReportStatus,
  pruneTrackedUrgentReports,
  removeTrackedUrgentReport,
  upsertTrackedUrgentReport,
} from '../src/lib/routeAlertLifecycle.ts';

function makeReport(overrides = {}) {
  return {
    id: 1,
    stop_id: 10,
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

test('computeReconnectDelayMs applies exponential backoff with bounded jitter and 30s cap (RT-01)', () => {
  const min0 = computeReconnectDelayMs(0, { random: () => 0 });
  const max0 = computeReconnectDelayMs(0, { random: () => 1 });
  assert.equal(min0, WS_RECONNECT_INITIAL_MS);
  assert.equal(max0, 1200);

  const mid1 = computeReconnectDelayMs(1, { random: () => 0.5 });
  const mid2 = computeReconnectDelayMs(2, { random: () => 0.5 });
  const mid3 = computeReconnectDelayMs(3, { random: () => 0.5 });
  assert.equal(mid1, 2000);
  assert.equal(mid2, 4000);
  assert.equal(mid3, 8000);

  const capped = computeReconnectDelayMs(10, { random: () => 1 });
  assert.equal(capped, WS_RECONNECT_MAX_MS);

  const negativeAttempt = computeReconnectDelayMs(-5, { random: () => 0.5 });
  assert.equal(negativeAttempt, 1000);
});

test('filterActiveReports removes expired reports and preserves active or unparseable expiry (RT-04)', () => {
  const nowMs = Date.parse('2026-12-26T05:30:00.000Z');
  const reports = [
    makeReport({ id: 1, expires_at: '2026-12-26T05:29:59.000Z' }),
    makeReport({ id: 2, expires_at: '2026-12-26T05:30:00.000Z' }),
    makeReport({ id: 3, expires_at: '2026-12-26T05:30:01.000Z' }),
    makeReport({ id: 4, expires_at: 'invalid-date' }),
  ];

  const active = filterActiveReports(reports, nowMs);
  assert.deepEqual(
    active.map((r) => r.id),
    [3, 4]
  );
});

test('buildSummaryFromReports respects 30-minute crowding window and expiration (RT-04)', () => {
  const nowMs = Date.parse('2026-12-26T05:35:00.000Z');
  const oldReport = makeReport({
    id: 1,
    severity: 'penuh_sesak',
    created_at: '2026-12-26T05:00:00.000Z', // 35m ago -> outside 30m window
    expires_at: '2026-12-26T06:00:00.000Z',
  });
  const recentReport = makeReport({
    id: 2,
    severity: 'lengang',
    created_at: '2026-12-26T05:20:00.000Z', // 15m ago -> inside 30m window
    expires_at: '2026-12-26T06:20:00.000Z',
  });

  // Only old report -> null summary
  assert.equal(buildSummaryFromReports([oldReport], nowMs), null);

  // Old + recent -> dominant is recent lengang, recent_count = 1, total_active_count = 2
  const summary = buildSummaryFromReports([oldReport, recentReport], nowMs);
  assert.ok(summary);
  assert.equal(summary.dominant_severity, 'lengang');
  assert.equal(summary.recent_count, 1);
  assert.equal(summary.total_active_count, 2);
});

test('getNextReportTransitionMs picks soonest of report expiry or 30-minute window rollover (RT-04)', () => {
  const nowMs = Date.parse('2026-12-26T05:00:00.000Z');
  const r1 = makeReport({
    id: 1,
    created_at: new Date(nowMs - SUMMARY_WINDOW_MS + 10_000).toISOString(), // window rolls over in 10s
    expires_at: new Date(nowMs + 600_000).toISOString(),
  });
  const r2 = makeReport({
    id: 2,
    created_at: new Date(nowMs).toISOString(),
    expires_at: new Date(nowMs + 4_000).toISOString(), // expires in 4s
  });

  const delta = getNextReportTransitionMs([r1, r2], nowMs);
  assert.equal(delta, 4025);
  assert.equal(getNextReportTransitionMs([], nowMs), null);
});

test('reconcileStopReports merges in-flight WS additions and removals without duplication (RT-04)', () => {
  const nowMs = Date.parse('2026-12-26T05:10:00.000Z');
  const snapshot = [
    makeReport({ id: 10, note: 'dari snapshot' }),
    makeReport({ id: 11, note: 'akan dihapus' }),
    makeReport({ id: 12, expires_at: '2026-12-26T05:05:00.000Z' }), // expired
  ];
  const pendingAdded = [
    makeReport({ id: 13, note: 'baru dari ws' }),
    makeReport({ id: 10, note: 'duplikat snapshot' }),
  ];
  const pendingRemoved = new Set([11]);

  const merged = reconcileStopReports(snapshot, pendingAdded, pendingRemoved, nowMs);
  assert.deepEqual(
    merged.map((r) => r.id),
    [13, 10]
  );
});

test('getNextHomeLiveSyncDelayMs returns null when idle and bounds expiry refresh delay (RT-04)', () => {
  const nowMs = Date.parse('2026-12-26T05:00:00.000Z');
  assert.equal(getNextHomeLiveSyncDelayMs(false, [nowMs + 1000], nowMs), null);
  assert.equal(getNextHomeLiveSyncDelayMs(true, [], nowMs), HOME_LIVE_SYNC_INTERVAL_MS);
  assert.equal(getNextHomeLiveSyncDelayMs(true, [nowMs + 4000, nowMs + 90_000], nowMs), 4050);
  assert.equal(getNextHomeLiveSyncDelayMs(true, [nowMs - 500], nowMs), HOME_LIVE_SYNC_MIN_DELAY_MS);
});

test('mergeAuthoritativeLiveStatuses clears expired stops and reconciles in-flight WS without double-counting (RT-04)', () => {
  const stop1 = {
    id: 1,
    code: 'S1',
    name: 'Stop 1',
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.2,
    longitude: 106.8,
    live_status: { category: 'crowding', severity: 'ramai', report_count: 1, latest_at: '2026-12-26T05:00:00.000Z' },
  };
  const stop2 = {
    id: 2,
    code: 'S2',
    name: 'Stop 2',
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.21,
    longitude: 106.81,
    live_status: { category: 'crowding', severity: 'lengang', report_count: 1, latest_at: '2026-12-26T05:05:00.000Z' },
  };

  // Snapshot shows stop1 expired (omitted from has_reports=true), stop2 updated with report at 05:10
  const authoritative = [
    {
      ...stop2,
      live_status: { category: 'crowding', severity: 'ramai', report_count: 2, latest_at: '2026-12-26T05:10:00.000Z' },
    },
  ];
  const pending = [
    // Already reflected in stop2 snapshot (05:10 >= 05:09) -> must NOT double-count
    { type: 'add', report: makeReport({ id: 50, stop_id: 2, created_at: '2026-12-26T05:09:00.000Z' }) },
    // Newer than stop2 snapshot (05:11 > 05:10) -> must increment
    { type: 'add', report: makeReport({ id: 51, stop_id: 2, created_at: '2026-12-26T05:11:00.000Z' }) },
  ];

  const merged = mergeAuthoritativeLiveStatuses([stop1, stop2], authoritative, pending);
  assert.equal(merged[0].live_status, null);
  assert.equal(merged[1].live_status?.report_count, 3);

  const onlyRep = mergeAuthoritativeLiveStatuses([stop1, stop2], authoritative, [], { onlyReported: true });
  assert.deepEqual(onlyRep.map((s) => s.id), [2]);
});

test('buildDisruptionReplanRequest preserves completed snapshot intent and overrides only avoidDisruptions (RT-05)', () => {
  assert.equal(buildDisruptionReplanRequest(null), null);
  assert.equal(buildDisruptionReplanRequest({ fromId: '1', toId: '1' }), null);

  const scheduled = buildDisruptionReplanRequest({
    fromId: '10',
    toId: '20',
    modes: ['krl', 'mrt'],
    availableModes: ['krl', 'mrt', 'transjakarta'],
    sortBy: 'cheapest',
    departAt: '2026-12-27T08:00+07:00',
    avoidDisruptions: false,
  });
  assert.deepEqual(scheduled, {
    fromId: '10',
    toId: '20',
    modes: ['krl', 'mrt'],
    availableModes: ['krl', 'mrt', 'transjakarta'],
    sortBy: 'cheapest',
    departAt: '2026-12-27T08:00+07:00',
    avoidDisruptions: true,
  });

  const dynamicNow = buildDisruptionReplanRequest({
    fromId: '10',
    toId: '20',
    sortBy: 'fastest',
    departAt: null,
    avoidDisruptions: false,
  });
  assert.equal(dynamicNow?.departAt, null);
  assert.equal(dynamicNow?.avoidDisruptions, true);
});

test('routeContainsStop and isRouteStillAffectedByStop match numeric stop IDs and disruption metadata (RT-05)', () => {
  const stopA = { id: 10, code: 'A', name: 'Stop A', latitude: -6.2, longitude: 106.8 };
  const stopB = { id: 20, code: 'B', name: 'Stop B', latitude: -6.21, longitude: 106.81 };
  const stopC = { id: 30, code: 'C', name: 'Stop C', latitude: -6.22, longitude: 106.82 };
  const route = {
    legs: [
      {
        type: 'ride',
        mode: 'krl',
        route_id: 1,
        direction_id: 0,
        route_code: 'B',
        route_name: 'Bogor Line',
        color_hex: '#e11d48',
        from_stop: stopA,
        to_stop: stopB,
        stops: [stopA, stopB],
        distance_km: 5,
        est_wait_minutes: 5,
        est_ride_minutes: 10,
        stop_count: 2,
      },
    ],
    total_est_minutes: 15,
    total_est_fare_idr: 3000,
    transfer_count: 0,
    total_distance_km: 5,
    normal_est_fare_idr: 3000,
    fare_estimated: false,
    warnings: [],
    jaklingko: { applied: false, savings_idr: 0 },
  };
  const plan = { origin: stopA, destination: stopB, routes: [route] };

  assert.equal(routeContainsStop(route, 20), true);
  assert.equal(routeContainsStop(route, '20'), true);
  assert.equal(routeContainsStop(route, 30), false);
  assert.equal(isRouteStillAffectedByStop(plan, 0, 20), true);
  assert.equal(isRouteStillAffectedByStop(plan, 0, 30), false);
  assert.equal(
    isRouteStillAffectedByStop(
      {
        ...plan,
        disruption_avoidance: {
          enabled: true,
          avoided_stops: [],
          affected_stops_on_route: [
            { stop_id: 30, stop_name: stopC.name, category: 'disruption', severity: 'gangguan', report_count: 1, penalty_minutes: 10 },
          ],
        },
      },
      0,
      30
    ),
    true
  );
});

test('routeAlertLifecycle clears expired disruption even while lengang or ramai remains active (AUD-194-01)', () => {
  const nowMs = Date.parse('2026-12-26T05:10:00.000Z');
  const stopWithLengang = {
    id: 1,
    code: 'B26',
    name: 'Bogor',
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.59,
    longitude: 106.79,
    live_status: { category: 'crowding', severity: 'lengang', report_count: 1, latest_at: '2026-12-26T05:09:00.000Z' },
  };
  const stopWithRamai = {
    ...stopWithLengang,
    live_status: { category: 'crowding', severity: 'ramai', report_count: 2, latest_at: '2026-12-26T05:09:00.000Z' },
  };

  let tracked = upsertTrackedUrgentReport([], {
    id: 101,
    stopId: 1,
    stopName: 'Bogor',
    category: 'disruption',
    severity: 'gangguan',
    expiresAtMs: nowMs - 1000, // expired
  });

  const prunedLengang = pruneTrackedUrgentReports(tracked, [stopWithLengang], nowMs);
  assert.equal(prunedLengang.length, 0);
  assert.equal(deriveRouteAlert(prunedLengang, new Set([1, 2]), new Set([1, 2])), null);

  const prunedRamai = pruneTrackedUrgentReports(tracked, [stopWithRamai], nowMs);
  assert.equal(prunedRamai.length, 0);
  assert.equal(deriveRouteAlert(prunedRamai, new Set([1, 2]), new Set([1, 2])), null);

  // Offline strip (live_status: null) also clears even if expiresAtMs is in the future
  tracked = upsertTrackedUrgentReport([], {
    id: 102,
    stopId: 1,
    stopName: 'Bogor',
    category: 'disruption',
    severity: 'gangguan',
    expiresAtMs: nowMs + 60_000,
  });
  const prunedOffline = pruneTrackedUrgentReports(tracked, [{ ...stopWithLengang, live_status: null }], nowMs);
  assert.equal(prunedOffline.length, 0);
});

test('routeAlertLifecycle retains valid alert when another disruption/penuh_sesak remains or unrelated report is removed (AUD-194-01)', () => {
  const nowMs = Date.parse('2026-12-26T05:10:00.000Z');
  const stop = {
    id: 1,
    code: 'B26',
    name: 'Bogor',
    mode: 'krl',
    region_code: 'jabodetabek',
    latitude: -6.59,
    longitude: 106.79,
    live_status: { category: 'crowding', severity: 'penuh_sesak', report_count: 2, latest_at: '2026-12-26T05:09:00.000Z' },
  };

  let tracked = upsertTrackedUrgentReport([], {
    id: 201,
    stopId: 1,
    stopName: 'Bogor',
    category: 'disruption',
    severity: 'gangguan',
    expiresAtMs: nowMs - 500, // expired
  });
  tracked = upsertTrackedUrgentReport(tracked, {
    id: 202,
    stopId: 1,
    stopName: 'Bogor',
    category: 'crowding',
    severity: 'penuh_sesak',
    expiresAtMs: nowMs + 30_000, // still active
  });

  assert.equal(isUrgentReportStatus({ category: 'crowding', severity: 'penuh_sesak' }), true);
  assert.equal(isUrgentReportStatus({ category: 'crowding', severity: 'ramai' }), false);

  const afterExpiry = pruneTrackedUrgentReports(tracked, [stop], nowMs);
  assert.deepEqual(afterExpiry.map((r) => r.id), [202]);
  assert.equal(getNextUrgentExpiryDelayMs(afterExpiry, nowMs), 30025);

  const alert = deriveRouteAlert(afterExpiry, new Set([1, 2]), new Set([1, 2]));
  assert.ok(alert);
  assert.equal(alert.severity, 'penuh_sesak');
  assert.equal(alert.count, 1);
  assert.equal(alert.affectsActiveRoute, true);

  // Removing unrelated report ID 999 does NOT clear active urgent alert 202
  const afterUnrelatedRemove = removeTrackedUrgentReport(afterExpiry, 1, 999);
  assert.deepEqual(afterUnrelatedRemove.map((r) => r.id), [202]);

  // Switching to alternative itinerary that avoids stop 1 removes activeRoute relevance
  const alertOnAlternative = deriveRouteAlert(afterUnrelatedRemove, new Set([3, 4]), new Set([3, 4]));
  assert.equal(alertOnAlternative, null);

  // If stop 1 is still in favorites (watched) but not on active alternative, affectsActiveRoute flips to false
  const alertFavoriteOnly = deriveRouteAlert(afterUnrelatedRemove, new Set([3, 4]), new Set([1, 3, 4]));
  assert.ok(alertFavoriteOnly);
  assert.equal(alertFavoriteOnly.affectsActiveRoute, false);
});
