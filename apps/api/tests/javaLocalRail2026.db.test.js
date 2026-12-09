import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/036_add_java_local_rail_gapeka_2026.sql', import.meta.url);

describeWithDb('GAPEKA 2026 local rail', () => {
  let pool;
  let app;
  const stations = new Map();

  beforeAll(async () => {
    assertTestDatabaseUrl(testDbUrl);
    process.env.DATABASE_URL = testDbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({ trustProxy: 1, rateLimiters: createRateLimiters({
      global: { limit: 1000 }, routePlan: { limit: 1000 },
    }) });
    const { rows } = await pool.query(`
      SELECT DISTINCT r.code AS route, s.name, s.id FROM route_stops rs
      JOIN routes r ON r.id = rs.route_id JOIN stops s ON s.id = rs.stop_id
      WHERE r.external_id LIKE 'java:gapeka-2026:%'
    `);
    for (const row of rows) stations.set(`${row.route}/${row.name}`, row.id);
  });

  afterAll(async () => { await pool?.end(); });

  function station(route, name) {
    const id = stations.get(`${route}/${name}`);
    expect(id, `${route} ${name}`).toBeDefined();
    return id;
  }

  async function plan(from, to, time, modes = 'ka_lokal', sort = 'fastest') {
    const res = await request(app).get('/api/routes/plan').query({
      from, to, modes, sort, depart_at: `2026-12-08T${time}:00+07:00`,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  }

  it.each([
    ['PR', 'Yogyakarta', 'Kutoarjo', '06:40', 8000, '515'],
    ['PR', 'Yogyakarta', 'Kebumen', '19:20', 10000, '521'],
    ['PR', 'Kebumen', 'Yogyakarta', '04:30', 10000, '522'],
    ['BK', 'Purwosari', 'Wonogiri', '13:20', 4000, '532'],
    ['BK', 'Wonogiri', 'Purwosari', '17:55', 4000, '533'],
    ['BIAS', 'Bandara Adi Soemarmo', 'Solo Balapan', '05:30', 7000, '600'],
    ['BIAS', 'Bandara Adi Soemarmo', 'Sragen', '05:30', 20000, '600'],
    ['BIAS', 'Bandara Adi Soemarmo', 'Madiun', '05:30', 40000, '600'],
    ['BIAS', 'Bandara Adi Soemarmo', 'Caruban', '08:20', 40000, '596'],
    ['KS', 'Semarang Poncol', 'Weleri', '12:35', 10000, '511'],
    ['KS', 'Semarang Tawang', 'Ngrombo', '07:20', 10000, '512'],
    ['DH', 'Surabaya Kota', 'Kediri', '03:50', 15000, '435/436'],
    ['DH', 'Surabaya Kota', 'Blitar', '03:50', 15000, '435/436'],
    ['SP', 'Surabaya Kota', 'Pasuruan', '08:25', 6000, '477'],
    ['BS', 'Surabaya Pasarturi', 'Cepu', '08:30', 13000, '463'],
    ['PDW', 'Jember', 'Ketapang', '05:00', 8000, '507'],
  ])('%s %s → %s follows the published trip and fare', async (code, from, to, time, fare, trip) => {
    const { routes } = await plan(station(code, from), station(code, to), time);
    const direct = routes.find(({ legs }) => legs.length === 1 && legs[0].route_code === code);
    expect(direct).toMatchObject({
      total_est_fare_idr: fare, fare_estimated: false, has_assumed_hours: false,
      jaklingko: { applied: false },
      legs: [{ trip_code: trip, from_stop: { name: from }, to_stop: { name: to }, est_fare_idr: fare }],
    });
  });

  it('does not publish an unverified short Prameks fare', async () => {
    const { routes } = await plan(station('PR', 'Kutowinangun'), station('PR', 'Kebumen'), '19:00');
    expect(routes[0]).toMatchObject({ total_est_fare_idr: null, fare_unavailable: true });
    expect(routes[0].legs[0]).toMatchObject({ route_code: 'PR', trip_code: '521', est_fare_idr: null });
  });

  it('uses the actual stop times and does not swap Dhoho runs or invent a reverse direction', async () => {
    const onward = await plan(station('DH', 'Surabaya Kota'), station('DH', 'Blitar'), '03:55');
    const ride = onward.routes.find(({ legs }) => legs.length === 1 && legs[0].route_code === 'DH');
    expect(ride.legs[0].est_wait_minutes).toBe(0);
    expect(ride.legs[0].stops.map((stop) => stop.name)).toEqual(expect.arrayContaining([
      'Kertosono', 'Kediri', 'Tulungagung', 'Blitar',
    ]));
    const last = await plan(station('DH', 'Surabaya Kota'), station('DH', 'Kertosono'), '20:10');
    expect(last.routes[0].legs[0]).toMatchObject({ trip_code: '445', est_wait_minutes: 5 });
    const afterLast = await plan(station('DH', 'Surabaya Kota'), station('DH', 'Blitar'), '20:10');
    expect(afterLast.routes.some(({ legs }) => legs.length === 1 && legs[0].route_code === 'DH')).toBe(false);
    const reverse = await plan(station('DH', 'Blitar'), station('DH', 'Kertosono'), '07:00');
    expect(reverse.routes.every(({ legs }) => !legs.some((leg) => leg.route_code === 'DH' &&
      leg.from_stop.name === 'Blitar' && leg.to_stop.name === 'Kertosono'))).toBe(true);
  });

  it('flags a Dhoho call published without a station time', async () => {
    const { routes } = await plan(station('DH', 'Boharan'), station('DH', 'Kertosono'), '04:30');
    expect(routes[0]).toMatchObject({
      has_assumed_hours: true,
      fare_estimated: false,
      legs: [{ trip_code: '435/436', departure_time_estimated: true }],
    });
  });

  it('does not offer a supas pass-through as a call or carry a Madiun terminator to Caruban', async () => {
    const supas = await plan(station('SP', 'Surabaya Kota'), station('SP', 'Pasuruan'), '02:15');
    const first = supas.routes.find(({ legs }) => legs[0].trip_code === '475');
    for (const skipped of ['Wonokromo', 'Gedangan', 'Tanggulangin', 'Porong']) {
      expect(first.legs[0].stops.map((stop) => stop.name)).not.toContain(skipped);
    }
    const caruban = await plan(station('BIAS', 'Bandara Adi Soemarmo'), station('BIAS', 'Caruban'), '08:26', 'ka_lokal', 'cheapest');
    const direct = caruban.routes.find(({ legs }) => legs.length === 1 && legs[0].route_code === 'BIAS');
    expect(direct.legs[0].trip_code).toBe('604');
  });

  it('connects the KRL from Yogyakarta to Batara Kresna in Purwosari', async () => {
    const { rows: [origin] } = await pool.query("SELECT id FROM stops WHERE external_id = 'diy:krl:YK'");
    const { routes } = await plan(origin.id, station('BK', 'Wonogiri'), '07:00', 'krl_diy,ka_lokal');
    const multimodal = routes.find(({ legs }) => legs.some((l) => l.mode === 'krl_diy') &&
      legs.some((l) => l.route_code === 'BK'));
    expect(multimodal).toBeDefined();
    expect(multimodal.jaklingko.applied).toBe(false);
    expect(multimodal.legs.find((l) => l.route_code === 'BK')).toMatchObject({
      from_stop: { name: 'Purwosari' }, est_fare_idr: 4000,
    });
  });

  it('preserves the fixture region isolation', async () => {
    const client = await pool.connect();
    try {
      await client.query(`INSERT INTO regions (code, name, island, center_lat, center_lng)
        VALUES ('semarang_fixture', 'Semarang Fixture', 'Jawa', -6.98, 110.4)`);
      const { rows: [stop] } = await client.query(`INSERT INTO stops
        (external_id, name, mode, region_code, latitude, longitude)
        VALUES ('test:036:isolated', 'Stop Fixture', 'ka_lokal', 'semarang_fixture', -6.98, 110.4)
        RETURNING id`);
      const res = await request(app).get('/api/routes/plan').query({
        from: station('KS', 'Semarang Tawang'), to: stop.id,
      });
      expect(res.status).toBe(400);
    } finally {
      await client.query("DELETE FROM stops WHERE external_id = 'test:036:isolated'");
      await client.query("DELETE FROM regions WHERE code = 'semarang_fixture'");
      client.release();
    }
  });

  it('reapplies migration 036 with a stable dataset and no walk over 450 m', async () => {
    async function snapshot() {
      const { rows: [counts] } = await pool.query(`
        WITH network AS (SELECT id FROM routes WHERE external_id LIKE 'java:gapeka-2026:%')
        SELECT (SELECT count(*)::int FROM network) AS routes,
               (SELECT count(*)::int FROM stops WHERE external_id LIKE 'java:ka:osm:%') AS stations,
               (SELECT count(*)::int FROM route_stops WHERE route_id IN (SELECT id FROM network)) AS topology,
               (SELECT count(DISTINCT (route_id, direction_id, trip_code))::int FROM route_trip_stops
                  WHERE route_id IN (SELECT id FROM network)) AS trips,
               (SELECT count(*)::int FROM route_trip_stops WHERE route_id IN (SELECT id FROM network)) AS calls,
               (SELECT count(*)::int FROM route_service_windows WHERE route_id IN (SELECT id FROM network)) AS windows,
               (SELECT count(*)::int FROM data_sources WHERE doc_path = 'data/java_local_rail_2026_sources.md') AS sources,
               (SELECT count(*)::int FROM transfers WHERE notes LIKE 'GAPEKA 2026 / 036:%') AS transfers
      `);
      return counts;
    }

    const before = await snapshot();
    expect(before).toEqual({ routes: 8, stations: 78, topology: 179, trips: 55, calls: 624, windows: 8, sources: 8, transfers: 56 });
    const sql = readFileSync(migration, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    expect(await snapshot()).toEqual(before);

    const { rows: [distances] } = await pool.query(`
      SELECT MAX(ST_Distance(a.geom, b.geom)) AS max_m,
             COUNT(*) FILTER (WHERE NOT ST_DWithin(a.geom, b.geom, 450))::int AS outside,
             COUNT(*) FILTER (WHERE a.mode IN ('suroboyo_bus', 'trans_jatim')
               OR b.mode IN ('suroboyo_bus', 'trans_jatim'))::int AS surabaya_bus_edges
      FROM transfers t JOIN stops a ON a.id = t.from_stop_id JOIN stops b ON b.id = t.to_stop_id
      WHERE t.notes LIKE 'GAPEKA 2026 / 036:%'
    `);
    expect(Number(distances.max_m)).toBeLessThanOrEqual(450);
    expect(distances.outside).toBe(0);
    expect(distances.surabaya_bus_edges).toBe(1);
  });
});
