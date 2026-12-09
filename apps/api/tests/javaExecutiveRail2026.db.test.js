import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/038_add_java_executive_rail_gapeka_2026.sql', import.meta.url);

describeWithDb('GAPEKA 2026 Java commercial trains', () => {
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
      WHERE r.external_id LIKE 'java:executive-2026:%'
    `);
    for (const row of rows) stations.set(`${row.code}/${row.name}`, row.id);
  });

  afterAll(async () => { await pool?.end(); });

  function id(code, name) {
    const value = stations.get(`${code}/${name}`);
    expect(value, `${code} ${name}`).toBeDefined();
    return value;
  }

  async function plan(code, from, to, time, sort = 'fastest') {
    const res = await request(app).get('/api/routes/plan').query({
      from: id(code, from), to: id(code, to), modes: 'ka_lokal', sort,
      depart_at: `2026-12-08T${time}:00+07:00`,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.routes;
  }

  it('stores the 40 regular runs, exact calls and only three new OSM stations', async () => {
    const { rows: [counts] } = await pool.query(`
      SELECT (SELECT COUNT(*)::int FROM routes WHERE external_id LIKE 'java:executive-2026:%') AS routes,
             (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'java:exec:osm:%') AS stations,
             (SELECT COUNT(*)::int FROM route_trip_calls c JOIN routes r ON r.id = c.route_id
              WHERE r.external_id LIKE 'java:executive-2026:%') AS calls,
             (SELECT COUNT(DISTINCT (c.route_id, c.direction_id, c.trip_code))::int
              FROM route_trip_calls c JOIN routes r ON r.id = c.route_id
              WHERE r.external_id LIKE 'java:executive-2026:%') AS trips,
             (SELECT COUNT(*)::int FROM fares WHERE code LIKE 'JAVA-EXEC-%') AS fares,
             (SELECT COUNT(*)::int FROM data_sources WHERE code LIKE 'gapeka-2026-executive-%') AS sources,
             (SELECT COUNT(*)::int FROM transfers WHERE notes LIKE 'GAPEKA 2026 / 038:%') AS transfers
    `);
    expect(counts).toEqual({ routes: 11, stations: 3, calls: 477, trips: 40,
      fares: 11, sources: 11, transfers: 0 });
    const { rows: [audit] } = await pool.query(`
      SELECT COUNT(*)::int AS invalid FROM route_trip_calls c JOIN routes r ON r.id = c.route_id
      WHERE r.external_id LIKE 'java:executive-2026:%' AND
            (c.departure_minute < c.arrival_minute OR c.fare_km IS NOT NULL OR c.trip_code LIKE '%F%')
    `);
    expect(audit.invalid).toBe(0);
    expect(stations.get('BEX/Grati')).toBeUndefined();
    expect(stations.get('PHY/Sasaksaat')).toBeUndefined();
  });

  it.each([
    ['ABA', 'Gambir', 'Surabaya Pasarturi', '07:55', '2'],
    ['AWL', 'Bandung', 'Surabaya Gubeng', '07:45', '10'],
    ['GJY', 'Gambir', 'Malang', '19:05', '50'],
    ['PWJ', 'Gambir', 'Cilacap', '20:35', '68/69'],
    ['BEX', 'Pasar Senen', 'Ketapang', '12:05', '146/147'],
  ])('%s offers its published direct journey %s → %s with an unknown commercial fare',
    async (code, from, to, time, trip) => {
      const routes = await plan(code, from, to, time);
      const direct = routes.find(({ legs }) => legs.length === 1 &&
        legs[0].route_code === code && legs[0].trip_code === trip);
      expect(direct, JSON.stringify(routes.map(({ legs }) => legs.map((l) =>
        [l.route_code, l.trip_code])))).toMatchObject({
        fare_estimated: true, total_est_fare_idr: null, transfer_count: 0,
        jaklingko: { applied: false },
      });
    });

  it('keeps the published Cilacap branch in geographic and timetable order', async () => {
    const routes = await plan('PWJ', 'Gambir', 'Cilacap', '20:35');
    const direct = routes.find(({ legs }) => legs.length === 1 && legs[0].trip_code === '68/69');
    expect(direct.legs[0].stops.map((stop) => stop.name).slice(-4)).toEqual([
      'Kroya', 'Maos', 'Gumilir', 'Cilacap',
    ]);
    expect(direct.est_arrival_wib).toBe('02:39');
  });

  it('keeps the PSO price certain while the faster commercial option has an unknown price', async () => {
    const commercial = await plan('ABA', 'Gambir', 'Surabaya Pasarturi', '07:55');
    expect(commercial[0].legs.some((leg) => leg.route_code === 'ABA')).toBe(true);
    expect(commercial[0].fare_estimated).toBe(true);

    const { rows: [pso] } = await pool.query("SELECT id FROM stops WHERE external_id = 'bdg:ka:FU01'");
    const res = await request(app).get('/api/routes/plan').query({
      from: pso.id, to: id('ABA', 'Surabaya Pasarturi'), modes: 'ka_lokal', sort: 'cheapest',
      depart_at: '2026-12-08T08:30:00+07:00',
    });
    expect(res.status).toBe(200);
    expect(res.body.routes[0]).toMatchObject({
      total_est_fare_idr: 104000, fare_estimated: false,
      legs: [{ route_code: 'ALG' }],
    });
  });

  it('never uses the schema placeholder as a commercial fare', async () => {
    const { computeFare } = await import('../src/services/fare.service.js');
    const { rows } = await pool.query("SELECT * FROM fares WHERE code LIKE 'JAVA-EXEC-%'");
    for (const [regionCode, routeCode] of [
      ['jabodetabek', 'ABA'], ['jabodetabek', 'ASM'], ['bandung_raya', 'AWL'],
      ['jabodetabek', 'ALW'], ['jabodetabek', 'TAK'], ['jabodetabek', 'GJY'],
      ['jabodetabek', 'PWJ'], ['bandung_raya', 'MLB'], ['bandung_raya', 'HRN'],
      ['bandung_raya', 'PHY'], ['jabodetabek', 'BEX'],
    ]) {
      expect(computeFare('ka_lokal', 0, rows, { regionCode, routeCode,
        now: new Date('2026-12-08T00:00:00Z') })).toMatchObject({
        fareIdr: null, estimated: true, unavailable: true,
      });
    }
  });

  it('keeps the fixture region isolated', async () => {
    const client = await pool.connect();
    try {
      await client.query(`INSERT INTO regions (code, name, island, center_lat, center_lng)
        VALUES ('semarang_fixture', 'Semarang Fixture', 'Jawa', -6.98, 110.4)`);
      const { rows: [stop] } = await client.query(`INSERT INTO stops
        (external_id, name, mode, region_code, latitude, longitude)
        VALUES ('test:038:isolated', 'Stop Fixture', 'ka_lokal', 'semarang_fixture', -6.98, 110.4)
        RETURNING id`);
      const res = await request(app).get('/api/routes/plan').query({
        from: id('PWJ', 'Cilacap'), to: stop.id,
      });
      expect(res.status).toBe(400);
    } finally {
      await client.query("DELETE FROM stops WHERE external_id = 'test:038:isolated'");
      await client.query("DELETE FROM regions WHERE code = 'semarang_fixture'");
      client.release();
    }
  });

  it('reapplies 038 twice without creating duplicate rows or walking links beyond 450 m', async () => {
    const sql = readFileSync(migration, 'utf8');
    const count = async () => {
      const { rows: [row] } = await pool.query(`
        SELECT (SELECT COUNT(*)::int FROM routes WHERE external_id LIKE 'java:executive-2026:%') AS routes,
               (SELECT COUNT(*)::int FROM stops WHERE external_id LIKE 'java:exec:osm:%') AS stations,
               (SELECT COUNT(*)::int FROM route_trip_calls c JOIN routes r ON r.id = c.route_id
                WHERE r.external_id LIKE 'java:executive-2026:%') AS calls,
               (SELECT COUNT(*)::int FROM transfers WHERE notes LIKE 'GAPEKA 2026 / 038:%') AS transfers
      `);
      return row;
    };
    const before = await count();
    await pool.query(sql);
    await pool.query(sql);
    expect(await count()).toEqual(before);
    const { rows: [audit] } = await pool.query(`
      SELECT COUNT(*) FILTER (WHERE NOT ST_DWithin(a.geom, b.geom, 450))::int AS outside
      FROM transfers t JOIN stops a ON a.id = t.from_stop_id JOIN stops b ON b.id = t.to_stop_id
      WHERE t.notes LIKE 'GAPEKA 2026 / 038:%'
    `);
    expect(audit.outside).toBe(0);
  });
});
