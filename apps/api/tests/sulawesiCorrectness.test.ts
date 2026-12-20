import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import type { FareRow } from '../src/types/db.js';
import type { RideLeg, RouteLeg } from '../src/services/routing/types.js';
import { priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import { collectRouteWarnings } from '../src/services/routing/summarize/warnings.js';
import { parseDepartAt } from '../src/utils/wibTime.js';

function ride(code: string, wait: number, minutes: number, mode = 'trans_manado'): RideLeg {
  return { type: 'ride', mode, region_code: mode === 'damri' ? 'sulsel' : 'sulut',
    route_id: 1, route_code: code, route_name: code, direction_id: 0,
    from_stop: { id: 1, code: 'A', name: 'Synthetic A' },
    to_stop: { id: 2, code: 'B', name: 'Synthetic B' },
    stops: [], stop_count: 2, distance_km: 1, est_wait_minutes: wait,
    est_ride_minutes: minutes, est_fare_idr: null };
}

describe('Sulawesi correctness remediation', () => {
  let fares: FareRow[] = [];
  beforeAll(async () => {
    fares = (await pool.query<FareRow>("SELECT * FROM fares WHERE region_code='sulut'")).rows;
  });

  for (const [first, second] of [['TM-K1', 'TM-K2'], ['TM-K2', 'TM-K1']]) {
    it.each([
      [0, 89, 0, 6000], [0, 90, 0, 6000], [0, 91, 0, 12000],
      [10, 85, 0, 6000], [0, 89, 10, 12000], [30, 40, 50, 6000],
    ])(`${first} -> ${second}: initial wait %i, ride %i, next wait %i costs %i`, (initial, travel, wait, expected) => {
      const result = priceRouteLegs([ride(first, initial, travel), ride(second, wait, 20)], new Map(), fares, null, 'sulut');
      expect(result.totalFareIdr).toBe(expected);
      expect(result.fareEstimated).toBe(true); // Payment/boarding policy is not substantiated by the existing sources.
    });
  }

  it('keeps the same elapsed boarding interval across WITA midnight', () => {
    const departure = parseDepartAt('2026-12-16T23:40:00+08:00');
    if ('error' in departure) throw new Error(departure.error);
    expect(priceRouteLegs([ride('TM-K1', 10, 85), ride('TM-K2', 0, 20)], new Map(), fares, departure, 'sulut').totalFareIdr).toBe(6000);
  });

  it('counts walking and later waits, and restarts after an ineligible mode', () => {
    const walk: RouteLeg = { type: 'transfer', mode: 'walk', from_stop: { id: 1, name: 'Synthetic A' },
      to_stop: { id: 2, name: 'Synthetic B' }, est_minutes: 5, walk_distance_m: 100 };
    const result = priceRouteLegs([ride('TM-K1', 20, 85), walk, ride('TM-K2', 1, 10)], new Map(), fares, null, 'sulut');
    expect(result.totalFareIdr).toBe(12000);
    const other: FareRow = { ...fares[0], code: 'PROBE-DAMRI', mode: 'damri', base_fare_idr: 30000, max_fare_idr: 30000 };
    const bus = ride('OTHER', 0, 10, 'damri');
    bus.region_code = 'sulut';
    expect(priceRouteLegs([ride('TM-K1', 0, 10), bus, ride('TM-K2', 0, 10)], new Map(), [...fares, other], null, 'sulut').totalFareIdr).toBe(42000);
    expect(priceRouteLegs([ride('TM-K1', 0, 40), ride('TM-K2', 50, 10), ride('TM-K1', 1, 10)], new Map(), fares, null, 'sulut').totalFareIdr).toBe(12000);
  });

  it.each(['DM-BSH', 'DM-PRE', 'OTHER-REGIONAL'])('%s does not inherit a Kertajati/WIB warning', (code) => {
    const leg = ride(code, 10, 45, 'damri');
    const result = collectRouteWarnings([leg]);
    expect(result.warnings.join(' ')).not.toMatch(/Kertajati|WIB/);
    expect(result.warnings.join(' ')).toMatch(/DAMRI Apps/);
  });

  it('retains the Kertajati warning for its actual airport route', async () => {
    const { rows: [route] } = await pool.query<{ id: string; code: string; name: string; mode: string; region_code: string; color_hex: string | null; avg_headway_minutes: string; avg_stop_minutes: string; service_warning: string | null }>(
      "SELECT id::text, code, name, mode, region_code, color_hex, avg_headway_minutes::text, avg_stop_minutes::text, service_warning FROM routes WHERE external_id = 'bdg:damri:bdg'"
    );
    const leg = ride('DM-BDG', 10, 45, 'damri');
    leg.region_code = 'bandung_raya';
    leg.route_id = Number(route.id);
    const routesById = new Map([[Number(route.id), route]]);
    expect(collectRouteWarnings([leg], { routesById }).warnings.join(' ')).toMatch(/Kertajati/);
  });

  it('does not offer an unverified ferry departure at 22:00 WITA', async () => {
    const ports = (await pool.query<{ id: string }>("SELECT id FROM stops WHERE external_id IN ('sultra:feri:torobulu','sultra:feri:tampo') ORDER BY external_id")).rows;
    const response = await request(createApp()).get('/api/routes/plan').query({
      from: ports[0].id, to: ports[1].id, depart_at: '2026-12-16T22:00:00+08:00',
    }).expect(200);
    expect(response.body.routes).toEqual([]);
    expect(response.body.service_notice).toMatch(/belum terverifikasi/);
    expect(response.body.next_service_at).toBeNull();
  });
});
