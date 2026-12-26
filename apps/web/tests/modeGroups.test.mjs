import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSIT_MODES } from '@transit/shared';
import {
  MODE_GROUP_DEFINITIONS,
  buildGroupedModeOptions,
  countSelectedInGroup,
  getGroupSelectionState,
  toggleModeGroupSelection,
} from '../src/lib/modeGroups.ts';

test('MODE_GROUP_DEFINITIONS maps all 31 backend TRANSIT_MODES with zero duplicates or omissions', () => {
  const allBackendModes = Object.values(TRANSIT_MODES);
  assert.equal(allBackendModes.length, 31);

  const flattened = MODE_GROUP_DEFINITIONS.flatMap((g) => [...g.modes]);
  assert.equal(flattened.length, new Set(flattened).size, 'Duplicate mode ID found across transport groups');
  assert.deepEqual(
    [...flattened].sort(),
    [...allBackendModes].sort(),
    'Grouped mode mapping drifted from canonical TRANSIT_MODES',
  );
});

test('buildGroupedModeOptions derives available modes dynamically from API availability', () => {
  const fullGroups = buildGroupedModeOptions(Object.values(TRANSIT_MODES));
  assert.equal(fullGroups.length, 6);
  const fullCount = fullGroups.reduce((acc, g) => acc + g.options.length, 0);
  assert.equal(fullCount, 31);

  const subset = buildGroupedModeOptions(['krl', 'mrt', 'kapal_feri']);
  assert.deepEqual(
    subset.map((g) => ({ id: g.id, modes: g.options.map((o) => o.id) })),
    [
      { id: 'rail_commuter', modes: ['krl'] },
      { id: 'rapid_rail', modes: ['mrt'] },
      { id: 'maritime', modes: ['kapal_feri'] },
    ],
  );
});

test('group selection states (all, partial, none) and safe group toggling preserve >= 1 active mode', () => {
  const rapid = ['mrt', 'lrt'];
  assert.equal(getGroupSelectionState(rapid, ['krl', 'mrt', 'lrt']), 'all');
  assert.equal(getGroupSelectionState(rapid, ['krl', 'mrt']), 'partial');
  assert.equal(getGroupSelectionState(rapid, ['krl']), 'none');
  assert.equal(countSelectedInGroup(rapid, ['krl', 'mrt']), 1);

  // Toggling an 'all' group when other modes remain selected turns the group off
  const deselect = toggleModeGroupSelection(rapid, ['krl', 'mrt', 'lrt']);
  assert.equal(deselect.blocked, false);
  assert.deepEqual(deselect.nextModes, ['krl']);

  // Toggling a 'partial' or 'none' group turns all modes in the group on
  const completePartial = toggleModeGroupSelection(rapid, ['krl', 'mrt']);
  assert.equal(completePartial.blocked, false);
  assert.deepEqual(completePartial.nextModes, ['krl', 'mrt', 'lrt']);

  const enableNone = toggleModeGroupSelection(rapid, ['krl']);
  assert.equal(enableNone.blocked, false);
  assert.deepEqual(enableNone.nextModes, ['krl', 'mrt', 'lrt']);

  // Toggling the ONLY active group is blocked so >= 1 mode remains selected
  const blocked = toggleModeGroupSelection(rapid, ['mrt', 'lrt']);
  assert.equal(blocked.blocked, true);
  assert.deepEqual(blocked.nextModes, ['mrt', 'lrt']);
});
