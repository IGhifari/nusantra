import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/037_add_java_pso_rail_gapeka_2026.sql', import.meta.url);

describeWithDb('GAPEKA 2026 Java intercity PSO rail', () => {
  let app;
  let pool;
  const stations = new Map();

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({ trustProxy: 1, rateLimiters: createRateLimiters({
      global: { limit: 1000 }, routePlan: { limit: 1000 },
    }) });
    const { rows } = await pool.query(`
      SELECT DISTINCT r.code, s.name, s.id FROM routes r
      JOIN route_trip_calls c ON c.route_id = r.id
      JOIN stops s ON s.id = c.stop_id
      WHERE r.external_id LIKE 'java:pso-2026:%'
    `);
    for (const row of rows) stations.set(`${row.code}/${row.name}`, row.id);
  });

  afterAll(async () => { await pool?.end(); });

  function id(code, name) {
    const value = stations.get(`${code}/${name}`);
    expect(value, `${code} ${name}`).toBeDefined();
    return value;
  }

  async function plan(code, from, to, time, sort = 'cheapest', day = '2026-12-08') {
    const res = await request(app).get('/api/routes/plan').query({
      from: id(code, from), to: id(code, to), modes: 'ka_lokal', sort,
      depart_at: `${day}T${time}:00+07:00`,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  }

  it.each([
    ['ALG', 'Pasar Senen', 'Surabaya Pasarturi', '08:30', 104000, '306'],
    ['STJ', 'Lempuyangan', 'Ketapang', '06:45', 94000, '312/313'],
    ['KHP', 'Kiaracondong', 'Blitar', '22:10', 84000, '308'],
    ['BGW', 'Pasar Senen', 'Purwosari', '09:10', 74000, '316'],
    ['SRY', 'Pasar Senen', 'Purwokerto', '09:55', 67000, '318/319'],
    ['KJS', 'Kiaracondong', 'Kutoarjo', '20:45', 62000, '326'],
    ['TAL', 'Malang Kotalama', 'Ketapang', '16:25', 62000, '328/329'],
  ])('%s offers %s → %s on the published run at the PSO end-to-end fare',
    async (code, from, to, time, fare, trip) => {
      const { routes } = await plan(code, from, to, time);
      const direct = routes.find(({ legs }) => legs.length === 1 && legs[0].route_code === code);
      expect(direct, JSON.stringify(routes.map(({ legs }) => legs.map((l) => [l.route_code, l.trip_code])))).toMatchObject({
        total_est_fare_idr: fare, fare_estimated: false, transfer_count: 0,
        jaklingko: { applied: false },
        legs: [{ trip_code: trip, est_fare_idr: fare }],
      });
      if (['ALG', 'KHP', 'STJ'].includes(code)) expect(routes[0]).toBe(direct);
    });

  it('keeps both Sri Tanjung calls in Wonokromo and Surabaya Gubeng on the same ticket', async () => {
    const { routes } = await plan('STJ', 'Lempuyangan', 'Ketapang', '06:50');
    const trip = routes.find(({ legs }) => legs.length === 1 && legs[0].trip_code === '312/313');
    const tail = trip.legs[0].stops.map((s) => s.name);
    const kota = tail.indexOf('Surabaya Kota');
    expect(tail.slice(kota - 2, kota + 3)).toEqual([
      'Wonokromo', 'Surabaya Gubeng', 'Surabaya Kota', 'Surabaya Gubeng', 'Wonokromo',
    ]);
    expect(trip.est_arrival_wib).toBe('19:55');
  });

  it('boards the previous service day near midnight and charges the short fare', async () => {
    const { routes } = await plan('KHP', 'Cipeundeuy', 'Blitar', '00:01');
    const trip = routes.find(({ legs }) => legs.length === 1 && legs[0].trip_code === '308');
    expect(trip).toMatchObject({ est_arrival_wib: '12:00', legs: [{ est_wait_minutes: 1 }] });

    const short = await plan('ALG', 'Pasar Senen', 'Cirebon Prujakan', '08:35');
    expect(short.routes.find(({ legs }) => legs.length === 1 && legs[0].trip_code === '306'))
      .toMatchObject({ total_est_fare_idr: 49000, fare_estimated: false });
  });

  it('applies both PSO tiers on every route using the published distance threshold', async () => {
    const { computeFare } = await import('../src/services/fare.service.js');
    const { rows } = await pool.query("SELECT * FROM fares WHERE code LIKE 'JAVA-PSO-%'");
    for (const [code, regionCode, threshold, lower, upper] of [
      ['ALG', 'jabodetabek', 290, 49000, 104000],
      ['STJ', 'surabaya_raya', 460, 88000, 94000],
      ['KHP', 'bandung_raya', 526, 80000, 84000],
      ['BGW', 'jabodetabek', 425, 70000, 74000],
      ['SRY', 'bandung_raya', 332, 63000, 67000],
      ['KJS', 'bandung_raya', 240, 58000, 62000],
      ['TAL', 'surabaya_raya', 235, 58000, 62000],
    ]) {
      const options = { routeCode: code, regionCode, now: new Date('2026-12-08T00:00:00Z') };
      expect(computeFare('ka_lokal', 0, rows, { ...options, fareDistanceKm: threshold }))
        .toMatchObject({ fareIdr: lower, estimated: false });
      expect(computeFare('ka_lokal', 0, rows, { ...options, fareDistanceKm: threshold + 0.1 }))
        .toMatchObject({ fareIdr: upper, estimated: false });
    }
  });

  it('can use a route registered in Jabodetabek between two stations in another region', async () => {
    const { routes } = await plan('ALG', 'Semarang Poncol', 'Tegal', '15:00');
    expect(routes.some(({ legs }) => legs.length === 1 && legs[0].route_code === 'ALG')).toBe(true);
  });

  it('keeps an unrelated fixture region isolated', async () => {
    const client = await pool.connect();
    try {
      await client.query(`INSERT INTO regions (code, name, island, center_lat, center_lng)
        VALUES ('semarang_fixture', 'Semarang Fixture', 'Jawa', -6.98, 110.4)`);
      const { rows: [stop] } = await client.query(`INSERT INTO stops
        (external_id, name, mode, region_code, latitude, longitude)
        VALUES ('test:037:isolated', 'Stop Fixture', 'ka_lokal', 'semarang_fixture', -6.98, 110.4)
        RETURNING id`);
      const res = await request(app).get('/api/routes/plan').query({
        from: id('ALG', 'Semarang Poncol'), to: stop.id,
      });
      expect(res.status).toBe(400);
    } finally {
      await client.query("DELETE FROM stops WHERE external_id = 'test:037:isolated'");
      await client.query("DELETE FROM regions WHERE code = 'semarang_fixture'");
      client.release();
    }
  });

  it('reapplies 037 without duplicating data and keeps every new transfer within 450 m', async () => {
    async function counts() {
      const { rows: [row] } = await pool.query(`
        SELECT (SELECT COUNT(*)::int FROM routes WHERE external_id LIKE 'java:pso-2026:%') AS routes,
               (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'java:pso:osm:%') AS stations,
               (SELECT COUNT(*)::int FROM route_trip_calls c JOIN routes r ON r.id = c.route_id
                WHERE r.external_id LIKE 'java:pso-2026:%') AS calls,
               (SELECT COUNT(DISTINCT (route_id, direction_id, trip_code))::int
                FROM route_trip_calls c JOIN routes r ON r.id = c.route_id
                WHERE r.external_id LIKE 'java:pso-2026:%') AS trips,
               (SELECT COUNT(*)::int FROM data_sources WHERE code LIKE 'gapeka-2026-pso-%') AS sources,
               (SELECT COUNT(*)::int FROM fares WHERE code LIKE 'JAVA-PSO-%') AS fares,
               (SELECT COUNT(*)::int FROM transfers WHERE notes LIKE 'GAPEKA 2026 / 037:%') AS transfers
      `);
      return row;
    }
    const before = await counts();
    // 037 owns 17 rail-to-transit transfers on a fresh 001->044 run. The valid
    // Ketapang station <-> Pelabuhan Ketapang ferry transfer (385 m, same ordered ids)
    // is created by migration 044, so 037 must not count it; re-running 037 stays at
    // 17 because 044's transfer already satisfies the NOT EXISTS guard.
    expect(before).toEqual({ routes: 7, stations: 15, calls: 371, trips: 16, sources: 7, fares: 7, transfers: 17 });
    const sql = readFileSync(migration, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    expect(await counts()).toEqual(before);

    const { rows: [audit] } = await pool.query(`
      SELECT count(*) FILTER (WHERE NOT ST_DWithin(a.geom, b.geom, 450))::int AS outside
      FROM transfers t JOIN stops a ON a.id = t.from_stop_id JOIN stops b ON b.id = t.to_stop_id
      WHERE t.notes LIKE 'GAPEKA 2026 / 037:%'
    `);
    expect(audit.outside).toBe(0);
    expect(stations.get('STJ/Malasan')).toBeUndefined();
    expect(stations.get('TAL/Grati')).toBeUndefined();
  });
});
