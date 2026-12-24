import { describe, it, expect, vi } from 'vitest';
import {
  calculateJakLingkoIntegration,
  computeFare,
  computeFareIdr,
  getJakLingkoEligibleMode,
  isTransJakartaBrtRoute,
} from '../src/services/fare.service.js';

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

  it('marks expired TJ fare unavailable on 2027-01-15 without stale Rp3.500/Rp2.000 fallback or Rp0 TJ-MIKRO leakage', () => {
    const warn = vi.fn();
    // 2027-01-15 03:00 UTC = 10:00 WIB (after 2026-12-31 expiry)
    const expiredNow = new Date('2027-01-15T03:00:00Z');
    const resReg = computeFare('transjakarta', 10, SEED_FARES_PRE_MIGRATION, { now: expiredNow, warn });

    expect(resReg).toEqual({ fareIdr: null, estimated: true, unavailable: true, ruleCode: null });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('TransJakarta');

    // Morning hours on 2027-01-15 (05:30 WIB) -> also unavailable (never Rp2.000 fallback or Rp0)
    const expiredMorning = new Date('2027-01-14T22:30:00Z');
    const resMorning = computeFare('transjakarta', 10, SEED_FARES_PRE_MIGRATION, { now: expiredMorning, warn });
    expect(resMorning).toEqual({ fareIdr: null, estimated: true, unavailable: true, ruleCode: null });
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

  it('computes MRT Jakarta Pergub 34/2019 matrix fares and LRT Jabodebek/LRT Jakarta fares accurately', () => {
    const warn = vi.fn();
    const mrtLrtRules = [
      {
        code: 'MRT-REG',
        mode: 'mrt',
        scheme: 'distance',
        base_fare_idr: 3000,
        base_distance_km: 1,
        step_fare_idr: 1000,
        step_distance_km: 1.2,
        max_fare_idr: 14000,
        valid_from: '2026-01-01',
        valid_to: null,
        is_active: true,
      },
      {
        code: 'LRT-JB-PEAK',
        mode: 'lrt',
        scheme: 'distance',
        base_fare_idr: 5000,
        base_distance_km: 1,
        step_fare_idr: 700,
        step_distance_km: 1,
        max_fare_idr: 20000,
        valid_from: '2026-01-01',
        valid_to: null,
        is_active: true,
      },
      {
        code: 'LRT-JB-OFFPEAK',
        mode: 'lrt',
        scheme: 'distance',
        base_fare_idr: 5000,
        base_distance_km: 1,
        step_fare_idr: 700,
        step_distance_km: 1,
        max_fare_idr: 10000,
        valid_from: '2026-01-01',
        valid_to: null,
        is_active: true,
      },
      {
        code: 'LRT-JKT',
        mode: 'lrt',
        scheme: 'flat',
        base_fare_idr: 5000,
        base_distance_km: null,
        step_fare_idr: 0,
        step_distance_km: null,
        max_fare_idr: 5000,
        valid_from: '2026-01-01',
        valid_to: null,
        is_active: true,
      },
    ];

    // Thu 2026-12-03 00:30 UTC = 07:30 WIB (weekday peak)
    const weekdayPeak = new Date('2026-12-03T00:30:00Z');
    // Thu 2026-12-03 06:00 UTC = 13:00 WIB (weekday off-peak)
    const weekdayOffPeak = new Date('2026-12-03T06:00:00Z');
    // Sat 2026-12-05 00:30 UTC = 07:30 WIB (weekend -> always off-peak cap)
    const weekendMorning = new Date('2026-12-05T00:30:00Z');

    // MRT Jakarta official matrix
    expect(
      computeFare('mrt', 14.1, mrtLrtRules, { now: weekdayPeak, fromCode: 'M01', toCode: 'M13', warn })
    ).toEqual({ fareIdr: 14000, estimated: false, ruleCode: 'MRT-REG' });
    expect(
      computeFare('mrt', 6.7, mrtLrtRules, { now: weekdayPeak, fromCode: 'M06', toCode: 'M13', warn })
    ).toEqual({ fareIdr: 8000, estimated: false, ruleCode: 'MRT-REG' });
    expect(
      computeFare('mrt', 1.3, mrtLrtRules, { now: weekdayPeak, fromCode: 'M03', toCode: 'M04', warn })
    ).toEqual({ fareIdr: 3000, estimated: false, ruleCode: 'MRT-REG' });

    // LRT Jabodebek peak vs off-peak vs weekend
    // 25.2 km -> 5000 + 25*700 = 22500 -> capped at 20000 (peak) / 10000 (off-peak & weekend)
    expect(
      computeFare('lrt', 25.2, mrtLrtRules, { now: weekdayPeak, routeCode: 'BK', warn })
    ).toEqual({ fareIdr: 20000, estimated: false, ruleCode: 'LRT-JB-PEAK' });
    expect(
      computeFare('lrt', 25.2, mrtLrtRules, { now: weekdayOffPeak, routeCode: 'BK', warn })
    ).toEqual({ fareIdr: 10000, estimated: false, ruleCode: 'LRT-JB-OFFPEAK' });
    expect(
      computeFare('lrt', 25.2, mrtLrtRules, { now: weekendMorning, routeCode: 'CB', warn })
    ).toEqual({ fareIdr: 10000, estimated: false, ruleCode: 'LRT-JB-OFFPEAK' });
    // Short 4 km hop -> 5000 + 3*700 = 7100
    expect(
      computeFare('lrt', 4.0, mrtLrtRules, { now: weekdayPeak, routeCode: 'CB', warn })
    ).toEqual({ fareIdr: 7100, estimated: false, ruleCode: 'LRT-JB-PEAK' });

    // LRT Jakarta flat Rp5.000
    expect(
      computeFare('lrt', 10.7, mrtLrtRules, { now: weekdayPeak, routeCode: 'LJ', warn })
    ).toEqual({ fareIdr: 5000, estimated: false, ruleCode: 'LRT-JKT' });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('Part 2: JakLingko integrated fare calculation', () => {
  const mkRide = (mode, routeCode, distanceKm, fareIdr, { wait = 5, ride = 15, stops } = {}) => ({
    type: 'ride',
    mode,
    route_code: routeCode,
    distance_km: distanceKm,
    est_fare_idr: fareIdr,
    est_wait_minutes: wait,
    est_ride_minutes: ride,
    ...(stops ? { stops } : {}),
  });
  const mkWalk = (minutes = 5) => ({
    type: 'transfer',
    mode: 'walk',
    est_minutes: minutes,
  });

  it('classifies eligible JakLingko modes accurately (MRT, LRT Jakarta LJ, TJ BRT only)', () => {
    expect(isTransJakartaBrtRoute('1')).toBe(true);
    expect(isTransJakartaBrtRoute('6B')).toBe(true);
    expect(isTransJakartaBrtRoute('13E')).toBe(true);
    expect(isTransJakartaBrtRoute('L13E')).toBe(true);
    expect(isTransJakartaBrtRoute('14')).toBe(true);
    expect(isTransJakartaBrtRoute('P11')).toBe(false);
    expect(isTransJakartaBrtRoute('JAK01')).toBe(false);
    expect(isTransJakartaBrtRoute('B11')).toBe(false);

    expect(getJakLingkoEligibleMode(mkRide('mrt', 'M', 5, 5000))).toBe('mrt');
    expect(getJakLingkoEligibleMode(mkRide('lrt', 'LJ', 6, 5000))).toBe('lrt_jakarta');
    expect(getJakLingkoEligibleMode(mkRide('lrt', 'CB', 6, 7000))).toBeNull();
    expect(getJakLingkoEligibleMode(mkRide('lrt', 'BK', 6, 7000))).toBeNull();
    expect(getJakLingkoEligibleMode(mkRide('transjakarta', '1', 5, 3500))).toBe('transjakarta_brt');
    expect(getJakLingkoEligibleMode(mkRide('transjakarta', 'P11', 35, 3500))).toBeNull();
    expect(getJakLingkoEligibleMode(mkRide('krl', 'B', 15, 3000))).toBeNull();
    expect(getJakLingkoEligibleMode(mkRide('krl', 'A', 20, 70000))).toBeNull();
  });

  it('applies JakLingko integration for TJ BRT + MRT and enforces the Rp10.000 ceiling on long trips', () => {
    // Medium trip: 4 km TJ BRT (3500) + 10 km MRT (10000) = 13500 normal; 2500 + round(14 * 250) = 6000
    const med = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 4, 3500, { wait: 4, ride: 12 }),
      mkWalk(5),
      mkRide('mrt', 'M', 10, 10000, { wait: 4, ride: 20 }),
    ]);
    expect(med).toEqual({
      applied: true,
      fare_idr: 6000,
      normal_eligible_fare_idr: 13500,
      savings_idr: 7500,
      modes: ['transjakarta_brt', 'mrt'],
      distance_km: 14,
      duration_minutes: 29,
      max_duration_minutes: 180,
    });

    // Long trip: 20 km TJ BRT + 14.1 km MRT = 34.1 km -> 2500 + 8525 = 11025 -> capped at Rp10.000
    const longTrip = calculateJakLingkoIntegration([
      mkRide('transjakarta', '8', 20, 3500, { wait: 5, ride: 45 }),
      mkWalk(6),
      mkRide('mrt', 'M', 14.1, 14000, { wait: 4, ride: 28 }),
    ]);
    expect(longTrip.applied).toBe(true);
    expect(longTrip.fare_idr).toBe(10000);
    expect(longTrip.normal_eligible_fare_idr).toBe(17500);
    expect(longTrip.savings_idr).toBe(7500);
  });

  it('applies JakLingko integration for TJ BRT + LRT Jakarta (LJ)', () => {
    // 5 km TJ BRT (3500) + 10 km LRT Jakarta (5000) = 8500 normal; 2500 + 3750 = 6250
    const res = calculateJakLingkoIntegration([
      mkRide('transjakarta', '4D', 5, 3500, { wait: 5, ride: 15 }),
      mkWalk(4),
      mkRide('lrt', 'LJ', 10, 5000, { wait: 5, ride: 20 }),
    ]);
    expect(res.applied).toBe(true);
    expect(res.fare_idr).toBe(6250);
    expect(res.savings_idr).toBe(2250);
    expect(res.modes).toEqual(['transjakarta_brt', 'lrt_jakarta']);
  });

  it('does NOT apply JakLingko for MRT + LRT Jabodebek (CB/BK), P11 + MRT, or single eligible mode', () => {
    const mrtLrtJb = calculateJakLingkoIntegration([
      mkRide('mrt', 'M', 13.3, 14000),
      mkWalk(7),
      mkRide('lrt', 'BK', 25.2, 20000),
    ]);
    expect(mrtLrtJb.applied).toBe(false);
    expect(mrtLrtJb.savings_idr).toBe(0);

    const p11Mrt = calculateJakLingkoIntegration([
      mkRide('transjakarta', 'P11', 44.7, 3500),
      mkWalk(5),
      mkRide('mrt', 'M', 6.7, 8000),
    ]);
    expect(p11Mrt.applied).toBe(false);
    expect(p11Mrt.savings_idr).toBe(0);

    const tjOnly = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 5, 3500),
      mkWalk(3),
      mkRide('transjakarta', '6A', 6, 0),
    ]);
    expect(tjOnly.applied).toBe(false);

    const mrtOnly = calculateJakLingkoIntegration([mkRide('mrt', 'M', 14.1, 14000)]);
    expect(mrtOnly.applied).toBe(false);
  });

  it('handles mixed routes (KRL + TJ BRT + MRT) by integrating only eligible segments', () => {
    // KRL (5000, non-eligible) + walk (4m) + TJ BRT 4 km (3500) + walk (4m) + MRT 8 km (9000)
    // Eligible normal = 12500; JakLingko = 2500 + 12*250 = 5500; savings = 7000 -> total effective = 5000 + 5500 = 10500
    const res = calculateJakLingkoIntegration([
      mkRide('krl', 'B', 44.4, 5000, { wait: 5, ride: 60 }),
      mkWalk(4),
      mkRide('transjakarta', '6A', 4, 3500, { wait: 4, ride: 12 }),
      mkWalk(4),
      mkRide('mrt', 'M', 8, 9000, { wait: 4, ride: 16 }),
    ]);
    expect(res.applied).toBe(true);
    expect(res.fare_idr).toBe(5500);
    expect(res.normal_eligible_fare_idr).toBe(12500);
    expect(res.savings_idr).toBe(7000);
    // Window starts at first tap-out (end of TJ BRT leg): walk 4 + MRT (4+16) = 24 min
    expect(res.duration_minutes).toBe(24);
    expect(res.modes).toEqual(['transjakarta_brt', 'mrt']);
  });

  it('rejects integration when eligible duration exceeds 180 minutes or when JakLingko is not cheaper than normal fare', () => {
    const tooLong = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 12, 3500, { wait: 10, ride: 20 }),
      mkWalk(10),
      mkRide('mrt', 'M', 14.1, 14000, { wait: 5, ride: 166 }), // 10 + 5 + 166 = 181 min since first tap-out > 180
    ]);
    expect(tooLong.applied).toBe(false);
    expect(tooLong.savings_idr).toBe(0);

    const exact180 = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 12, 3500, { wait: 10, ride: 20 }),
      mkWalk(10),
      mkRide('mrt', 'M', 14.1, 14000, { wait: 5, ride: 165 }), // 10 + 5 + 165 = 180 min since first tap-out
    ]);
    expect(exact180.applied).toBe(true);
    expect(exact180.duration_minutes).toBe(180);

    // Morning TJ Rp2.000 + short MRT Rp3.000 = Rp5.000 normal; 12 km -> 2500 + 3000 = Rp5.500 (more expensive -> do NOT apply)
    const notCheaper = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 10, 2000),
      mkWalk(3),
      mkRide('mrt', 'M', 2, 3000),
    ]);
    expect(notCheaper.applied).toBe(false);
    expect(notCheaper.savings_idr).toBe(0);
  });

  it('measures the 180-minute JakLingko window strictly from first tap-out to last tap-out and evaluates broken chains independently', () => {
    // Total trip = 20 (leg1) + 10 (walk) + 160 (leg2) = 190 min,
    // but time since first tap-out = 10 + 160 = 170 min <= 180 -> MUST apply!
    const total190Post170 = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 6, 3500, { wait: 5, ride: 15 }),
      mkWalk(10),
      mkRide('mrt', 'M', 10, 10000, { wait: 5, ride: 155 }),
    ]);
    expect(total190Post170.applied).toBe(true);
    expect(total190Post170.duration_minutes).toBe(170);
    expect(total190Post170.fare_idr).toBe(6500);
    expect(total190Post170.savings_idr).toBe(7000);

    // Exactly 180 min since first tap-out (total 215 min) -> applied
    const post180 = calculateJakLingkoIntegration([
      mkRide('transjakarta', '6A', 6, 3500, { wait: 5, ride: 30 }),
      mkWalk(15),
      mkRide('lrt', 'LJ', 8, 5000, { wait: 5, ride: 160 }),
    ]);
    expect(post180.applied).toBe(true);
    expect(post180.duration_minutes).toBe(180);

    // 181 min since first tap-out -> NOT applied
    const post181 = calculateJakLingkoIntegration([
      mkRide('transjakarta', '6A', 6, 3500, { wait: 5, ride: 15 }),
      mkWalk(15),
      mkRide('lrt', 'LJ', 8, 5000, { wait: 5, ride: 161 }),
    ]);
    expect(post181.applied).toBe(false);
    expect(post181.savings_idr).toBe(0);

    // Non-eligible KRL in the middle splits into two independent chains:
    // Chain 1: TJ BRT (4km, Rp3.500) + walk 5m + MRT (6km, Rp8.000, 15m) -> post-tap-out 20m <= 180 -> integrated Rp5.000 (save Rp6.500)
    // KRL (non-eligible) breaks the chain
    // Chain 2: TJ BRT (5km, Rp3.500) + walk 10m + LRT LJ (7km, Rp5.000, 175m) -> post-tap-out 185m > 180 -> NOT integrated
    const brokenHalfValid = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 4, 3500, { wait: 5, ride: 15 }),
      mkWalk(5),
      mkRide('mrt', 'M', 6, 8000, { wait: 3, ride: 12 }),
      mkWalk(4),
      mkRide('krl', 'B', 15, 3000, { wait: 5, ride: 25 }),
      mkWalk(4),
      mkRide('transjakarta', '4', 5, 3500, { wait: 5, ride: 15 }),
      mkWalk(10),
      mkRide('lrt', 'LJ', 7, 5000, { wait: 5, ride: 170 }),
    ]);
    expect(brokenHalfValid.applied).toBe(true);
    expect(brokenHalfValid.fare_idr).toBe(5000);
    expect(brokenHalfValid.normal_eligible_fare_idr).toBe(11500);
    expect(brokenHalfValid.savings_idr).toBe(6500);
    expect(brokenHalfValid.duration_minutes).toBe(20);
    expect(brokenHalfValid.modes).toEqual(['transjakarta_brt', 'mrt']);

    // Both independent chains valid (<= 180m each): both integrated independently
    const brokenBothValid = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 4, 3500, { wait: 5, ride: 15 }),
      mkWalk(5),
      mkRide('mrt', 'M', 6, 8000, { wait: 3, ride: 12 }), // Chain 1: 10km -> Rp5.000 (normal Rp11.500, save Rp6.500)
      mkWalk(4),
      mkRide('krl', 'B', 15, 3000, { wait: 5, ride: 25 }),
      mkWalk(4),
      mkRide('transjakarta', '4', 5, 3500, { wait: 5, ride: 15 }),
      mkWalk(5),
      mkRide('lrt', 'LJ', 7, 5000, { wait: 5, ride: 20 }), // Chain 2: 12km -> Rp5.500 (normal Rp8.500, save Rp3.000)
    ]);
    expect(brokenBothValid.applied).toBe(true);
    expect(brokenBothValid.fare_idr).toBe(10500);
    expect(brokenBothValid.normal_eligible_fare_idr).toBe(20000);
    expect(brokenBothValid.savings_idr).toBe(9500);
    expect(brokenBothValid.duration_minutes).toBe(50); // 20 + 30
    expect(brokenBothValid.modes).toEqual(['transjakarta_brt', 'mrt', 'lrt_jakarta']);
  });

  it('falls back to stop coordinate haversine distance when leg.distance_km is missing', () => {
    const res = calculateJakLingkoIntegration([
      mkRide('transjakarta', '1', 0, 3500, {
        stops: [
          { latitude: -6.1754, longitude: 106.8272 },
          { latitude: -6.1931, longitude: 106.8236 },
        ],
      }),
      mkWalk(3),
      mkRide('mrt', 'M', 0, 14000, {
        stops: [
          { latitude: -6.1931, longitude: 106.8236 },
          { latitude: -6.2892, longitude: 106.7749 },
        ],
      }),
    ]);
    expect(res.applied).toBe(true);
    expect(res.distance_km).toBeGreaterThan(10);
    expect(res.fare_idr).toBeLessThan(10000);
    expect(res.savings_idr).toBeGreaterThan(0);
  });
});
