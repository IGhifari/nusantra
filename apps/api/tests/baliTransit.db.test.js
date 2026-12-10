import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDatabaseUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/042_add_bali_transit_network.sql', import.meta.url);

describeWithDb('Bali transit network', () => {
  let pool;
  let app;
  let ids;

  beforeAll(async () => {
    assertTestDatabaseUrl(testDatabaseUrl);
    process.env.DATABASE_URL = testDatabaseUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    app = createApp();
    const { rows } = await pool.query("SELECT external_id,id FROM stops WHERE region_code='bali' OR external_id IN ('sby:sb:11126772859','sby:ferry:10288593417')");
    ids = new Map(rows.map(({ external_id, id }) => [external_id, id]));
  });

  afterAll(async () => { if (pool) await pool.end(); });

  const plan = (from, to, modes, departAt = '2026-12-09T08:00:00+08:00') =>
    request(app).get('/api/routes/plan').query({ from: ids.get(from), to: ids.get(to), modes, depart_at: departAt });

  it('routes both mapped TMD directions at Rp4.400', async () => {
    for (const [from, to] of [
      ['bali:tmd:10595428152', 'bali:tmd:10595428200'],
      ['bali:tmd:10595428200', 'bali:tmd:10595428152'],
    ]) {
      const response = await plan(from, to, 'trans_metro_dewata');
      expect(response.status).toBe(200);
      expect(response.body.routes[0].total_est_fare_idr).toBe(4400);
      expect(response.body.routes[0].fare_estimated).toBe(false);
      expect(response.body.depart_at).toContain('+08:00');
    }
  });

  it('offers mapped TS1 at Rp0 during the official tap-card program', async () => {
    const response = await plan('bali:ts:5224161426', 'bali:ts:10601175521', 'trans_sarbagita');
    expect(response.status).toBe(200);
    expect(response.body.routes[0].total_est_fare_idr).toBe(0);
    expect(response.body.routes[0].fare_estimated).toBe(false);
  });

  it('integrates TMD corridors and TMD to TS1 within 180 minutes', async () => {
    const cases = [
      ['bali:tmd:4665302989', 'bali:tmd:10600355649', 'trans_metro_dewata,trans_sarbagita'],
      ['bali:tmd:4665302989', 'bali:ts:10601175521', 'trans_metro_dewata,trans_sarbagita'],
    ];
    for (const [from, to, modes] of cases) {
      const response = await plan(from, to, modes);
      expect(response.status).toBe(200);
      const best = response.body.routes[0];
      expect(best.total_est_fare_idr).toBe(4400);
      expect(best.fare_estimated).toBe(false);
      expect(best.jaklingko.applied).toBe(false);
      expect(best.legs.filter((leg) => leg.type === 'ride').length).toBeGreaterThanOrEqual(2);
    }
  });

  it('applies the 180-minute boundary in both operator directions', async () => {
    const { priceRouteLegs } = await import('../src/services/routing/summarize/legFares.js');
    const { rows: rules } = await pool.query("SELECT * FROM fares WHERE region_code='bali' AND is_active");
    const ride = (mode, duration) => ({ type: 'ride', mode, region_code: 'bali',
      route_code: mode === 'trans_sarbagita' ? 'TS1' : 'K2',
      distance_km: 5, est_wait_minutes: 0, est_ride_minutes: duration,
      from_stop: {}, to_stop: {}, stops: [] });
    for (const [first, second, expected] of [
      ['trans_metro_dewata', 'trans_sarbagita', 4400],
      ['trans_sarbagita', 'trans_metro_dewata', 0],
    ]) {
      const legs = [ride(first, 179), ride(second, 1)];
      const priced = priceRouteLegs(legs, new Map(), rules, { date: new Date('2026-12-09T08:00:00+08:00') }, 'bali');
      expect(priced.totalFareIdr).toBe(expected);
      expect(legs[1].est_fare_idr).toBe(0);
      expect(priced.fareEstimated).toBe(false);
    }
    const expired = [ride('trans_metro_dewata', 181), ride('trans_metro_dewata', 1)];
    const priced = priceRouteLegs(expired, new Map(), rules, { date: new Date('2026-12-09T08:00:00+08:00') }, 'bali');
    expect(priced.totalFareIdr).toBe(8800);
  });

  it('connects Bali to Java while keeping the fixture isolated', async () => {
    const response = await plan('bali:bus:10595428184', 'sby:ferry:10288593417', 'bus_antarkota,kapal_feri');
    expect(response.status).toBe(200);
    const fixture = await request(app).get('/api/stops').query({ region: 'semarang_fixture' });
    if (fixture.status === 200 && fixture.body.stops?.length) {
      const result = await request(app).get('/api/routes/plan').query({
        from: ids.get('bali:tmd:10595428152'), to: fixture.body.stops[0].id,
      });
      expect(result.status).toBe(400);
    }
  });

  it('keeps 042 idempotent and shape/transfer gates strict', async () => {
    const before = await pool.query("SELECT (SELECT COUNT(*) FROM stops WHERE region_code='bali') stops,(SELECT COUNT(*) FROM route_stops rs JOIN routes r ON r.id=rs.route_id WHERE r.region_code='bali') calls,(SELECT COUNT(*) FROM route_shapes sh JOIN routes r ON r.id=sh.route_id WHERE r.region_code='bali') shapes");
    await pool.query(await readFile(migration, 'utf8'));
    const after = await pool.query("SELECT (SELECT COUNT(*) FROM stops WHERE region_code='bali') stops,(SELECT COUNT(*) FROM route_stops rs JOIN routes r ON r.id=rs.route_id WHERE r.region_code='bali') calls,(SELECT COUNT(*) FROM route_shapes sh JOIN routes r ON r.id=sh.route_id WHERE r.region_code='bali') shapes");
    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(Number(after.rows[0].stops)).toBe(298);
    expect(Number(after.rows[0].shapes)).toBe(3);
    const gates = await pool.query("SELECT MAX(t.walk_distance_m) max_m FROM transfers t JOIN stops s ON s.id=t.from_stop_id WHERE s.region_code='bali'");
    expect(Number(gates.rows[0].max_m)).toBeLessThanOrEqual(300);
  });
});
