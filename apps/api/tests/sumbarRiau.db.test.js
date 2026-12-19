import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const migration = new URL('../../../db/migrations/047_add_sumbar_riau_transit.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Sumbar rail and partial Pekanbaru transit', () => {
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
    fares = (await pool.query("SELECT * FROM fares WHERE region_code IN ('sumbar','riau')")).rows;
  });

  afterAll(async () => { await pool?.end(); });

  const plan = (from, to, time = '08:39') => request(app).get('/api/routes/plan').query({
    from: ids.get(from), to: ids.get(to), depart_at: `2026-12-10T${time}:00+07:00`,
  });
  const fare = (routeCode, fromCode, toCode, regionCode = 'sumbar') => computeFare('ka_lokal', 100, fares, {
    regionCode, routeCode, fromCode, toCode, now: new Date('2026-12-10T09:00:00+07:00'),
  });

  it('charges only verified station pairs, symmetrically, without generic fare fallback', () => {
    for (const [route, from, to, price] of [
      ['SB-P', 'IMA', 'NRS', 5000], ['SB-P-PD', 'PD', 'NRS', 5000],
      ['SB-M', 'PLA', 'BIM', 10000], ['SB-L', 'KTN', 'PD', 5000],
      ['SB-L', 'KTN', 'DUK', 3000], ['SB-L', 'PD', 'DUK', 3000],
    ]) {
      for (const [a, b] of [[from, to], [to, from]]) {
        expect(fare(route, a, b)).toMatchObject({ fareIdr: price, estimated: false, unavailable: false });
      }
    }
    for (const [route, from, to] of [['SB-M', 'PD', 'BIM'], ['SB-L', 'SCN', 'PD'], ['UNKNOWN', 'KTN', 'PD']]) {
      expect(fare(route, from, to)).toMatchObject({ fareIdr: null, unavailable: true });
    }
    expect(fare('SB-L', 'KTN', 'PD', 'semarang_fixture').fareIdr).not.toBe(5000);
    expect(computeFare('ka_lokal', 10, fares.filter((f) => f.code !== 'SUMBAR-PARIAMAN'), {
      regionCode: 'sumbar', routeCode: 'SB-P', now: new Date('2026-12-10'),
    })).toMatchObject({ fareIdr: null, unavailable: true });
  });

  it('uses the actual B4 departure and waits for B6 when B4 has left', async () => {
    const before = await plan('sumbar:ka:IMA', 'sumbar:ka:NRS');
    expect(before.status).toBe(200);
    const ride = before.body.routes[0].legs.find((leg) => leg.type === 'ride');
    expect(ride.trip_code).toBe('B4');
    expect(ride.est_wait_minutes).toBe(1);
    expect(before.body.routes[0].total_est_fare_idr).toBe(5000);
    const after = await plan('sumbar:ka:IMA', 'sumbar:ka:NRS', '08:41');
    expect(after.body.routes[0].legs.find((leg) => leg.type === 'ride').trip_code).toBe('B6');
  });

  it('keeps all 28 runs, short Pariaman termini, and official passing stations', async () => {
    const { rows } = await pool.query(`
      SELECT t.trip_code, r.code, array_agg(s.code ORDER BY rs.stop_sequence) stops
      FROM route_trip_stops t JOIN routes r ON r.id=t.route_id JOIN stops s ON s.id=t.stop_id
      JOIN route_stops rs ON (rs.route_id,rs.direction_id,rs.stop_id)=(t.route_id,t.direction_id,t.stop_id)
      WHERE r.region_code='sumbar' AND r.mode='ka_lokal' GROUP BY t.trip_code,r.code`);
    expect(rows).toHaveLength(28);
    expect(rows.filter((r) => r.code === 'SB-P-PD').map((r) => r.trip_code).sort()).toEqual(['B2', 'B5', 'B8', 'B9']);
    for (const row of rows.filter((r) => r.code === 'SB-P-PD')) {
      expect(row.stops).not.toContain('IMA');
      expect(row.stops).not.toContain('KAJ');
    }
    for (const row of rows.filter((r) => r.code === 'SB-M')) {
      expect(row.stops).not.toContain('LBY');
      expect(row.stops).toContain('BIM');
    }
    expect(rows.filter((r) => r.code === 'SB-P').every((r) => r.stops.includes('KAJ'))).toBe(true);
    const { rows: [anchor] } = await pool.query(`SELECT departure_minute,time_estimated
      FROM route_trip_stops t JOIN stops s ON s.id=t.stop_id
      JOIN routes r ON r.id=t.route_id WHERE r.region_code='sumbar' AND trip_code='B46' AND s.code='PD'`);
    expect(Number(anchor.departure_minute)).toBe(1105);
    expect(anchor.time_estimated).toBe(false);
  });

  it('returns unavailable fares for unverified Minangkabau pairs through the public planner', async () => {
    const result = await plan('sumbar:ka:PD', 'sumbar:ka:BIM', '06:00');
    expect(result.status).toBe(200);
    expect(result.body.routes.length).toBeGreaterThan(0);
    expect(result.body.routes[0].fare_unavailable).toBe(true);
    expect(result.body.routes[0].total_est_fare_idr).toBeNull();
  });

  it('exposes TMP K1 only in the mapped direction with Rp4,000 fare', async () => {
    const from = 'riau:tmp:12799691487';
    const to = 'riau:tmp:12372750877';
    const result = await plan(from, to);
    expect(result.status).toBe(200);
    expect(result.body.routes[0].total_est_fare_idr).toBe(4000);
    expect(result.body.routes[0].legs[0].mode).toBe('trans_metro_pekanbaru');
    expect((await plan(to, from)).body.routes).toHaveLength(0);
  });

  it('keeps both new regions isolated and creates no fabricated transfers', async () => {
    const { areRegionsConnected } = await import('../src/services/region.service.js');
    for (const region of ['riau', 'sumbagsel', 'jabodetabek', 'semarang_fixture']) {
      expect(areRegionsConnected('sumbar', region)).toBe(false);
    }
    for (const destination of ['riau:tmp:12372750877', 'sumbagsel:ka:KPT']) {
      expect((await plan('sumbar:ka:PD', destination)).status).toBe(400);
    }
    const created = await pool.query(`INSERT INTO regions(code,name,island,center_lat,center_lng,status)
      SELECT 'semarang_fixture','Isolation fixture',island,center_lat,center_lng,'beta'
      FROM regions WHERE code='sumbar' ON CONFLICT DO NOTHING RETURNING code`);
    try {
      const { rows: [fixture] } = await pool.query(`INSERT INTO stops(external_id,name,mode,region_code,latitude,longitude)
        SELECT 'test:sumbar-riau:isolation','Isolation fixture',mode,'semarang_fixture',latitude,longitude
        FROM stops WHERE external_id='sumbar:ka:PD' RETURNING id`);
      const isolated = await request(app).get('/api/routes/plan').query({
        from: ids.get('sumbar:ka:PD'), to: fixture.id,
      });
      expect(isolated.status).toBe(400);
    } finally {
      await pool.query("DELETE FROM stops WHERE external_id='test:sumbar-riau:isolation'");
      if (created.rowCount) await pool.query("DELETE FROM regions WHERE code='semarang_fixture'");
    }
    const { rows: [counts] } = await pool.query(`SELECT count(*)::int n FROM transfers x
      JOIN stops a ON a.id=x.from_stop_id JOIN stops b ON b.id=x.to_stop_id
      WHERE a.region_code IN ('sumbar','riau') OR b.region_code IN ('sumbar','riau')`);
    expect(counts.n).toBe(2);
  });

  it('preserves counts, per-trip clocks, and nine shapes when migration is reapplied', async () => {
    const snapshot = async () => (await pool.query(`SELECT
      (SELECT count(*)::int FROM stops WHERE region_code IN ('sumbar','riau')) stops,
      (SELECT count(*)::int FROM routes WHERE region_code IN ('sumbar','riau')) routes,
      (SELECT count(*)::int FROM route_stops s JOIN routes r ON r.id=s.route_id WHERE r.region_code IN ('sumbar','riau')) route_stops,
      (SELECT count(*)::int FROM route_trip_stops s JOIN routes r ON r.id=s.route_id WHERE r.region_code='sumbar') calls,
      (SELECT count(*)::int FROM route_shapes s JOIN routes r ON r.id=s.route_id WHERE r.region_code IN ('sumbar','riau')) shapes`)).rows[0];
    const before = await snapshot();
    expect(before).toEqual({ stops: 50, routes: 6, route_stops: 123, calls: 302, shapes: 9 });
    await pool.query(await readFile(migration, 'utf8'));
    expect(await snapshot()).toEqual(before);
  });

  it('validates every shape endpoint, stop distance, and ordered projection including cropped variants', async () => {
    const { rows: [audit] } = await pool.query(`WITH p AS (
      SELECT sh.route_id,sh.direction_id,rs.stop_sequence,
        ST_Distance(sh.geom::geography,s.geom) metres,
        ST_LineLocatePoint(sh.geom,s.geom::geometry) f,
        row_number()over(partition by sh.route_id,sh.direction_id order by rs.stop_sequence) first,
        row_number()over(partition by sh.route_id,sh.direction_id order by rs.stop_sequence desc) last,
        ST_Distance(ST_StartPoint(sh.geom)::geography,s.geom) start_m,
        ST_Distance(ST_EndPoint(sh.geom)::geography,s.geom) end_m
      FROM route_shapes sh JOIN routes r ON r.id=sh.route_id
      JOIN route_stops rs ON (rs.route_id,rs.direction_id)=(sh.route_id,sh.direction_id)
      JOIN stops s ON s.id=rs.stop_id WHERE r.region_code IN ('sumbar','riau')
    ), o AS (SELECT *,lag(f)over(partition by route_id,direction_id order by stop_sequence) prev FROM p)
    SELECT max(metres) max_m,count(*)filter(where f<prev)::int backtracks,
      max(start_m)filter(where first=1) start_m,max(end_m)filter(where last=1) end_m FROM o`);
    expect(Number(audit.max_m)).toBeLessThanOrEqual(250);
    expect(Number(audit.start_m)).toBeLessThanOrEqual(250);
    expect(Number(audit.end_m)).toBeLessThanOrEqual(250);
    expect(audit.backtracks).toBe(0);
  });
});
