import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSIT_MODES } from '@transit/shared';
import { MODE_DISPLAY_ORDER } from '../src/hooks/useUnifiedNetwork.ts';

test('MODE_DISPLAY_ORDER matches TRANSIT_MODES without duplicates or missing modes', () => {
  const sharedModes = Object.values(TRANSIT_MODES);
  assert.equal(
    new Set(MODE_DISPLAY_ORDER).size,
    MODE_DISPLAY_ORDER.length,
    'MODE_DISPLAY_ORDER must not contain duplicate modes'
  );
  assert.deepEqual(
    [...MODE_DISPLAY_ORDER].sort(),
    [...sharedModes].sort(),
    'MODE_DISPLAY_ORDER must have the exact same set of modes as TRANSIT_MODES'
  );
});
