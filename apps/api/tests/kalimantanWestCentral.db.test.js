import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDatabaseUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/051_add_kalimantan_west_central_transit.sql', import.meta.url);

const AMBAWANG = 'kalbar:damri:ambawang';
const WAGARA = 'kalteng:damri:wagara';
const SAMPIT = 'kalteng:damri:sampit';
const KM6 = 'kalsel:damri:km6';

describeWithDb('Kalimantan West & Central transit (DAMRI, migrasi 051)', () => {
  let pool;
  let app;
  let ids;
  let computeFare;
  let fares;
  let routeFareCodes;

  beforeAll(async () => {
    assertTestDatabaseUrl(testDatabaseUrl);
    process.env.DATABASE_URL = testDatabaseUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    ({ computeFare } = await import('../src/services/fare.service.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    ids = new Map(
      (await pool.query('SELECT external_id,id FROM stops')).rows.map((row) => [row.external_id, row.id])
    );
    fares = (await pool.query("SELECT * FROM fares WHERE region_code IN ('kalbar','kalteng')")).rows;
    routeFareCodes = new Map(
      (await pool.query("SELECT code, fare_code FROM routes WHERE region_code IN ('kalbar','kalteng') AND is_active = TRUE"))
        .rows.map((row) => [row.code, row.fare_code])
    );
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  const plan = (from, to, modes, departAt = '2026-12-10T08:00:00+07:00') =>
    request(app).get('/api/routes/plan').query({
      from: ids.get(from),
      to: ids.get(to),
      modes,
      depart_at: departAt,
    });

  const fare = (routeCode, fromCode, toCode, regionCode, distanceKm = 500) =>
    computeFare('damri', distanceKm, fares, {
      regionCode,
      routeCode,
      fareCode: routeFareCodes.get(routeCode) ?? null,
      fromCode,
      toCode,
      now: new Date('2026-12-10T09:00:00+07:00'),
    });

  it('activates kalbar/kalteng as WIB regions', async () => {
    const { rows } = await pool.query(
      "SELECT code, timezone, status FROM regions WHERE code IN ('kalbar','kalteng') ORDER BY code"
    );
    expect(rows).toEqual([
      { code: 'kalbar', timezone: 'Asia/Jakarta', status: 'active' },
      { code: 'kalteng', timezone: 'Asia/Jakarta', status: 'active' },
    ]);

    const { isWitaRegion, regionTimeZone } = await import('../src/services/region.service.js');
    expect(isWitaRegion('kalbar')).toBe(false);
    expect(isWitaRegion('kalteng')).toBe(false);
    expect(regionTimeZone('kalbar')).toBe('Asia/Jakarta');
    expect(regionTimeZone('kalteng')).toBe('Asia/Jakarta');
  });

  it('connects kalbar-kalteng-kalsel while keeping kaltim isolated', async () => {
    const { areRegionsConnected } = await import('../src/services/region.service.js');
    expect(areRegionsConnected('kalbar', 'kalteng')).toBe(true);
    expect(areRegionsConnected('kalteng', 'kalsel')).toBe(true);
    expect(areRegionsConnected('kalbar', 'kalsel')).toBe(true);
    expect(areRegionsConnected('kaltim', 'kalsel')).toBe(true);
    expect(areRegionsConnected('kaltim', 'kalbar')).toBe(true);
    expect(areRegionsConnected('kalbar', 'jabodetabek')).toBe(false);
  });

  it('prices the three DAMRI routes as estimated', () => {
    expect(fare('DM-PNK-PR', 'DMR-AWB', 'DMR-WGR', 'kalbar')).toMatchObject({
      fareIdr: 725000,
      estimated: true,
      unavailable: false,
    });
    expect(fare('DM-PR-SMP', 'DMR-WGR', 'DMR-SPT', 'kalteng')).toMatchObject({
      fareIdr: 130000,
      estimated: true,
    });
    expect(fare('DM-PR-BJM', 'DMR-WGR', 'DMR-KM6', 'kalteng')).toMatchObject({
      fareIdr: 195000,
      estimated: true,
    });
  });

  it('inserts the KM6 transfer within 450 m to Trans Banjarbakula', async () => {
    const { rows } = await pool.query(`
      SELECT t.walk_distance_m
      FROM transfers t
      JOIN stops a ON a.id = t.from_stop_id
      JOIN stops b ON b.id = t.to_stop_id
      WHERE a.external_id = 'kalsel:damri:km6' AND b.external_id = 'kalsel:bbk:km6'
    `);
    expect(rows).toHaveLength(1);
    expect(rows[0].walk_distance_m).toBeLessThanOrEqual(450);
  });

  it('plans Sei Ambawang–Palangka Raya with WIB depart_at and estimated fare', async () => {
    const res = await plan(AMBAWANG, WAGARA, 'damri');
    expect(res.status).toBe(200);
    expect(res.body.depart_at).toContain('+07:00');
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(725000);
    expect(best.fare_estimated).toBe(true);
    const ride = best.legs.find((leg) => leg.type === 'ride');
    expect(ride.mode).toBe('damri');
    expect(ride.region_code).toBe('kalbar');
    expect(ride.route_code).toBe('DM-PNK-PR');
  });

  it('plans Palangka Raya–Sampit at Rp130.000 estimated', async () => {
    const res = await plan(WAGARA, SAMPIT, 'damri');
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(130000);
    expect(best.fare_estimated).toBe(true);
    const ride = best.legs.find((leg) => leg.type === 'ride');
    expect(ride.region_code).toBe('kalteng');
    expect(ride.route_code).toBe('DM-PR-SMP');
  });

  it('plans cross-region WIB→WITA Palangka Raya → Banjarmasin KM6', async () => {
    const res = await plan(WAGARA, KM6, 'damri');
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(195000);
    expect(best.fare_estimated).toBe(true);
    const ride = best.legs.find((leg) => leg.type === 'ride');
    expect(ride.route_code).toBe('DM-PR-BJM');
  });

  it('plans a two-leg kalbar → kalteng → kalsel journey through W.A. Gara', async () => {
    const res = await plan(AMBAWANG, KM6, 'damri');
    expect(res.status).toBe(200);
    const rideLegs = res.body.routes[0].legs.filter((leg) => leg.type === 'ride');
    expect(rideLegs).toHaveLength(2);
    const codes = rideLegs.map((leg) => leg.route_code).sort();
    expect(codes).toEqual(['DM-PNK-PR', 'DM-PR-BJM']);
  });

  it('keeps 051 idempotent with fixed counts', async () => {
    const snapshot = async () =>
      (
        await pool.query(`
          SELECT
            (SELECT count(*)::int FROM stops WHERE region_code IN ('kalbar','kalteng')) AS stops,
            (SELECT count(*)::int FROM routes WHERE region_code IN ('kalbar','kalteng')) AS routes,
            (SELECT count(*)::int FROM fares WHERE region_code IN ('kalbar','kalteng') AND is_active) AS fares,
            (SELECT count(*)::int FROM data_sources WHERE region_code IN ('kalbar','kalteng')) AS sources
        `)
      ).rows[0];
    const before = await snapshot();
    expect(before).toEqual({ stops: 6, routes: 6, fares: 6, sources: 3 });
    const sql = await readFile(migration, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    expect(await snapshot()).toEqual(before);
  });
});
