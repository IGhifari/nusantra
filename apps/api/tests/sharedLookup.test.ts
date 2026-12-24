import { describe, expect, it } from 'vitest';
import { lookup } from '@transit/shared';

describe('shared dictionary lookup', () => {
  it.each(['constructor', 'toString', '__proto__', 'missing'])('ignores absent own key %s', key => {
    expect(lookup({}, key)).toBeUndefined();
  });

  it('ignores custom inherited entries, even with an overridden hasOwnProperty', () => {
    const values = { hasOwnProperty: () => true };
    Object.setPrototypeOf(values, { inherited: 7 });
    expect(lookup(values, 'inherited')).toBeUndefined();
  });

  it('keeps own prototype-like names and falsy values on null-prototype dictionaries', () => {
    const values = { ['__proto__']: 0, constructor: false, 1: '', title: 'KA' };
    Object.setPrototypeOf(values, null);
    expect(lookup(values, '__proto__')).toBe(0);
    expect(lookup(values, 'constructor')).toBe(false);
    expect(lookup(values, 1)).toBe('');
    expect(lookup(values, 'title')).toBe('KA');
    expect(lookup(values, 'toString')).toBeUndefined();
  });
});
