import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const migration = new URL('../../../db/migrations/048_add_sumut_aceh_transit.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Sumut rail, Kualanamu airport link, and Cut Meutia', () => {
  let pool;
  let app;
  let ids;
  let computeFare;
  let fares;

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    ({ computeFare } = await import('../src/services/fare.service.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({ trustProxy: 1, rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }) });
    ids = new Map((await pool.query('SELECT external_id,id FROM stops')).rows.map((row) => [row.external_id, row.id]));
    fares = (await pool.query("SELECT * FROM fares WHERE region_code IN ('sumut','aceh')")).rows;
  });

  afterAll(async () => { await pool?.end(); });

  const plan = (from, to, time = '06:40') => request(app).get('/api/routes/plan').query({
    from: ids.get(from), to: ids.get(to), depart_at: `2026-12-10T${time}:00+07:00`,
  });
  const fare = (mode, routeCode, fromCode, toCode, regionCode = 'sumut', distanceKm = 100) => computeFare(mode, distanceKm, fares, {
    regionCode, routeCode, fromCode, toCode, now: new Date('2026-12-10T09:00:00+07:00'),
  });

  it('prices bandara, pair, band, and flat fares with no generic fallback', () => {
    expect(fare('ka_bandara', 'SU-BA', 'KNM', 'MDN')).toMatchObject({ fareIdr: 50000, estimated: false, unavailable: false });
    expect(fare('ka_bandara', 'SU-BA', 'MDN', 'KNM')).toMatchObject({ fareIdr: 50000, estimated: false });
    expect(fare('ka_lokal', 'SU-PD', 'TNB', 'MDN')).toMatchObject({ fareIdr: 27000, estimated: false });
    expect(fare('ka_lokal', 'SU-PD', 'KIS', 'MDN')).toMatchObject({ fareIdr: 27000, estimated: false });
    expect(fare('ka_lokal', 'SU-PD', 'TBI', 'MDN', 'sumut', 10)).toMatchObject({ fareIdr: 24000, estimated: false });
    expect(fare('ka_lokal', 'SU-SL', 'KBG', 'MDN')).toMatchObject({ fareIdr: 7000, estimated: false });
    expect(fare('ka_lokal', 'SU-SL', 'BIJ', 'MDN')).toMatchObject({ fareIdr: 5000, estimated: false });
    expect(fare('ka_lokal', 'SU-SL', 'BIJ', 'KBG')).toMatchObject({ fareIdr: 2000, estimated: false });
    expect(fare('ka_lokal', 'SU-SL', 'LBP', 'MDN')).toMatchObject({ fareIdr: 5000, estimated: false });
    expect(fare('ka_lokal', 'SU-SE', 'SIR', 'MDN')).toMatchObject({ fareIdr: 22000, estimated: false });
    expect(fare('ka_lokal', 'SU-SR', 'RAP', 'MDN')).toMatchObject({ fareIdr: 60000, estimated: true });
    expect(fare('ka_lokal', 'AC-CM', 'KBL', 'MUS', 'aceh')).toMatchObject({ fareIdr: 2000, estimated: false });
    expect(fare('ka_lokal', 'SU-DB', 'SIR', 'LAG')).toMatchObject({ fareIdr: null, unavailable: true });
    expect(fare('ka_lokal', 'SU-SR', 'RAP', 'MDN', 'semarang_fixture').fareIdr).not.toBe(60000);
  });

  it('plans Kualanamu to Medan on the actual 06:45 departure with Rp50,000', async () => {
    const result = await plan('sumut:ka:KNM', 'sumut:ka:MDN');
    expect(result.status).toBe(200);
    const ride = result.body.routes[0].legs.find((leg) => leg.type === 'ride');
    expect(ride.mode).toBe('ka_bandara');
    expect(ride.trip_code).toBe('U1');
    expect(result.body.routes[0].total_est_fare_idr).toBe(50000);
    expect(result.body.routes[0].fare_unavailable).toBeUndefined();
  });

  it('keeps 80 runs, 8 routes, and Cut Meutia only in Aceh', async () => {
    const { rows } = await pool.query(`
      SELECT r.code, r.mode, count(DISTINCT (t.trip_code, t.direction_id))::int trips
      FROM routes r JOIN route_trip_stops t ON t.route_id=r.id
      WHERE r.region_code IN ('sumut','aceh') GROUP BY r.code, r.mode ORDER BY r.code`);
    const byCode = Object.fromEntries(rows.map((row) => [row.code, row]));
    expect(rows).toHaveLength(8);
    expect(byCode['SU-BA']).toMatchObject({ mode: 'ka_bandara', trips: 24 });
    expect(byCode['SU-SR'].trips).toBe(6);
    expect(byCode['SU-PD'].trips).toBe(6);
    expect(byCode['SU-SE'].trips).toBe(4);
    expect(byCode['SU-SL'].trips).toBe(20);
    expect(byCode['SU-SLB'].trips).toBe(4);
    expect(byCode['SU-DB'].trips).toBe(8);
    expect(byCode['AC-CM'].trips).toBe(8);
    const { rows: [aceh] } = await pool.query(`SELECT count(*)::int stops FROM stops WHERE region_code='aceh'`);
    expect(aceh.stops).toBe(6);
  });

  it('returns unavailable fares for Datuk Belambangan through the public planner', async () => {
    const result = await plan('sumut:ka:SIR', 'sumut:ka:LAG', '08:00');
    expect(result.status).toBe(200);
    expect(result.body.routes.length).toBeGreaterThan(0);
    expect(result.body.routes[0].fare_unavailable).toBe(true);
    expect(result.body.routes[0].total_est_fare_idr).toBeNull();
  });

  it('keeps both new regions isolated and creates no fabricated transfers', async () => {
    const { areRegionsConnected } = await import('../src/services/region.service.js');
    for (const region of ['aceh', 'jabodetabek', 'sumbar', 'semarang_fixture']) {
      expect(areRegionsConnected('sumut', region)).toBe(false);
    }
    expect((await plan('sumut:ka:MDN', 'jabodetabek:krl:MRI')).status).toBe(400);
    expect((await plan('sumut:ka:MDN', 'aceh:ka:KBL')).status).toBe(400);
    const { rows: [counts] } = await pool.query(`SELECT count(*)::int n FROM transfers x
      JOIN stops a ON a.id=x.from_stop_id JOIN stops b ON b.id=x.to_stop_id
      WHERE a.region_code IN ('sumut','aceh') OR b.region_code IN ('sumut','aceh')`);
    expect(counts.n).toBe(0);
  });

  it('preserves counts, per-trip clocks, and 16 shapes when migration is reapplied', async () => {
    const snapshot = async () => (await pool.query(`SELECT
      (SELECT count(*)::int FROM stops WHERE region_code IN ('sumut','aceh')) stops,
      (SELECT count(*)::int FROM routes WHERE region_code IN ('sumut','aceh')) routes,
      (SELECT count(*)::int FROM route_stops s JOIN routes r ON r.id=s.route_id WHERE r.region_code IN ('sumut','aceh')) route_stops,
      (SELECT count(*)::int FROM route_trip_stops s JOIN routes r ON r.id=s.route_id WHERE r.region_code IN ('sumut','aceh')) calls,
      (SELECT count(*)::int FROM route_shapes s JOIN routes r ON r.id=s.route_id WHERE r.region_code IN ('sumut','aceh')) shapes`)).rows[0];
    const before = await snapshot();
    expect(before).toEqual({ stops: 38, routes: 8, route_stops: 145, calls: 502, shapes: 16 });
    await pool.query(await readFile(migration, 'utf8'));
    expect(await snapshot()).toEqual(before);
  });
});
