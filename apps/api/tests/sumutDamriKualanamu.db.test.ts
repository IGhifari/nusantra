import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const migration = new URL('../../../db/migrations/077_add_sumut_damri_kualanamu.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Sumut DAMRI Kualanamu connectivity (Phase 15.7F)', () => {
  let pool: import('pg').Pool;
  let app: import('express').Express;
  let ids: Map<string, string>;
  let computeFare: typeof import('../src/services/fare.service.js').computeFare;
  let fares: import('../src/types/transit.js').FareRule[];

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    ({ computeFare } = await import('../src/services/fare.service.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    const stopRows = await pool.query<{ external_id: string; id: string }>('SELECT external_id, id::text FROM stops');
    ids = new Map(stopRows.rows.map((row) => [row.external_id, row.id]));
    fares = (await pool.query<import('../src/types/transit.js').FareRule>("SELECT * FROM fares WHERE region_code = 'sumut'")).rows;
  });

  afterAll(async () => {
    await pool?.end();
  });

  const plan = (from: string, to: string, departAt: string) =>
    request(app).get('/api/routes/plan').query({
      from: ids.get(from),
      to: ids.get(to),
      depart_at: departAt,
    });

  it('plans directional KNO <-> Plaza Medan Fair, overnight 23:00, missed closing, multimodal SU-BA transfer, and narrow fare isolation', async () => {
    const out = await plan('sumut:damri:kno', 'sumut:damri:plaza_medan_fair', '2026-12-19T07:30:00+07:00');
    expect(out.status).toBe(200);
    expect(out.body.routes.length).toBeGreaterThan(0);
    const outRoute = out.body.routes[0];
    expect(outRoute.total_est_fare_idr).toBe(40000);
    expect(outRoute.fare_estimated).toBe(true);
    expect(outRoute.has_assumed_hours).toBe(true);
    expect(outRoute.est_arrival_wib).toBe('09:15');
    expect(outRoute.legs[0].route_code).toBe('DM-KNO-PMF');
    expect(outRoute.legs[0].trip_code).toBe('DM-KNO-PMF-08');
    expect(outRoute.legs[0].est_wait_minutes).toBe(30);
    expect(outRoute.legs[0].est_ride_minutes).toBe(75);
    expect(outRoute.legs[0].distance_km).toBe(24.17);
    expect(outRoute.warnings.join(' ')).toContain('garis lurus');

    const overnight = await plan('sumut:damri:kno', 'sumut:damri:plaza_medan_fair', '2026-12-19T22:45:00+07:00');
    expect(overnight.status).toBe(200);
    expect(overnight.body.routes[0].est_arrival_wib).toBe('00:15');
    expect(overnight.body.routes[0].legs[0].trip_code).toBe('DM-KNO-PMF-23');

    const rev = await plan('sumut:damri:plaza_medan_fair', 'sumut:damri:kno', '2026-12-19T03:45:00+07:00');
    expect(rev.status).toBe(200);
    expect(rev.body.routes[0].total_est_fare_idr).toBe(40000);
    expect(rev.body.routes[0].est_arrival_wib).toBe('05:15');
    expect(rev.body.routes[0].legs[0].trip_code).toBe('DM-KNO-PMF-R04');
    expect(rev.body.routes[0].legs[0].distance_km).toBe(24.17);

    const missed = await plan('sumut:damri:plaza_medan_fair', 'sumut:damri:kno', '2026-12-19T19:30:00+07:00');
    expect(missed.status).toBe(200);
    expect(missed.body.routes).toHaveLength(0);
    expect(missed.body.next_service_at).toBe('04:00');

    const multi = await plan('sumut:ka:MDN', 'sumut:damri:plaza_medan_fair', '2026-12-19T07:00:00+07:00');
    expect(multi.status).toBe(200);
    expect(multi.body.routes[0].warnings.join(' ')).toContain('Jarak jalan kaki belum terukur');
    expect(multi.body.routes.length).toBeGreaterThan(0);
    const multiLegs = multi.body.routes[0].legs;
    expect(multiLegs.some((leg: { route_code?: string }) => leg.route_code === 'SU-BA')).toBe(true);
    expect(multiLegs.some((leg: { type: string }) => leg.type === 'transfer')).toBe(true);
    expect(multiLegs.some((leg: { route_code?: string }) => leg.route_code === 'DM-KNO-PMF')).toBe(true);

    const { rows: [routeRow] } = await pool.query("SELECT fare_code FROM routes WHERE code = 'DM-KNO-PMF' AND is_active = TRUE");
    expect(computeFare('damri', 38, fares, {
      regionCode: 'sumut',
      routeCode: 'DM-KNO-PMF',
      fareCode: routeRow?.fare_code ?? null,
    })).toMatchObject({
      fareIdr: 40000,
      estimated: true,
      unavailable: false,
      ruleCode: 'SUMUT-DAMRI-KNO-PMF',
    });
    expect(computeFare('damri', 38, fares, { regionCode: 'sumut', routeCode: 'DM-SU-UNMAPPED', fareCode: null })).toMatchObject({
      fareIdr: null,
      estimated: true,
      unavailable: true,
    });
  });

  it('preserves the service-day horizon without a midnight walking loop', async () => {
    for (const time of ['23:01', '23:57', '23:58', '23:59']) {
      const res = await plan('sumut:damri:kno', 'sumut:damri:plaza_medan_fair', `2026-12-19T${time}:00+07:00`);
      expect(res.body).toMatchObject({ routes: [], next_service_at: '08:00' });
      expect(res.body.service_notice).toContain('2026-12-20');
    }
    for (const [time, wait, arrival] of [
      ['23:00', 0, '2026-12-20T00:15:00+07:00'],
      ['00:00', 480, '2026-12-19T09:15:00+07:00'],
      ['00:01', 479, '2026-12-19T09:15:00+07:00'],
    ] as const) {
      const res = await plan('sumut:damri:kno', 'sumut:damri:plaza_medan_fair', `2026-12-19T${time}:00+07:00`);
      expect(res.body.routes[0]).toMatchObject({ est_arrival_at: arrival, transfer_count: 0,
        legs: [{ type: 'ride', est_wait_minutes: wait, est_ride_minutes: 75 }] });
    }
  });

  it('keeps one eligible airport walk each way at both rail hubs', async () => {
    const { getNetwork } = await import('../src/services/routing/networkLoader.js');
    for (const [region, bus, rail] of [['sumut', 'sumut:damri:kno', 'sumut:ka:KNM'], ['sumbar', 'sumbar:damri:bim', 'sumbar:ka:BIM']]) {
      const net = await getNetwork(region);
      const { rows } = await pool.query('SELECT ST_DWithin(a.geom,b.geom,450) AS eligible FROM stops a, stops b WHERE a.external_id=$1 AND b.external_id=$2', [bus, rail]);
      expect(rows).toEqual([{ eligible: true }]);
      for (const [a,b] of [[bus, rail], [rail, bus]]) {
        expect(net.adj.get(Number(ids.get(a)))?.filter(e => e.kind === 'transfer' && e.toStopId === Number(ids.get(b)))).toHaveLength(1);
      }
    }
  });

  it('keeps migrations 077 and 078 idempotent without restoring zero distances', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const snapshot = async () =>
        (
          await client.query(`
            SELECT
              (SELECT count(*)::int FROM stops WHERE external_id IN ('sumut:damri:kno','sumut:damri:plaza_medan_fair')) stops,
              (SELECT count(*)::int FROM routes WHERE external_id = 'sumut:damri:kno-plaza-medan-fair') routes,
              (SELECT count(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.external_id = 'sumut:damri:kno-plaza-medan-fair') route_stops,
              (SELECT count(*)::int FROM route_trip_stops t JOIN routes r ON r.id = t.route_id WHERE r.external_id = 'sumut:damri:kno-plaza-medan-fair') calls,
              (SELECT count(*)::int FROM transfers x JOIN stops a ON a.id = x.from_stop_id JOIN stops b ON b.id = x.to_stop_id WHERE 'sumut:damri:kno' IN (a.external_id, b.external_id)) transfers,
              (SELECT count(*)::int FROM fares WHERE code = 'SUMUT-DAMRI-KNO-PMF') fares,
              (SELECT count(*)::int FROM data_sources WHERE code = 'sumut-damri-kno-plaza-medan-fair') sources
          `)
        ).rows[0];

      const expected = { stops: 2, routes: 1, route_stops: 4, calls: 64, transfers: 2, fares: 1, sources: 1 };
      expect(await snapshot()).toEqual(expected);
      const sql = (await readFile(migration, 'utf8')).replace(/^(?:BEGIN|COMMIT);\r?$/gm, '');
      await client.query(sql);
      await client.query(sql);
      expect(await snapshot()).toEqual(expected);
      const fix = await readFile(new URL('078_fix_sumut_damri_distance.sql', migration), 'utf8');
      expect((await client.query(fix)).rowCount).toBe(2);
      expect((await client.query(fix)).rowCount).toBe(0);
      const distances = await client.query(`SELECT distance_from_prev_km::float8 AS segment, cumulative_distance_km::float8 AS total
        FROM route_stops JOIN routes ON routes.id=route_id WHERE routes.code='DM-KNO-PMF' ORDER BY direction_id,stop_sequence`);
      const pair = [{ segment: 0, total: 0 }, { segment: 24.17, total: 24.17 }];
      expect(distances.rows).toEqual([...pair, ...pair]);
      expect(await snapshot()).toEqual(expected);
    } finally {
      try { await client.query('ROLLBACK'); } finally { client.release(); }
    }
  });
});
