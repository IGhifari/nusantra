import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { MODE_ORDER, TRANSIT_MODES } from '@transit/shared';
import { ALL_ROUTE_MODES } from '../src/lib/routePlanHelpers.ts';
import * as transitMeta from '../src/lib/transitMeta.ts';
import { MODE_DISPLAY_ORDER, SUPPORTED_REGION_CODES } from '../src/hooks/useUnifiedNetwork.ts';
import { getRovingTabIndex, resolveRovingIndex } from '../src/lib/rovingFocus.ts';
import {
  getMediaQuerySnapshot,
  MOBILE_BREAKPOINT_QUERY,
  subscribeMediaQuery,
} from '../src/hooks/useResponsiveViewport.ts';

function readSrc(relPath) {
  return fs.readFileSync(new URL(`../src/${relPath}`, import.meta.url), 'utf8');
}

test('ARCH-01: RegionCoverageInfo declares explicit client boundary', () => {
  const src = readSrc('components/RegionCoverageInfo.tsx');
  assert.match(src, /^\s*'use client';/);
});

test('ARCH-02 & ARCH-03: MODE_FILTERS removed and ALL_ROUTE_MODES / MODE_DISPLAY_ORDER / SUPPORTED_REGION_CODES align with canonical sources', () => {
  assert.equal('MODE_FILTERS' in transitMeta, false);

  const canonicalModes = Object.values(TRANSIT_MODES);
  assert.deepEqual([...ALL_ROUTE_MODES], [...MODE_ORDER]);
  assert.equal(ALL_ROUTE_MODES.length, canonicalModes.length);
  assert.deepEqual([...MODE_DISPLAY_ORDER], [...MODE_ORDER]);

  // All 31 active regions including recent migrations (madura, kepri, babel) without duplicates
  assert.equal(new Set(SUPPORTED_REGION_CODES).size, SUPPORTED_REGION_CODES.length);
  for (const code of ['jabodetabek', 'bandung_raya', 'madura', 'kepri', 'babel']) {
    assert.equal(SUPPORTED_REGION_CODES.includes(code), true, `Missing active region ${code}`);
  }
});

test('ARCH-04: resolveLegColor is consolidated in transitMeta and preserves mode/line color mapping', () => {
  const { resolveLegColor, MODE_COLORS } = transitMeta;
  assert.equal(resolveLegColor({ type: 'ride', mode: 'krl', route_code: 'A' }), MODE_COLORS.krl_basoetta);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'krl', route_code: 'TP' }), MODE_COLORS.krl_tanjung_priok);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'krl', route_code: 'B' }), MODE_COLORS.krl_bogor);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'lrt', route_code: 'LJ' }), MODE_COLORS.lrt_jakarta);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'lrt', route_code: 'BK' }), MODE_COLORS.lrt_bekasi);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'lrt', route_code: 'CB' }), MODE_COLORS.lrt_cibubur);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'mrt', route_code: 'M' }), MODE_COLORS.mrt);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'kapal_feri', route_code: 'F1' }), MODE_COLORS.kapal_feri);
  assert.equal(resolveLegColor({ type: 'ride', mode: 'trans_palu', route_code: 'TP1' }), MODE_COLORS.trans_palu);

  const summaryCardSrc = readSrc('components/timeline/RouteSummaryCard.tsx');
  assert.doesNotMatch(summaryCardSrc, /function resolveLegColor\(/);
});

test('ARCH-05: FlagConfirmDialog and DeleteConfirmDialog delegate to shared ConfirmActionDialog', () => {
  const flagSrc = readSrc('components/stop/FlagConfirmDialog.tsx');
  const adminSrc = readSrc('app/admin/page.tsx');
  assert.match(flagSrc, /<ConfirmActionDialog\b/);
  assert.doesNotMatch(flagSrc, /\buseFocusTrap\b/);
  assert.match(adminSrc, /<ConfirmActionDialog\b/);
  assert.doesNotMatch(adminSrc, /\buseFocusTrap\b/);
});

test('ARCH-05: ConfirmActionDialog places Cancel before Confirm in DOM order for safe initial focus', () => {
  const dialogSrc = readSrc('components/ui/ConfirmActionDialog.tsx');
  const cancelIdx = dialogSrc.indexOf('onClick={onCancel}');
  const confirmIdx = dialogSrc.indexOf('onClick={onConfirm}');
  assert.notEqual(cancelIdx, -1, 'Cancel button handler missing in ConfirmActionDialog');
  assert.notEqual(confirmIdx, -1, 'Confirm button handler missing in ConfirmActionDialog');
  assert.ok(
    cancelIdx < confirmIdx,
    'Cancel button must precede Confirm button in DOM order so useFocusTrap focuses Cancel first',
  );
  assert.match(dialogSrc, /flex-col-reverse[^"]*sm:flex-row[^"]*sm:justify-end/);
});

test('A11Y-01 & A11Y-02: rovingFocus computes wrapping arrow, Home, and End navigation for radiogroup and tablist', () => {
  assert.equal(resolveRovingIndex(0, 3, 'ArrowRight', 'radiogroup'), 1);
  assert.equal(resolveRovingIndex(2, 3, 'ArrowRight', 'radiogroup'), 0);
  assert.equal(resolveRovingIndex(0, 3, 'ArrowLeft', 'radiogroup'), 2);
  assert.equal(resolveRovingIndex(0, 3, 'ArrowDown', 'radiogroup'), 1);
  assert.equal(resolveRovingIndex(0, 3, 'ArrowUp', 'radiogroup'), 2);
  assert.equal(resolveRovingIndex(1, 3, 'Home', 'radiogroup'), 0);
  assert.equal(resolveRovingIndex(1, 3, 'End', 'radiogroup'), 2);
  assert.equal(resolveRovingIndex(1, 3, 'Enter', 'radiogroup'), null);

  assert.equal(resolveRovingIndex(0, 2, 'ArrowRight', 'tablist'), 1);
  assert.equal(resolveRovingIndex(1, 2, 'ArrowLeft', 'tablist'), 0);
  assert.equal(resolveRovingIndex(0, 2, 'ArrowDown', 'tablist'), null);
  assert.equal(resolveRovingIndex(0, 2, 'End', 'tablist'), 1);

  assert.equal(getRovingTabIndex(0, 1), -1);
  assert.equal(getRovingTabIndex(1, 1), 0);
  assert.equal(getRovingTabIndex(0, -1), 0);
});

test('A11Y-03: useResponsiveViewport subscribes to matchMedia changes and cleans up listeners safely', () => {
  // SSR-safe when window is undefined
  assert.equal(getMediaQuerySnapshot(MOBILE_BREAKPOINT_QUERY), false);
  const noopUnsub = subscribeMediaQuery(MOBILE_BREAKPOINT_QUERY, () => {});
  assert.equal(typeof noopUnsub, 'function');
  noopUnsub();

  // Simulated browser matchMedia subscription & cleanup
  let listener = null;
  let currentMatches = true;
  const origWindow = globalThis.window;
  globalThis.window = {
    matchMedia: (q) => {
      assert.equal(q, MOBILE_BREAKPOINT_QUERY);
      return {
        get matches() {
          return currentMatches;
        },
        addEventListener: (_evt, cb) => {
          listener = cb;
        },
        removeEventListener: (_evt, cb) => {
          if (listener === cb) listener = null;
        },
      };
    },
  };
  try {
    assert.equal(getMediaQuerySnapshot(MOBILE_BREAKPOINT_QUERY), true);
    let notified = 0;
    const unsub = subscribeMediaQuery(MOBILE_BREAKPOINT_QUERY, () => {
      notified += 1;
    });
    assert.ok(listener);
    currentMatches = false;
    listener();
    assert.equal(notified, 1);
    assert.equal(getMediaQuerySnapshot(MOBILE_BREAKPOINT_QUERY), false);
    unsub();
    assert.equal(listener, null);
  } finally {
    if (origWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = origWindow;
    }
  }

  const summaryCardSrc = readSrc('components/SummaryCard.tsx');
  assert.match(summaryCardSrc, /\buseIsMobileViewport\b/);
  assert.doesNotMatch(summaryCardSrc, /window\.innerWidth\s*<\s*1024/);
});

test('A11Y-04: HomePage only mounts route/explore tabpanels when primary tabs exist', () => {
  const pageSrc = readSrc('app/page.tsx');
  assert.match(
    pageSrc,
    /\{\(activeTab === 'route' \|\| activeTab === 'explore'\) && \(\s*<>\s*<div\s+id=\{HOME_TABPANEL_IDS\.route\}/
  );
});

test('A11Y-05: StopDetailPage clears share-notification timer on replacement and unmount', () => {
  const stopPageSrc = readSrc('app/stops/[id]/page.tsx');
  assert.match(stopPageSrc, /shareTimerRef/);
  assert.match(stopPageSrc, /mountedRef/);
  assert.match(stopPageSrc, /clearTimeout\(shareTimerRef\.current\)/);
});
