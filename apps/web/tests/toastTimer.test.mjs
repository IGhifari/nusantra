import test from 'node:test';
import assert from 'node:assert/strict';
import { createToastTimer } from '../src/lib/toastTimer.ts';

test('toast replacement, error persistence, timed success and cleanup', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const timer = createToastTimer();
  let dismissed = 0;
  const dismiss = () => dismissed++;
  timer.schedule('success', 4000, dismiss);
  timer.schedule('error', 5000, dismiss);
  t.mock.timers.tick(10000);
  assert.equal(dismissed, 0);
  timer.schedule('success', 4000, dismiss);
  t.mock.timers.tick(3999);
  assert.equal(dismissed, 0);
  t.mock.timers.tick(1);
  assert.equal(dismissed, 1);
  timer.schedule('neutral', 5000, dismiss);
  timer.cancel();
  t.mock.timers.tick(5000);
  assert.equal(dismissed, 1);
});
