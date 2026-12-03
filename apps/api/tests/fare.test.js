import { describe, it, expect, vi } from 'vitest';
import { computeFare, computeFareIdr } from '../src/services/fare.service.js';

const SEED_FARES_PRE_MIGRATION = [
  {
    code: 'KRL-REG',
    mode: 'krl',
    scheme: 'distance',
    base_fare_idr: 3000,
    base_distance_km: 25,
    step_fare_idr: 1000,
    step_distance_km: 10,
    max_fare_idr: 8000,
    valid_from: '2026-01-01',
    valid_to: null,
    is_active: true,
  },
  {
    code: 'TJ-REG',
    mode: 'transjakarta',
    scheme: 'flat',
    base_fare_idr: 3500,
    base_distance_km: null,
    step_fare_idr: 0,
    step_distance_km: null,
    max_fare_idr: 3500,
    valid_from: '2026-01-01',
    valid_to: '2026-12-31',
    is_active: true,
  },
  {
    code: 'TJ-PAGI',
    mode: 'transjakarta',
    scheme: 'flat',
    base_fare_idr: 2000,
    base_distance_km: null,
    step_fare_idr: 0,
    step_distance_km: null,
    max_fare_idr: 2000,
    valid_from: '2026-01-01',
    valid_to: '2026-12-31',
    is_active: true,
  },
  {
    code: 'TJ-MIKRO',
    mode: 'transjakarta',
    scheme: 'flat',
    base_fare_idr: 0,
    base_distance_km: null,
    step_fare_idr: 0,
    step_distance_km: null,
    max_fare_idr: 0,
    valid_from: '2026-01-01',
    valid_to: null,
    is_active: true,
  },
];

describe('Part 1: Fare calculation & expired fare fallback', () => {
  it('computes normal fares within valid date range with estimated=false', () => {
    const warn = vi.fn();
    // 2026-12-03 03:00 UTC = 10:00 WIB (regular hours)
    const regularNow = new Date('2026-12-03T03:00:00Z');
    const tjReg = computeFare('transjakarta', 12, SEED_FARES_PRE_MIGRATION, { now: regularNow, warn });
    expect(tjReg).toEqual({ fareIdr: 3500, estimated: false, ruleCode: 'TJ-REG' });

    // 2026-12-03 22:30 UTC on Dec 2 = 05:30 WIB on Dec 3 (morning hours 05:00-07:00 WIB)
    const morningNow = new Date('2026-12-02T22:30:00Z');
    const tjPagi = computeFare('transjakarta', 12, SEED_FARES_PRE_MIGRATION, { now: morningNow, warn });
    expect(tjPagi).toEqual({ fareIdr: 2000, estimated: false, ruleCode: 'TJ-PAGI' });

    // KRL 48.5 km -> 3000 + ceil((48.5 - 25) / 10) * 1000 = 3000 + 3000 = 6000
    const krl = computeFare('krl', 48.5, SEED_FARES_PRE_MIGRATION, { now: regularNow, warn });
    expect(krl).toEqual({ fareIdr: 6000, estimated: false, ruleCode: 'KRL-REG' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to latest known TJ fare on 2027-01-15 with estimated=true and never returns Rp0 TJ-MIKRO', () => {
    const warn = vi.fn();
    // 2027-01-15 03:00 UTC = 10:00 WIB (after 2026-12-31 expiry)
    const expiredNow = new Date('2027-01-15T03:00:00Z');
    const resReg = computeFare('transjakarta', 10, SEED_FARES_PRE_MIGRATION, { now: expiredNow, warn });

    expect(resReg).toEqual({ fareIdr: 3500, estimated: true, ruleCode: 'TJ-REG' });
    expect(resReg.fareIdr).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('TJ-REG');

    // Morning hours on 2027-01-15 (05:30 WIB) -> falls back to TJ-PAGI (2000)
    const expiredMorning = new Date('2027-01-14T22:30:00Z');
    const resMorning = computeFare('transjakarta', 10, SEED_FARES_PRE_MIGRATION, { now: expiredMorning, warn });
    expect(resMorning).toEqual({ fareIdr: 2000, estimated: true, ruleCode: 'TJ-PAGI' });
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('falls back to latest known KRL fare when all KRL fares are expired', () => {
    const warn = vi.fn();
    const expiredKrlRules = [
      { ...SEED_FARES_PRE_MIGRATION[0], valid_to: '2025-12-31', base_fare_idr: 2500 },
      { ...SEED_FARES_PRE_MIGRATION[0], code: 'KRL-2026', valid_to: '2026-12-31', base_fare_idr: 3000 },
    ];
    const res = computeFare('krl', 20, expiredKrlRules, {
      now: new Date('2027-01-15T03:00:00Z'),
      warn,
    });
    expect(res).toEqual({ fareIdr: 3000, estimated: true, ruleCode: 'KRL-2026' });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('throws a clear error when no paid fare rules exist for the requested mode', () => {
    expect(() => computeFare('transjakarta', 10, [])).toThrow(/No active fare rules found/i);
    expect(() => computeFare('krl', 10, [])).toThrow(/No active fare rules found/i);
    // Only TJ-MIKRO Rp0 exists -> must not return Rp0 for paid BRT
    expect(() =>
      computeFare('transjakarta', 10, [SEED_FARES_PRE_MIGRATION[3]])
    ).toThrow(/No paid TransJakarta fare rules/i);
  });

  it('keeps computeFareIdr wrapper returning numeric amount', () => {
    expect(
      computeFareIdr('krl', 20, SEED_FARES_PRE_MIGRATION, { now: new Date('2026-12-03T03:00:00Z') })
    ).toBe(3000);
  });
});
