import { describe, expect, it, vi } from 'vitest';
import {
  calculateJakLingkoIntegration,
  computeFare,
  computeFareIdr,
  getCurrentWibHour,
  getJakLingkoEligibleMode,
  isLrtJabodebekPeakWib,
  isTransJakartaBrtRoute,
  JAKLINGKO_MAX_DURATION_MINUTES,
} from '../src/services/fare.service.js';
import type { FareRow } from '../src/types/db.js';

function mkRule(overrides: Partial<FareRow> & { code: string; mode: string; base_fare_idr: number }): FareRow {
  return {
    id: 1,
    region_code: 'jabodetabek',
    service_name: overrides.code,
    scheme: 'flat',
    base_distance_km: null,
    step_fare_idr: 0,
    step_distance_km: null,
    max_fare_idr: overrides.base_fare_idr,
    pricing_details: {},
    active_hours: null,
    valid_from: '2026-01-01',
    valid_to: null,
    is_active: true,
    notes: null,
    ...overrides,
  };
}

const FIXED_NOW = new Date('2026-12-21T02:00:00Z'); // 09:00 WIB Monday

describe('Phase 15.8G.4 — Fare Engine Modularization Characterization', () => {
  it('distinguishes explicit fareCode, explicit null fareCode, and legacy undefined fixture for DAMRI', () => {
    const rules = [
      mkRule({ code: 'KTI-DAMRI-BJM', mode: 'damri', region_code: 'kaltim', base_fare_idr: 310000 }),
      mkRule({ code: 'BDG-DAMRI-KJT', mode: 'damri', region_code: 'bandung_raya', base_fare_idr: 80000 }),
    ];

    const explicit = computeFare('damri', 40, rules, {
      now: FIXED_NOW,
      regionCode: 'kaltim',
      routeCode: 'DM-BJM-BPN',
      fareCode: 'KTI-DAMRI-BJM',
    });
    expect(explicit).toEqual({
      fareIdr: 310000,
      estimated: true,
      unavailable: false,
      ruleCode: 'KTI-DAMRI-BJM',
    });

    // Explicit null fareCode forces unavailable even in non-isolated region
    const explicitNull = computeFare('damri', 40, rules, {
      now: FIXED_NOW,
      regionCode: 'bandung_raya',
      routeCode: 'DM-UNMAPPED',
      fareCode: null,
    });
    expect(explicitNull).toEqual({
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    });

    // Legacy undefined fareCode in non-isolated region falls back to active regional DAMRI rule
    const legacyUndefined = computeFare('damri', 40, rules, {
      now: FIXED_NOW,
      regionCode: 'bandung_raya',
      routeCode: 'DM-KJT',
    });
    expect(legacyUndefined).toEqual({
      fareIdr: 80000,
      estimated: true,
      unavailable: false,
      ruleCode: 'BDG-DAMRI-KJT',
    });

    // Unknown explicit fareCode for DAMRI marks unavailable instead of leaking another rule
    const unknownExplicit = computeFare('damri', 40, rules, {
      now: FIXED_NOW,
      regionCode: 'bandung_raya',
      routeCode: 'DM-KJT',
      fareCode: 'NON-EXISTENT-CODE',
    });
    expect(unknownExplicit).toEqual({
      fareIdr: null,
      estimated: true,
      unavailable: true,
      ruleCode: null,
    });
  });

  it('preserves Rp0 zero-fare routes (TKR-2A, BALI-TS1, Whoosh Feeder WF) without marking unavailable', () => {
    const rules = [
      mkRule({ code: 'ACEH-TKR-2A', mode: 'bus_antarkota', region_code: 'aceh', base_fare_idr: 0 }),
      mkRule({ code: 'BALI-TS1', mode: 'trans_sarbagita', region_code: 'bali', base_fare_idr: 0 }),
      mkRule({ code: 'BDG-WHOOSH-FEEDER', mode: 'whoosh', region_code: 'bandung_raya', base_fare_idr: 0 }),
    ];

    expect(
      computeFare('bus_antarkota', 15, rules, { now: FIXED_NOW, regionCode: 'aceh', routeCode: 'TKR-2A' })
    ).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'ACEH-TKR-2A' });

    expect(
      computeFare('trans_sarbagita', 15, rules, { now: FIXED_NOW, regionCode: 'bali', routeCode: 'TS1' })
    ).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BALI-TS1' });

    expect(
      computeFare('whoosh', 10, rules, { now: FIXED_NOW, regionCode: 'bandung_raya', routeCode: 'WF' })
    ).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BDG-WHOOSH-FEEDER' });
  });

  it('preserves Whoosh station-pair pricing and unavailable behavior when paid pool is empty', () => {
    const warn = vi.fn();
    const whooshRules = [
      mkRule({ code: 'JKT-WHOOSH', mode: 'whoosh', region_code: 'jabodetabek', base_fare_idr: 250000 }),
    ];

    expect(
      computeFare('whoosh', 142, whooshRules, {
        now: FIXED_NOW,
        regionCode: 'jabodetabek',
        routeCode: 'WH',
        fromCode: 'WH01',
        toCode: 'WH02',
      })
    ).toEqual({ fareIdr: 125000, estimated: true, unavailable: false, ruleCode: 'JKT-WHOOSH' });

    expect(
      computeFare('whoosh', 142, whooshRules, {
        now: FIXED_NOW,
        regionCode: 'jabodetabek',
        routeCode: 'WH',
        fromCode: 'WH03',
        toCode: 'WH04',
      })
    ).toEqual({ fareIdr: 75000, estimated: true, unavailable: false, ruleCode: 'JKT-WHOOSH' });

    expect(
      computeFare('whoosh', 142, [], { now: FIXED_NOW, regionCode: 'jabodetabek', routeCode: 'WH', warn })
    ).toEqual({ fareIdr: null, estimated: true, unavailable: true, ruleCode: null });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('preserves Siliwangi 3-zone pricing, MRT matrix vs distance fallback, and GAPEKA commercial/band rules', () => {
    const rules = [
      mkRule({ code: 'JKT-KA-SILIWANGI', mode: 'ka_lokal', region_code: 'jabodetabek', base_fare_idr: 5000 }),
      mkRule({
        code: 'MRT-REG',
        mode: 'mrt',
        region_code: 'jabodetabek',
        scheme: 'distance',
        base_fare_idr: 3000,
        base_distance_km: 1,
        step_fare_idr: 1000,
        step_distance_km: 1.2,
        max_fare_idr: 14000,
      }),
      mkRule({
        code: 'DIY-KA-PRAMEKS',
        mode: 'ka_lokal',
        region_code: 'diy_solo',
        scheme: 'flat',
        base_fare_idr: 8000,
        pricing_details: { bands: [[64, 8000], [null, 15000]] },
      }),
    ];

    // Siliwangi West (Rp3k), East (Rp2k), Full across Cianjur (Rp5k)
    expect(
      computeFareIdr('ka_lokal', 20, rules, { now: FIXED_NOW, routeCode: 'SL', fromCode: 'SL01', toCode: 'SL06' })
    ).toBe(3000);
    expect(
      computeFareIdr('ka_lokal', 20, rules, { now: FIXED_NOW, routeCode: 'SL', fromCode: 'SL06', toCode: 'SL09' })
    ).toBe(2000);
    expect(
      computeFareIdr('ka_lokal', 40, rules, { now: FIXED_NOW, routeCode: 'SL', fromCode: 'SL01', toCode: 'SL09' })
    ).toBe(5000);

    // MRT matrix exact vs unknown station distance fallback
    expect(
      computeFare('mrt', 15, rules, { now: FIXED_NOW, fromCode: 'M01', toCode: 'M13' })
    ).toEqual({ fareIdr: 14000, estimated: false, ruleCode: 'MRT-REG' });
    expect(
      computeFare('mrt', 5, rules, { now: FIXED_NOW, fromCode: 'UNKNOWN1', toCode: 'UNKNOWN2' })
    ).toEqual({ fareIdr: 7000, estimated: true, ruleCode: 'MRT-REG' });

    // GAPEKA commercial returns unavailable with ruleCode, GAPEKA band returns exact band
    expect(
      computeFare('ka_lokal', 100, rules, { now: FIXED_NOW, regionCode: 'jabodetabek', routeCode: 'ABA' })
    ).toEqual({ fareIdr: null, estimated: true, unavailable: true, ruleCode: 'JAVA-EXEC-ARGO-BROMO-ANGGREK' });
    expect(
      computeFare('ka_lokal', 50, rules, { now: FIXED_NOW, regionCode: 'diy_solo', routeCode: 'PR', fareDistanceKm: 50 })
    ).toEqual({ fareIdr: 8000, estimated: false, unavailable: false, ruleCode: 'DIY-KA-PRAMEKS' });
  });

  it('preserves LRT Jabodebek peak/off-peak WIB window, JakLingko 180m vs 181m boundary, and eligibility helpers', () => {
    expect(getCurrentWibHour(new Date('2026-12-21T00:30:00Z'))).toBe(7); // 07:30 WIB Mon
    expect(isLrtJabodebekPeakWib(new Date('2026-12-21T00:30:00Z'))).toBe(true);
    expect(isLrtJabodebekPeakWib(new Date('2026-12-20T00:30:00Z'))).toBe(false); // Sunday

    expect(isTransJakartaBrtRoute('1')).toBe(true);
    expect(isTransJakartaBrtRoute('L13E')).toBe(true);
    expect(isTransJakartaBrtRoute('P11')).toBe(false);
    expect(getJakLingkoEligibleMode({ type: 'ride', region_code: 'jabodetabek', mode: 'lrt', route_code: 'LJ' })).toBe('lrt_jakarta');
    expect(getJakLingkoEligibleMode({ type: 'ride', region_code: 'jabodetabek', mode: 'lrt', route_code: 'CB' })).toBeNull();
    expect(getJakLingkoEligibleMode({ type: 'ride', region_code: 'sumbagsel', mode: 'lrt', route_code: 'LJ' })).toBeNull();

    const makeChain = (secondRideMin: number) => [
      { type: 'ride', region_code: 'jabodetabek', mode: 'transjakarta', route_code: '1', distance_km: 6, est_fare_idr: 3500, est_wait_minutes: 5, est_ride_minutes: 25 },
      { type: 'transfer', est_minutes: 10 },
      { type: 'ride', region_code: 'jabodetabek', mode: 'mrt', route_code: 'M', distance_km: 12, est_fare_idr: 14000, est_wait_minutes: 5, est_ride_minutes: secondRideMin },
    ];

    const at180 = calculateJakLingkoIntegration(makeChain(165));
    expect(at180).toMatchObject({
      applied: true,
      fare_idr: 7000,
      normal_eligible_fare_idr: 17500,
      savings_idr: 10500,
      duration_minutes: JAKLINGKO_MAX_DURATION_MINUTES,
    });

    const at181 = calculateJakLingkoIntegration(makeChain(166));
    expect(at181).toMatchObject({ applied: false, fare_idr: null, savings_idr: 0 });
  });
});
