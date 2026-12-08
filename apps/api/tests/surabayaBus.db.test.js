import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDatabaseUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/035_add_surabaya_bus_network.sql', import.meta.url);

const PURABAYA = 'sby:sb:11126772859';
const RAJAWALI = 'sby:sb:10794188297';
const PANGSUD = 'sby:sb:6464946983';
const PORONG = 'sby:tj:10965719738';
const BUNDER = 'sby:tj:10841176385';
const KERTAJAYA = 'sby:tj:11125102997';
const MENANGGAL = 'sby:tj:10792819340';

describeWithDb('Surabaya Raya bus network', () => {
  let pool;
  let app;
  let stops;

  beforeAll(async () => {
    assertTestDatabaseUrl(testDatabaseUrl);
    process.env.DATABASE_URL = testDatabaseUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    app = createApp();
    const { rows } = await pool.query(
      'SELECT external_id, id FROM stops WHERE external_id = ANY($1::text[]) AND is_active',
      [[PURABAYA, RAJAWALI, PANGSUD, PORONG, BUNDER, KERTAJAYA, MENANGGAL,
        'sby:ka:SC01', 'sby:ka:AE02', 'bdg:ka:FU01', 'sby:ka:PN04']]
    );
    stops = new Map(rows.map(({ external_id, id }) => [external_id, id]));
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  function plan(from, to, modes, departAt = '2026-12-08T08:00:00+07:00') {
    expect(stops.get(from), from).toBeDefined();
    expect(stops.get(to), to).toBeDefined();
    return request(app).get('/api/routes/plan').query({
      from: stops.get(from),
      to: stops.get(to),
      modes,
      depart_at: departAt,
    });
  }

  it.each([
    [PURABAYA, RAJAWALI, 'suroboyo_bus', 'SB-R1'],
    [RAJAWALI, PURABAYA, 'suroboyo_bus', 'SB-R1'],
    [PORONG, BUNDER, 'trans_jatim', 'TJ-K1'],
    [KERTAJAYA, MENANGGAL, 'trans_jatim', 'TJ-K2'],
    [KERTAJAYA, BUNDER, 'trans_jatim', 'TJ-K3'],
  ])('plans %s to %s at the Rp5.000 flat fare', async (from, to, mode, routeCode) => {
    const res = await plan(from, to, mode);
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best).toMatchObject({
      total_est_fare_idr: 5000,
      normal_est_fare_idr: 5000,
      fare_estimated: false,
      jaklingko: { applied: false },
      legs: [{ type: 'ride', mode, route_code: routeCode, est_fare_idr: 5000, region_code: 'surabaya_raya' }],
    });
  });

  it('charges both flat fares when changing operators at Purabaya', async () => {
    const res = await plan(RAJAWALI, BUNDER, 'suroboyo_bus,trans_jatim');
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(10000);
    expect(best.normal_est_fare_idr).toBe(10000);
    expect(best.jaklingko.applied).toBe(false);
    expect(best.legs.filter((leg) => leg.type === 'ride').map((leg) => leg.est_fare_idr)).toEqual([5000, 5000]);
  });

  it.each([
    ['Yogyakarta', 'sby:ka:SC01', PURABAYA, 'suroboyo_bus', ['SC', 'SB-R1'], 'Surabaya Gubeng', 'Wonokromo', '08:00'],
    ['Semarang', 'sby:ka:AE02', BUNDER, 'trans_jatim', ['AE', 'JG', 'PN', 'TJ-K1'], 'Surabaya Pasarturi', 'Waru', '06:20'],
    ['Jakarta', 'bdg:ka:FU01', PANGSUD, 'suroboyo_bus', ['FU', 'SC', 'PN', 'SB-R1'], 'Surabaya Gubeng', 'Surabaya Kota', '05:45'],
  ])('connects %s by rail to a verified bus interchange', async (
    _origin, from, to, mode, routeCodes, hub, interchange, hour
  ) => {
    const res = await plan(from, to, `ka_lokal,${mode}`, `2026-12-08T${hour}:00+07:00`);
    expect(res.status).toBe(200);
    const itinerary = res.body.routes.find((route) => {
      const rides = route.legs.filter((leg) => leg.type === 'ride');
      return routeCodes.every((code) => rides.some((leg) => leg.route_code === code))
        && rides.some((leg) => leg.stops.some((stop) => stop.name === hub))
        && route.legs.some((leg) => leg.type === 'transfer' && leg.from_stop.name === interchange);
    });
    expect(itinerary, JSON.stringify(res.body.routes.map((route) =>
      route.legs.map((leg) => [leg.route_code, leg.from_stop.name, leg.to_stop.name])
    ))).toBeDefined();
    expect(itinerary.jaklingko.applied).toBe(false);
    expect(itinerary.legs.find((leg) => leg.mode === mode).est_fare_idr).toBe(5000);
  });

  it('connects bus back to rail at Waru', async () => {
    const res = await plan(PORONG, 'sby:ka:PN04', 'trans_jatim,ka_lokal');
    expect(res.status).toBe(200);
    expect(res.body.routes[0].legs).toMatchObject([
      { type: 'ride', mode: 'trans_jatim', to_stop: { name: 'Bungurasih' } },
      { type: 'transfer', to_stop: { name: 'Waru' } },
    ]);
  });

  it('keeps the five mapped directions and seeds only transfers within the raw PostGIS limits', async () => {
    const { rows: directions } = await pool.query(`
      SELECT r.code, rs.direction_id, COUNT(*)::int AS stops
      FROM routes r JOIN route_stops rs ON rs.route_id = r.id
      WHERE r.region_code = 'surabaya_raya' AND r.mode IN ('suroboyo_bus', 'trans_jatim')
      GROUP BY r.code, rs.direction_id ORDER BY r.code, rs.direction_id
    `);
    expect(directions).toEqual([
      { code: 'SB-R1', direction_id: 0, stops: 23 },
      { code: 'SB-R1', direction_id: 1, stops: 25 },
      { code: 'TJ-K1', direction_id: 0, stops: 18 },
      { code: 'TJ-K2', direction_id: 0, stops: 17 },
      { code: 'TJ-K3', direction_id: 0, stops: 22 },
    ]);

    const { rows: transfers } = await pool.query(`
      SELECT f.mode AS from_mode, t.mode AS to_mode, walk_distance_m,
             ST_Distance(f.geom, t.geom) AS actual_m
      FROM transfers x JOIN stops f ON f.id = x.from_stop_id JOIN stops t ON t.id = x.to_stop_id
      WHERE f.mode IN ('suroboyo_bus', 'trans_jatim') OR t.mode IN ('suroboyo_bus', 'trans_jatim')
    `);
    expect(transfers).toHaveLength(8);
    const railTransfers = transfers.filter(({ from_mode, to_mode }) => [from_mode, to_mode].includes('ka_lokal'));
    expect(railTransfers).toHaveLength(5);
    for (const transfer of transfers) {
      expect(transfer.actual_m).toBeLessThanOrEqual(railTransfers.includes(transfer) ? 450 : 300);
      expect(transfer.walk_distance_m).toBe(Math.round(transfer.actual_m));
    }
  });

  it('reapplies migration 035 without changing coverage, tariffs, transfers, or service windows', async () => {
    const snapshot = async () => (await pool.query(`
      WITH bus_routes AS (
        SELECT id, external_id FROM routes
        WHERE region_code = 'surabaya_raya' AND mode IN ('suroboyo_bus', 'trans_jatim') AND is_active
      ), bus_stops AS (
        SELECT id FROM stops
        WHERE region_code = 'surabaya_raya' AND mode IN ('suroboyo_bus', 'trans_jatim') AND is_active
      )
      SELECT (SELECT COUNT(*)::int FROM bus_routes) AS routes,
             (SELECT COUNT(*)::int FROM bus_stops) AS stops,
             (SELECT COUNT(*)::int FROM route_stops WHERE route_id IN (SELECT id FROM bus_routes)) AS memberships,
             (SELECT COUNT(*)::int FROM route_service_windows WHERE route_id IN (SELECT id FROM bus_routes)) AS windows,
             (SELECT COUNT(*)::int FROM transfers WHERE from_stop_id IN (SELECT id FROM bus_stops)
                                                    OR to_stop_id IN (SELECT id FROM bus_stops)) AS transfers,
             (SELECT COUNT(*)::int FROM data_sources WHERE region_code = 'surabaya_raya'
                AND mode IN ('suroboyo_bus', 'trans_jatim')) AS sources,
             (SELECT jsonb_object_agg(code, base_fare_idr) FROM fares WHERE region_code = 'surabaya_raya'
                AND mode IN ('suroboyo_bus', 'trans_jatim') AND scheme = 'flat' AND is_active) AS fares
    `)).rows[0];
    const before = await snapshot();
    expect(before).toEqual({
      routes: 4, stops: 101, memberships: 105, windows: 4, transfers: 8, sources: 2,
      fares: { 'SBY-SUROBOYO-BUS': 5000, 'JTM-TRANS-JATIM': 5000 },
    });
    const sql = await readFile(migration, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    expect(await snapshot()).toEqual(before);
  });

  it('rejects routes across the disconnected semarang_fixture region', async () => {
    await pool.query(`
      INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
      VALUES ('semarang_fixture', 'Semarang Fixture', 'Jawa', 'Asia/Jakarta', -6.99, 110.42, 12, 'beta')
      ON CONFLICT (code) DO NOTHING
    `);
    try {
      const { rows } = await pool.query(`
        INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude)
        VALUES ('test:surabaya-bus:disconnected', 'FIX-SB', 'Fixture stop', 'ka_lokal', 'semarang_fixture', -6.99, 110.42)
        RETURNING external_id, id
      `);
      stops.set(rows[0].external_id, rows[0].id);
      const res = await plan(PURABAYA, rows[0].external_id, 'suroboyo_bus,ka_lokal');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/wilayah berbeda/i);
    } finally {
      await pool.query("DELETE FROM stops WHERE external_id = 'test:surabaya-bus:disconnected'");
      await pool.query("DELETE FROM regions WHERE code = 'semarang_fixture' AND NOT EXISTS (SELECT 1 FROM stops WHERE region_code = 'semarang_fixture')");
    }
  });
});
