import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBoundedReportIdTracker,
  DEFAULT_MAX_TRACKED_REPORT_IDS,
} from '../src/lib/liveReportTracker.ts';

test('createBoundedReportIdTracker deduplicates numeric and string report IDs', () => {
  const tracker = createBoundedReportIdTracker();
  assert.equal(tracker.record(101), true);
  assert.equal(tracker.record(101), false);
  assert.equal(tracker.record('101'), false);
  assert.equal(tracker.has(101), true);
  assert.equal(tracker.has('101'), true);
  assert.equal(tracker.record('not-a-number'), false);
  assert.equal(tracker.size(), 1);
});

test('recordMany seeds existing API reports so subsequent WS events for them are ignored', () => {
  const tracker = createBoundedReportIdTracker();
  tracker.recordMany([10, '20', 30]);
  assert.equal(tracker.size(), 3);
  assert.equal(tracker.record(20), false);
  assert.equal(tracker.record(40), true);
  assert.equal(tracker.size(), 4);
});

test('tracker enforces bounded FIFO capacity without unbounded memory growth', () => {
  const tracker = createBoundedReportIdTracker(3);
  assert.equal(tracker.record(1), true);
  assert.equal(tracker.record(2), true);
  assert.equal(tracker.record(3), true);
  assert.equal(tracker.size(), 3);

  // Adding a 4th evicts oldest (1)
  assert.equal(tracker.record(4), true);
  assert.equal(tracker.size(), 3);
  assert.equal(tracker.has(1), false);
  assert.equal(tracker.has(2), true);
  assert.equal(tracker.has(4), true);
  assert.equal(DEFAULT_MAX_TRACKED_REPORT_IDS, 500);
});

test('reset clears tracked IDs when navigating to another stop', () => {
  const tracker = createBoundedReportIdTracker();
  tracker.recordMany([1, 2, 3]);
  assert.equal(tracker.size(), 3);
  tracker.reset();
  assert.equal(tracker.size(), 0);
  assert.equal(tracker.record(1), true);
});
