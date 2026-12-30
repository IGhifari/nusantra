import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { computeRemainingSec } from '../src/components/ToastStack.tsx';
import { deriveRemoteSearchFlags } from '../src/hooks/useStopAutocompleteSearch.ts';
import {
  deriveRouteAlert,
  pruneTrackedUrgentReports,
} from '../src/lib/routeAlertLifecycle.ts';
import { createViewportStopsController } from '../src/lib/viewportStopsCache.ts';

function readWebFile(relPath) {
  return fs.readFileSync(new URL(`../${relPath}`, import.meta.url), 'utf8');
}

function readSrc(relPath) {
  return readWebFile(`src/${relPath}`);
}

test('ToastStack computeRemainingSec rounds up positive remaining time and clamps expired values to 0', () => {
  const now = 1_700_000_000_000;
  assert.equal(computeRemainingSec(now + 29_001, now), 30);
  assert.equal(computeRemainingSec(now + 1_000, now), 1);
  assert.equal(computeRemainingSec(now + 1, now), 1);
  assert.equal(computeRemainingSec(now, now), 0);
  assert.equal(computeRemainingSec(now - 5_000, now), 0);
});

test('P2-1: deriveRemoteSearchFlags prevents stale failure flash on close/reopen and offline->online retry for same query', () => {
  // Session 1 failed for query "manggarai"
  const staleFailedState = {
    session: 1,
    query: 'manggarai',
    regions: 'all',
    mode: '',
    stops: null,
  };

  // While still in session 1, failure is reported accurately
  assert.deepEqual(
    deriveRemoteSearchFlags({
      expectsRemote: true,
      isOffline: false,
      searchSession: 1,
      trimmedText: 'manggarai',
      regionsParam: 'all',
      modeParam: '',
      remoteState: staleFailedState,
    }),
    { hasFreshRemote: true, isSearching: false, searchFailed: true }
  );

  // Close -> reopen with the exact same query increments searchSession to 2:
  // must show isSearching=true and searchFailed=false until session 2 settles.
  assert.deepEqual(
    deriveRemoteSearchFlags({
      expectsRemote: true,
      isOffline: false,
      searchSession: 2,
      trimmedText: 'manggarai',
      regionsParam: 'all',
      modeParam: '',
      remoteState: staleFailedState,
    }),
    { hasFreshRemote: false, isSearching: true, searchFailed: false }
  );

  // Offline while open -> searchFailed=true, isSearching=false
  assert.deepEqual(
    deriveRemoteSearchFlags({
      expectsRemote: true,
      isOffline: true,
      searchSession: 2,
      trimmedText: 'manggarai',
      regionsParam: 'all',
      modeParam: '',
      remoteState: staleFailedState,
    }),
    { hasFreshRemote: false, isSearching: false, searchFailed: true }
  );

  // Offline -> online retry for the same query increments searchSession to 3:
  // must show isSearching=true and searchFailed=false during debounce/fetch.
  assert.deepEqual(
    deriveRemoteSearchFlags({
      expectsRemote: true,
      isOffline: false,
      searchSession: 3,
      trimmedText: 'manggarai',
      regionsParam: 'all',
      modeParam: '',
      remoteState: staleFailedState,
    }),
    { hasFreshRemote: false, isSearching: true, searchFailed: false }
  );

  // Session 3 succeeds with fresh stops
  assert.deepEqual(
    deriveRemoteSearchFlags({
      expectsRemote: true,
      isOffline: false,
      searchSession: 3,
      trimmedText: 'manggarai',
      regionsParam: 'all',
      modeParam: '',
      remoteState: {
        session: 3,
        query: 'manggarai',
        regions: 'all',
        mode: '',
        stops: [{ id: 1, code: 'B09', name: 'Manggarai', mode: 'krl', region_code: 'jabodetabek' }],
      },
    }),
    { hasFreshRemote: true, isSearching: false, searchFailed: false }
  );
});

test('P2-2: permanent authoritative pruning prevents later non-urgent live_status from resurrecting cleared urgent routeAlert', () => {
  const futureExpiryMs = Date.parse('2026-12-30T15:00:00.000Z');
  const initialTracked = [
    {
      id: 101,
      stopId: 42,
      stopName: 'Manggarai',
      category: 'disruption',
      severity: 'gangguan',
      expiresAtMs: futureExpiryMs,
    },
  ];

  // Step 1: Authoritative allStops clears stop 42 (live_status: null) -> state is permanently pruned
  const clearedStops = [
    {
      id: 42,
      code: 'MRI',
      name: 'Manggarai',
      mode: 'krl',
      region_code: 'jabodetabek',
      latitude: -6.2,
      longitude: 106.8,
      live_status: null,
    },
  ];
  const prunedState = pruneTrackedUrgentReports(
    initialTracked,
    clearedStops,
    Number.NEGATIVE_INFINITY
  );
  assert.deepEqual(prunedState, []);
  assert.equal(deriveRouteAlert(prunedState, new Set([42]), new Set([42])), null);

  // Step 2: Later, before expiresAtMs, stop 42 receives a non-urgent crowding report.
  // Because prunedState was permanently updated, the old urgent alert CANNOT resurrect.
  const laterNonUrgentStops = [
    {
      id: 42,
      code: 'MRI',
      name: 'Manggarai',
      mode: 'krl',
      region_code: 'jabodetabek',
      latitude: -6.2,
      longitude: 106.8,
      live_status: {
        category: 'crowding',
        severity: 'lengang',
        report_count: 1,
        latest_at: '2026-12-30T13:00:00.000Z',
      },
    },
  ];
  const afterNonUrgent = pruneTrackedUrgentReports(
    prunedState,
    laterNonUrgentStops,
    Number.NEGATIVE_INFINITY
  );
  assert.deepEqual(afterNonUrgent, []);
  assert.equal(deriveRouteAlert(afterNonUrgent, new Set([42]), new Set([42])), null);

  // Verify useHomeLiveActions commits permanent pruning on allStops change (no render-only shadow filter)
  const homeLiveSrc = readSrc('hooks/useHomeLiveActions.ts');
  assert.match(homeLiveSrc, /const \[prevAllStops, setPrevAllStops\] = useState\(allStops\);/);
  assert.match(homeLiveSrc, /setTrackedUrgentReports\(next\);/);
  assert.doesNotMatch(homeLiveSrc, /\blastLiveEvent\b/);
});

test('ViewportStopsController peekCached reads cache without mutating LRU eviction order', () => {
  const controller = createViewportStopsController({ maxEntries: 2 });
  controller.activate();

  const h1 = controller.beginRequest('k1');
  controller.commitSuccess(h1, { stops: [], totalCount: 1, truncated: false }, false);
  const h2 = controller.beginRequest('k2');
  controller.commitSuccess(h2, { stops: [], totalCount: 2, truncated: false }, false);

  // peekCached('k1') must NOT promote k1 ahead of k2
  assert.equal(controller.peekCached('k1')?.totalCount, 1);

  const h3 = controller.beginRequest('k3');
  controller.commitSuccess(h3, { stops: [], totalCount: 3, truncated: false }, false);

  assert.equal(controller.peekCached('k1'), null);
  assert.equal(controller.peekCached('k2')?.totalCount, 2);
  assert.equal(controller.peekCached('k3')?.totalCount, 3);
});

test('Stage A & Stage B hook hygiene contracts: zero unused lastLiveEvent, no impure nested setter, and restored ESLint rules', () => {
  const transitMapSrc = readSrc('components/TransitMap.tsx');
  assert.match(transitMapSrc, /useEffect\(\(\) => \{\s*onViewportChangeRef\.current = onViewportChange;/);

  const liveReportsSrc = readSrc('hooks/useLiveReports.ts');
  assert.doesNotMatch(liveReportsSrc, /\blastLiveEvent\b/);
  assert.doesNotMatch(liveReportsSrc, /\buseState\b/);
  assert.match(liveReportsSrc, /return \{ wsLive \};/);

  const componentsTypesSrc = readSrc('types/components.ts');
  assert.doesNotMatch(componentsTypesSrc, /\blastLiveEvent\b/);

  const pageSrc = readSrc('app/page.tsx');
  assert.doesNotMatch(pageSrc, /\blastLiveEvent\b/);
  assert.doesNotMatch(pageSrc, /setActiveTab\(\(prevSection\)\s*=>\s*\{[\s\S]*setSheetSnap/);
  assert.match(pageSrc, /useUnifiedNetwork\(\{\s*onReady:\s*handleUnifiedNetworkReady/);

  const autocompleteSrc = readSrc('components/StopAutocomplete.tsx');
  assert.match(autocompleteSrc, /const displayText = isTyping \? draftText : selectedName;/);

  const routePlanSrc = readSrc('hooks/useRoutePlan.ts');
  assert.match(routePlanSrc, /useSyncExternalStore\(/);

  const eslintConfigSrc = readWebFile('eslint.config.mjs');
  assert.doesNotMatch(eslintConfigSrc, /'react-hooks\/set-state-in-effect'\s*:\s*'off'/);
  assert.doesNotMatch(eslintConfigSrc, /'react-hooks\/refs'\s*:\s*'off'/);
});
