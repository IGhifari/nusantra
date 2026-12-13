import { describe, it, expect } from 'vitest';
import { TRANSIT_MODES } from '@transit/shared';
import { MODE_ORDER } from '../src/services/region.service.js';

describe('transit mode consistency', () => {
  it('MODE_ORDER matches TRANSIT_MODES without duplicates or missing modes', () => {
    const sharedModes = Object.values(TRANSIT_MODES);
    expect(new Set(MODE_ORDER).size).toBe(MODE_ORDER.length);
    expect([...MODE_ORDER].sort()).toEqual([...sharedModes].sort());
  });
});
