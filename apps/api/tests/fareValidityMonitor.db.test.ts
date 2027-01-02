import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  evaluateFareValidity,
  formatReportMarkdown,
  formatReportText,
  isCompatibleSuccessor,
  parseCliArgs,
  runFareAuditFromDb,
} from '../../../scripts/audit-fare-validity.mjs';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;

interface MockFare {
  code: string;
  mode: string;
  region_code: string;
  base_fare_idr: number;
  active_hours: string;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
  pricing_details?: Record<string, unknown>;
}

function mkFare(overrides: Partial<MockFare>): MockFare {
  return {
    code: 'TEST-FARE',
    mode: 'transjakarta',
    region_code: 'jabodetabek',
    base_fare_idr: 3500,
    active_hours: '07:00-24:00',
    valid_from: '2026-01-01',
    valid_to: null,
    is_active: true,
    ...overrides,
  };
}

describe('Phase 16.3E: Fare validity monitor pure evaluation', () => {
  it('classifies expiry today, tomorrow, exact 60-day boundary, outside horizon, expired, open-ended, and future rules', () => {
    const fares = [
      mkFare({ code: 'EXP-TODAY', valid_to: '2026-12-24' }),
      mkFare({ code: 'EXP-TOMORROW', valid_to: '2026-12-25' }),
      mkFare({ code: 'EXP-DAY60', valid_to: addDaysIso('2026-12-24', 60) }),
      mkFare({ code: 'EXP-DAY61', valid_to: addDaysIso('2026-12-24', 61) }),
      mkFare({ code: 'ALREADY-EXPIRED', valid_to: '2026-12-23' }),
      mkFare({ code: 'OPEN-ENDED', valid_to: null }),
      mkFare({ code: 'FUTURE-IN', valid_from: '2027-01-15', valid_to: null }),
      mkFare({ code: 'FUTURE-OUT', valid_from: addDaysIso('2026-12-24', 61), valid_to: null }),
      mkFare({ code: 'INACTIVE-OLD', valid_to: '2025-12-31', is_active: false }),
    ];

    const report = evaluateFareValidity({ fares, referenceDate: '2026-12-24', horizonDays: 60 });
    expect(report.upcoming_expiry.map((r) => [r.code, r.days_remaining])).toEqual([
      ['EXP-TODAY', 0],
      ['EXP-TOMORROW', 1],
      ['EXP-DAY60', 60],
    ]);
    expect(report.expired_without_replacement.map((r) => r.code)).toEqual(['ALREADY-EXPIRED']);
    expect(report.upcoming_tariff.map((r) => r.code)).toEqual(['FUTURE-IN']);
    expect(report.totals.open_ended_active_rules).toBe(1);
    expect(report.totals.inactive_rules).toBe(1);
    expect(formatReportText(report)).toContain('EXP-TODAY');
    expect(formatReportMarkdown(report)).toContain('| Upcoming expiry');
  });

  it('handles compatible successors, unrelated rules, overlapping validity, validity gaps, and leap years', () => {
    const fares = [
      // Covered transition (Depok)
      mkFare({ code: 'BODETABEK-DEPOK', mode: 'bus_bodetabek', active_hours: '05:00-21:00', valid_from: '2024-07-14', valid_to: '2026-12-31', base_fare_idr: 0 }),
      mkFare({ code: 'BODETABEK-DEPOK-2027', mode: 'bus_bodetabek', active_hours: '05:00-21:00', valid_from: '2027-01-01', valid_to: null, base_fare_idr: 6000 }),
      // Unrelated Bekasi variants must NEVER match BODETABEK-BEKASI
      mkFare({ code: 'BODETABEK-BEKASI', mode: 'bus_bodetabek', active_hours: '05:00-21:00', valid_to: '2026-12-31' }),
      mkFare({ code: 'BODETABEK-BEKASI-TB', mode: 'bus_bodetabek', active_hours: '05:00-21:00', valid_from: '2027-01-01', valid_to: null }),
      // Overlapping validity
      mkFare({ code: 'OVL-RULE', valid_from: '2026-01-01', valid_to: '2026-12-31' }),
      mkFare({ code: 'OVL-RULE-2027', valid_from: '2026-12-28', valid_to: null }),
      // Validity gap (3-day gap: Jan 1..3 uncovered)
      mkFare({ code: 'GAP-RULE', valid_from: '2026-01-01', valid_to: '2026-12-31' }),
      mkFare({ code: 'GAP-RULE-2027', valid_from: '2027-01-04', valid_to: null }),
      // Morning vs regular isolation (TJ-PAGI must never be matched as successor for TJ-REG)
      mkFare({ code: 'TJ-REG', active_hours: '07:00-24:00', valid_to: '2026-12-31' }),
      mkFare({ code: 'TJ-PAGI', active_hours: '05:00-07:00', valid_from: '2026-01-01', valid_to: null }),
    ];

    const report = evaluateFareValidity({ fares, referenceDate: '2026-12-24', horizonDays: 60 });
    expect(report.covered_transition.map((r) => [r.code, r.successor_code])).toEqual([
      ['BODETABEK-DEPOK', 'BODETABEK-DEPOK-2027'],
    ]);
    expect(report.upcoming_expiry.map((r) => r.code)).toEqual(['BODETABEK-BEKASI', 'TJ-REG']);
    expect(report.overlapping_validity.map((r) => [r.code, r.successor_code])).toEqual([
      ['OVL-RULE', 'OVL-RULE-2027'],
    ]);
    expect(report.validity_gap.map((r) => [r.code, r.gap_days, r.status])).toEqual([
      ['GAP-RULE', 3, 'upcoming_gap'],
    ]);

    // Region & mode isolation checks
    expect(
      isCompatibleSuccessor(
        mkFare({ code: 'LRT-JKT', mode: 'lrt', region_code: 'jabodetabek', valid_to: '2026-12-31' }),
        mkFare({ code: 'SMB-LRT-REG', mode: 'lrt', region_code: 'sumbagsel', valid_from: '2027-01-01' })
      )
    ).toBe(false);
    expect(
      isCompatibleSuccessor(
        mkFare({ code: 'LRT-JKT', mode: 'lrt', region_code: 'jabodetabek', valid_to: '2026-12-31' }),
        mkFare({ code: 'LRT-JB-PEAK', mode: 'lrt', region_code: 'jabodetabek', valid_from: '2027-01-01' })
      )
    ).toBe(false);

    // Leap year boundary: 2028-02-28 + 1 day = 2028-02-29; + 2 days = 2028-03-01
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysIso('2028-02-28', 2)).toBe('2028-03-01');
  });

  it('evaluates WIB, WITA, and WIT date boundaries independently of host timezone', () => {
    // 2026-12-31T16:30:00Z -> WIB: 2026-12-31 23:30, WITA: 2027-01-01 00:30, WIT: 2027-01-01 01:30
    const instant = new Date('2026-12-31T16:30:00Z');
    const regionTimezones = {
      jabodetabek: 'Asia/Jakarta',
      bali: 'Asia/Makassar',
      sorong: 'Asia/Jayapura',
    };
    const fares = [
      mkFare({ code: 'WIB-EXP', region_code: 'jabodetabek', valid_to: '2026-12-31' }),
      mkFare({ code: 'WITA-EXP', region_code: 'bali', mode: 'trans_sarbagita', valid_to: '2026-12-31' }),
      mkFare({ code: 'WIT-EXP', region_code: 'sorong', mode: 'kapal_feri', valid_to: '2026-12-31' }),
    ];

    const report = evaluateFareValidity({ fares, regionTimezones, now: instant, horizonDays: 60 });
    expect(report.upcoming_expiry.map((r) => r.code)).toEqual(['WIB-EXP']);
    expect(report.expired_without_replacement.map((r) => r.code)).toEqual(['WITA-EXP', 'WIT-EXP']);
  });

  it('rejects invalid CLI arguments and malformed fare validity ranges', () => {
    expect(() => parseCliArgs(['--date', '2026-02-30'])).toThrow(/Invalid --date/);
    expect(() => parseCliArgs(['--date', 'not-a-date'])).toThrow(/Invalid --date/);
    expect(() => parseCliArgs(['--horizon', '-1'])).toThrow(/Invalid --horizon/);
    expect(() => parseCliArgs(['--horizon', 'abc'])).toThrow(/Invalid --horizon/);
    expect(() => parseCliArgs(['--unknown'])).toThrow(/Unknown argument/);
    expect(() =>
      evaluateFareValidity({
        fares: [mkFare({ code: 'BAD-RANGE', valid_from: '2027-01-01', valid_to: '2026-12-31' })],
        referenceDate: '2026-12-24',
      })
    ).toThrow(/Malformed fare validity data/);
  });

  it('validates pricing_details.superseded_by safety: accepts valid same-mode/region successor, rejects nonexistent/wrong-mode/wrong-region, and still detects gaps', () => {
    const validSuperseded = mkFare({
      code: 'TJ-PAGI',
      active_hours: '05:00-07:00',
      valid_from: '2026-01-01',
      valid_to: '2026-12-31',
      pricing_details: { superseded_by: 'TJ-REG-2027' },
    });
    const validTarget = mkFare({
      code: 'TJ-REG-2027',
      active_hours: '00:00-24:00',
      valid_from: '2027-01-03',
      valid_to: null,
    });
    const wrongModeTarget = mkFare({
      code: 'MRT-2027',
      mode: 'mrt',
      valid_from: '2027-01-01',
      valid_to: null,
    });
    const wrongRegionTarget = mkFare({
      code: 'BDG-2027',
      region_code: 'bandung_raya',
      valid_from: '2027-01-01',
      valid_to: null,
    });
    expect(isCompatibleSuccessor(validSuperseded, validTarget)).toBe(true);
    expect(isCompatibleSuccessor({ ...validSuperseded, pricing_details: { superseded_by: 'MRT-2027' } }, wrongModeTarget)).toBe(false);
    expect(isCompatibleSuccessor({ ...validSuperseded, pricing_details: { superseded_by: 'BDG-2027' } }, wrongRegionTarget)).toBe(false);

    // Unintended 2-day gap (Jan 1..2) is STILL detected even with valid superseded_by
    const gapReport = evaluateFareValidity({ fares: [validSuperseded, validTarget], referenceDate: '2026-12-24', horizonDays: 60 });
    expect(gapReport.validity_gap.map((r) => [r.code, r.successor_code, r.gap_days])).toEqual([['TJ-PAGI', 'TJ-REG-2027', 2]]);

    // Nonexistent superseded_by target cannot silently suppress expired_without_replacement
    const missingTarget = { ...validSuperseded, pricing_details: { superseded_by: 'DOES-NOT-EXIST' } };
    const missingReport = evaluateFareValidity({ fares: [missingTarget], referenceDate: '2027-01-02', horizonDays: 60 });
    expect(missingReport.expired_without_replacement.map((r) => r.code)).toEqual(['TJ-PAGI']);
  });
});

describeDb('Phase 16.3E / 16.7B: Fare validity monitor against real isolated test database', () => {
  it('produces exact expected findings across 2026-12-24, 2026-12-31, 2027-01-01, and 2027-01-02 in read-only mode', async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    const connectionString = process.env.DATABASE_URL_TEST;

    const dec24 = await runFareAuditFromDb({ connectionString, referenceDate: '2026-12-24', horizonDays: 60 });
    expect(dec24.totals.active_rules).toBe(146);
    expect(dec24.covered_transition.map((r) => [r.code, r.successor_code, r.days_remaining])).toEqual([
      ['BODETABEK-DEPOK', 'BODETABEK-DEPOK-2027', 7],
      ['TJ-MIKRO', 'TJ-MIKRO-2027', 8],
    ]);
    expect(dec24.upcoming_tariff.map((r) => r.code).sort()).toEqual([
      'BODETABEK-DEPOK-2027',
      'TJ-MIKRO-2027',
      'TJ-REG-2027',
      'TJ-TRANSJABODETABEK-2027',
    ]);
    expect(dec24.upcoming_expiry).toEqual([]);
    expect(dec24.expired_without_replacement).toEqual([]);
    // Intentional 1-day transitional holiday gap on 2027-01-01 between TJ-PAGI/TJ-REG (..2026-12-31) and TJ-REG-2027 (2027-01-02..).
    expect(dec24.validity_gap.map((r) => [r.code, r.successor_code, r.gap_days])).toEqual([
      ['TJ-PAGI', 'TJ-REG-2027', 1],
      ['TJ-REG', 'TJ-REG-2027', 1],
    ]);
    expect(dec24.overlapping_validity).toEqual([]);

    const dec31 = await runFareAuditFromDb({ connectionString, referenceDate: '2026-12-31', horizonDays: 60 });
    expect(dec31.covered_transition.map((r) => [r.code, r.days_remaining])).toEqual([
      ['BODETABEK-DEPOK', 0],
      ['TJ-MIKRO', 1],
    ]);
    expect(dec31.expired_without_replacement).toEqual([]);

    const jan1 = await runFareAuditFromDb({ connectionString, referenceDate: '2027-01-01', horizonDays: 60 });
    expect(jan1.upcoming_expiry).toEqual([]);
    expect(jan1.covered_transition.map((r) => [r.code, r.days_remaining])).toEqual([['TJ-MIKRO', 0]]);
    // On 2027-01-01 (intentional 1-day Nataru Rp1 gap), both TJ-PAGI and TJ-REG expired while TJ-REG-2027 starts 2027-01-02.
    expect(jan1.expired_without_replacement.map((r) => [r.code, r.days_since_expiry])).toEqual([
      ['TJ-PAGI', 1],
      ['TJ-REG', 1],
    ]);
    expect(jan1.validity_gap.map((r) => [r.code, r.successor_code, r.gap_days])).toEqual([
      ['TJ-PAGI', 'TJ-REG-2027', 1],
      ['TJ-REG', 'TJ-REG-2027', 1],
    ]);
    expect(jan1.totals.historical_covered_transitions).toBe(1);

    const jan2 = await runFareAuditFromDb({ connectionString, referenceDate: '2027-01-02', horizonDays: 60 });
    expect(jan2.totals.active_rules).toBe(146);
    expect(jan2.totals.historical_covered_transitions).toBe(4);
    expect(jan2.upcoming_expiry).toEqual([]);
    expect(jan2.expired_without_replacement).toEqual([]);
    expect(jan2.validity_gap).toEqual([]);
    expect(jan2.overlapping_validity).toEqual([]);
  });
});
