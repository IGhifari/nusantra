import { describe, expect, it } from 'vitest';
import { computeFare } from '../src/services/fare.service.js';
import {
  AIRPORT_INTERCHANGE_UNCERTAIN_WARNING,
  collectRouteWarnings,
} from '../src/services/routing/summarize/warnings.js';
import type { RouteLeg } from '../src/services/routing/types.js';

const mkFlatRule = (code: string, mode: string, region_code: string, base_fare_idr: number) => ({
  code,
  mode,
  region_code,
  scheme: 'flat',
  base_fare_idr,
  step_fare_idr: 0,
  max_fare_idr: base_fare_idr,
  valid_from: '2026-01-01',
  valid_until: null,
  is_active: true,
});

const mkTransferLeg = (fromName: string, toName: string, fromCode?: string, toCode?: string): RouteLeg => ({
  type: 'transfer',
  mode: 'walk',
  from_stop: { id: 1, name: fromName, code: fromCode ?? null, latitude: 0, longitude: 0 },
  to_stop: { id: 2, name: toName, code: toCode ?? null, latitude: 0, longitude: 0 },
  walk_distance_m: 0,
  est_minutes: 1,
  stops: [],
});

const mkRideLeg = (routeCode: string, mode: string): RouteLeg => ({
  type: 'ride',
  mode,
  region_code: 'sumut',
  route_id: 1,
  direction_id: 0,
  route_code: routeCode,
  route_name: routeCode,
  color_hex: '#000000',
  from_stop: { id: 1, name: 'A', code: 'A', latitude: 0, longitude: 0 },
  to_stop: { id: 2, name: 'B', code: 'B', latitude: 0, longitude: 0 },
  stop_count: 1,
  distance_km: 10,
  est_wait_minutes: 5,
  est_ride_minutes: 20,
  stops: [],
});

describe('Declarative fare mapping parity and isolated fallback safety', () => {
  const sampleRules = [
    mkFlatRule('JAMBI-DAMRI-PLM-JMB', 'damri', 'jambi', 150000),
    mkFlatRule('SUMBAR-DAMRI-BIM-BKT', 'damri', 'sumbar', 25000),
    mkFlatRule('SUMUT-DAMRI-KNO-PMF', 'damri', 'sumut', 40000),
    mkFlatRule('KTI-DAMRI-BJM', 'damri', 'kaltim', 310000),
    mkFlatRule('BDG-KA-LOKAL', 'ka_lokal', 'bandung_raya', 5000),
    mkFlatRule('JTG-CL-PENATARAN', 'ka_lokal', 'surabaya_raya', 15000),
    mkFlatRule('SBY-SUROBOYO-BUS', 'suroboyo_bus', 'surabaya_raya', 5000),
  ];

  it.each([
    { mode: 'damri', region: 'jambi', route: 'DM-PLM-JMB', fareCode: 'JAMBI-DAMRI-PLM-JMB', expectedFare: 150000, expectedCode: 'JAMBI-DAMRI-PLM-JMB', estimated: true },
    { mode: 'damri', region: 'sumbar', route: 'DM-BIM-BKT', fareCode: 'SUMBAR-DAMRI-BIM-BKT', expectedFare: 25000, expectedCode: 'SUMBAR-DAMRI-BIM-BKT', estimated: true },
    { mode: 'damri', region: 'sumut', route: 'DM-KNO-PMF', fareCode: 'SUMUT-DAMRI-KNO-PMF', expectedFare: 40000, expectedCode: 'SUMUT-DAMRI-KNO-PMF', estimated: true },
    { mode: 'damri', region: 'kaltim', route: 'DM-BJM-BPN', fareCode: 'KTI-DAMRI-BJM', expectedFare: 310000, expectedCode: 'KTI-DAMRI-BJM', estimated: true },
    { mode: 'ka_lokal', region: 'bandung_raya', route: 'B', fareCode: null, expectedFare: 5000, expectedCode: 'BDG-KA-LOKAL', estimated: false },
    { mode: 'ka_lokal', region: 'surabaya_raya', route: 'PN', fareCode: null, expectedFare: 15000, expectedCode: 'JTG-CL-PENATARAN', estimated: false },
    { mode: 'suroboyo_bus', region: 'surabaya_raya', route: 'R1', fareCode: null, expectedFare: 5000, expectedCode: 'SBY-SUROBOYO-BUS', estimated: false },
  ])('maps $region/$mode/$route to $expectedCode ($expectedFare IDR)', ({ mode, region, route, fareCode, expectedFare, expectedCode, estimated }) => {
    const res = computeFare(mode, 20, sampleRules, {
      regionCode: region,
      routeCode: route,
      fareCode,
      now: new Date('2026-12-19T08:00:00+07:00'),
    });
    expect(res).toMatchObject({
      fareIdr: expectedFare,
      ruleCode: expectedCode,
      estimated,
      unavailable: false,
    });
  });

  it.each(['kalbar', 'kalteng', 'kalsel', 'jambi', 'sumbar', 'sumut'])(
    'returns fare_unavailable for unmapped DAMRI route in isolated region %s',
    (regionCode) => {
      const res = computeFare('damri', 20, sampleRules, {
        regionCode,
        routeCode: 'DM-UNMAPPED-TEST',
        now: new Date('2026-12-19T08:00:00+07:00'),
      });
      expect(res).toMatchObject({ fareIdr: null, estimated: true, unavailable: true, ruleCode: null });
    }
  );
  it.each(['constructor', 'toString', '__proto__'])(
    'ignores inherited Object.prototype key %s in fare lookup tables (CODE-P3-04)',
    (protoKey) => {
      const damri = computeFare('damri', 20, sampleRules, {
        regionCode: 'sumut',
        routeCode: protoKey,
        now: new Date('2026-12-19T08:00:00+07:00'),
      });
      expect(damri).toMatchObject({ fareIdr: null, unavailable: true, ruleCode: null });

      const rail = computeFare('ka_lokal', 20, sampleRules, {
        regionCode: 'bandung_raya',
        routeCode: protoKey,
        now: new Date('2026-12-19T08:00:00+07:00'),
      });
      expect(rail.ruleCode).not.toBe(protoKey);
    }
  );
});

describe('Airport rail-DAMRI transfer uncertainty warning coverage (ARCH-03 / Phase 15.7I.4)', () => {
  it('emits warning on initial, final, and intermediate uncertain walking transfers without duplication', () => {
    const knoWalk = {
      ...mkTransferLeg('Bandara Internasional Kualanamu', 'Bandara Internasional Kualanamu (DAMRI)'),
      transfer_uncertain: true,
    };
    const bimWalk = {
      ...mkTransferLeg('Bandara Internasional Minangkabau (DAMRI)', 'Bandara Internasional Minangkabau'),
      transfer_uncertain: true,
    };

    // Initial walking transfer
    const initial = collectRouteWarnings([knoWalk, mkRideLeg('DM-KNO-PMF', 'damri')]);
    expect(initial.warnings).toContain(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);

    // Final walking transfer
    const final = collectRouteWarnings([mkRideLeg('SB-M', 'ka_lokal'), bimWalk]);
    expect(final.warnings).toContain(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);

    // Intermediate + duplicate prevention
    const both = collectRouteWarnings([knoWalk, mkRideLeg('DM-KNO-PMF', 'damri'), bimWalk]);
    const occurrences = both.warnings.filter((w) => w === AIRPORT_INTERCHANGE_UNCERTAIN_WARNING).length;
    expect(occurrences).toBe(1);
  });

  it('does NOT emit airport interchange warning on unrelated ordinary or zero-distance walking transfers', () => {
    const ordinaryWalk = mkTransferLeg('Stasiun Sudirman', 'Dukuh Atas BNI', 'SUD', 'M12');
    const result = collectRouteWarnings([mkRideLeg('C', 'krl'), ordinaryWalk, mkRideLeg('M', 'mrt')]);
    expect(result.warnings).not.toContain(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);
  });
});
