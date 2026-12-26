import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMapPadding,
  getNextCollapseSnap,
  getNextExpandSnap,
  getSheetHeightClass,
  getSheetSnapForSectionChange,
} from '../src/components/shell/sheetState.ts';

test('sheet snap expand/collapse state machine is deterministic and bounded', () => {
  assert.equal(getNextExpandSnap('peek'), 'half');
  assert.equal(getNextExpandSnap('half'), 'full');
  assert.equal(getNextExpandSnap('full'), 'full');

  assert.equal(getNextCollapseSnap('full'), 'half');
  assert.equal(getNextCollapseSnap('half'), 'peek');
  assert.equal(getNextCollapseSnap('peek'), 'peek');

  assert.equal(getSheetSnapForSectionChange('peek', 'explore', 'route'), 'half');
  assert.equal(getSheetSnapForSectionChange('half', 'saved', 'route'), 'half');
  assert.equal(getSheetSnapForSectionChange('full', 'settings', 'route'), 'full');
});

test('sheet height classes use safe dynamic viewport fallbacks for all 3 states', () => {
  assert.match(getSheetHeightClass('peek'), /h-\[76px\]/);
  assert.match(getSheetHeightClass('half'), /62vh/);
  assert.match(getSheetHeightClass('half'), /62dvh/);
  assert.match(getSheetHeightClass('full'), /100vh/);
  assert.match(getSheetHeightClass('full'), /100dvh/);
});

test('computeMapPadding accounts for desktop panel/summary and mobile sheet/controls without invalid bounds', () => {
  const desktop1440 = computeMapPadding({
    viewportWidth: 1440,
    viewportHeight: 900,
    hasSummaryCard: true,
  });
  assert.deepEqual(desktop1440.paddingTopLeft, [512, 56]);
  assert.deepEqual(desktop1440.paddingBottomRight, [56, 168]);

  const desktop1024 = computeMapPadding({
    viewportWidth: 1024,
    viewportHeight: 768,
    hasSummaryCard: false,
  });
  assert.deepEqual(desktop1024.paddingTopLeft, [492, 56]);
  assert.deepEqual(desktop1024.paddingBottomRight, [56, 72]);

  for (const [w, h] of [
    [320, 568],
    [360, 800],
    [390, 844],
    [768, 1024],
  ]) {
    for (const sheetSnap of ['peek', 'half', 'full']) {
      const pad = computeMapPadding({
        viewportWidth: w,
        viewportHeight: h,
        sheetSnap,
      });
      assert.ok(pad.paddingTopLeft[1] >= 64, `${w}x${h} ${sheetSnap} top padding clears floating header`);
      assert.ok(pad.paddingBottomRight[0] >= 80, `${w}x${h} ${sheetSnap} right padding clears map controls`);
      assert.ok(
        pad.paddingTopLeft[1] + pad.paddingBottomRight[1] <= h - 120,
        `${w}x${h} ${sheetSnap} leaves >=120px usable vertical map band`,
      );
    }
  }
});
