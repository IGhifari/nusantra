import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDatabaseUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/050_add_kalimantan_east_south_transit.sql', import.meta.url);

const SEMAYANG = 'kaltim:bacitra:semayang';
const SEPINGGAN = 'kaltim:bacitra:sepinggan';
const BATU_AMPAR = 'kaltim:bacitra:batu-ampar';
const GAMBIT = 'kalsel:bbk:gambut-barakat';
const TAMAN_SIRING = 'kalsel:bbk:taman-siring';
const IKN = 'kaltim:damri:ikn';

describeWithDb('Kalimantan East & South transit (Bacitra, Banjarbakula, DAMRI)', () => {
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
    fares = (await pool.query("SELECT * FROM fares WHERE region_code IN ('kaltim','kalsel')")).rows;
    routeFareCodes = new Map(
      (await pool.query("SELECT code, fare_code FROM routes WHERE region_code IN ('kaltim','kalsel') AND fare_code IS NOT NULL"))
        .rows.map((row) => [row.code, row.fare_code])
    );
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  const plan = (from, to, modes, departAt = '2026-12-11T08:00:00+08:00') =>
    request(app).get('/api/routes/plan').query({
      from: ids.get(from),
      to: ids.get(to),
      modes,
      depart_at: departAt,
    });

  const fare = (mode, routeCode, fromCode, toCode, regionCode, distanceKm = 10) =>
    computeFare(mode, distanceKm, fares, {
      regionCode,
      routeCode,
      fareCode: routeFareCodes.get(routeCode) ?? null,
      fromCode,
      toCode,
      now: new Date('2026-12-11T09:00:00+08:00'),
    });

  it('activates kaltim/kalsel as WITA regions with the new modes', async () => {
    const { rows: regions } = await pool.query(
      `SELECT code, timezone, status FROM regions WHERE code IN ('kaltim','kalsel') ORDER BY code`
    );
    expect(regions).toEqual([
      { code: 'kalsel', timezone: 'Asia/Makassar', status: 'active' },
      { code: 'kaltim', timezone: 'Asia/Makassar', status: 'active' },
    ]);

    const { areRegionsConnected, isWitaRegion, regionTimeZone } = await import(
      '../src/services/region.service.js'
    );
    expect(isWitaRegion('kaltim')).toBe(true);
    expect(isWitaRegion('kalsel')).toBe(true);
    expect(regionTimeZone('kaltim')).toBe('Asia/Makassar');
    expect(regionTimeZone('kalsel')).toBe('Asia/Makassar');
    expect(areRegionsConnected('kaltim', 'kalsel')).toBe(true);
    expect(areRegionsConnected('kaltim', 'jabodetabek')).toBe(false);
    expect(areRegionsConnected('kalsel', 'bali')).toBe(false);
  });

  it('prices Bacitra short/long, Banjarbakula flat, and DAMRI estimated fares', () => {
    expect(fare('bacitra', 'K1', 'BTR-SMG', 'BTR-SPG', 'kaltim')).toMatchObject({
      fareIdr: 2000,
      estimated: false,
      unavailable: false,
    });
    expect(fare('bacitra', 'K2A', 'BTR-BTA', 'BTR-PLN', 'kaltim')).toMatchObject({
      fareIdr: 4500,
      estimated: false,
    });
    expect(fare('trans_banjarbakula', '1B', 'BBK-GMB', 'BBK-TSR', 'kalsel')).toMatchObject({
      fareIdr: 5000,
      estimated: false,
    });
    expect(fare('damri', 'DM-IKN', 'BTR-BTA', 'DMR-IKN', 'kaltim', 90)).toMatchObject({
      fareIdr: 43000,
      estimated: true,
    });
    expect(fare('damri', 'DM-SMQ', 'BTR-BTA', 'DMR-SMQ', 'kaltim', 180)).toMatchObject({
      fareIdr: 160000,
      estimated: true,
    });
    expect(fare('damri', 'DM-BJM', 'BTR-BTA', 'DMR-GMB', 'kalsel', 300)).toMatchObject({
      fareIdr: 310000,
      estimated: true,
    });
  });

  it('plans Bacitra K1 Semayang–Sepinggan with WITA depart_at and flat fare', async () => {
    const res = await plan(SEMAYANG, SEPINGGAN, 'bacitra');
    expect(res.status).toBe(200);
    expect(res.body.depart_at).toContain('+08:00');
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(2000);
    expect(best.fare_estimated).toBe(false);
    expect(best.jaklingko.applied).toBe(false);
    const ride = best.legs.find((leg) => leg.type === 'ride');
    expect(ride.mode).toBe('bacitra');
    expect(ride.region_code).toBe('kaltim');
    expect(ride.route_code).toBe('K1');
  });

  it('plans Banjarbakula 1B Gambut–Taman Siring at Rp5.000', async () => {
    const res = await plan(GAMBIT, TAMAN_SIRING, 'trans_banjarbakula');
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(5000);
    expect(best.fare_estimated).toBe(false);
    const ride = best.legs.find((leg) => leg.type === 'ride');
    expect(ride.mode).toBe('trans_banjarbakula');
    expect(ride.region_code).toBe('kalsel');
    expect(ride.route_code).toBe('1B');
  });

  it('plans DAMRI Batu Ampar–IKN as fare_estimated', async () => {
    const res = await plan(BATU_AMPAR, IKN, 'damri');
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(43000);
    expect(best.fare_estimated).toBe(true);
    const ride = best.legs.find((leg) => leg.type === 'ride');
    expect(ride.mode).toBe('damri');
    expect(ride.route_code).toBe('DM-IKN');
  });

  it('applies the 90-minute Bacitra integration window in both directions', async () => {
    const { priceRouteLegs } = await import('../src/services/routing/summarize/legFares.js');
    const { rows: rules } = await pool.query(
      "SELECT * FROM fares WHERE region_code='kaltim' AND is_active"
    );
    const ride = (mode, duration) => ({
      type: 'ride',
      mode,
      region_code: 'kaltim',
      route_code: mode === 'bacitra' ? 'K1' : 'K2A',
      distance_km: 5,
      est_wait_minutes: 0,
      est_ride_minutes: duration,
      from_stop: {},
      to_stop: {},
      stops: [],
    });

    const legs = [ride('bacitra', 89), ride('bacitra', 1)];
    const priced = priceRouteLegs(
      legs,
      new Map(),
      rules,
      { date: new Date('2026-12-11T08:00:00+08:00') },
      'kaltim'
    );
    expect(legs[1].est_fare_idr).toBe(0);
    expect(priced.totalFareIdr).toBe(2000);
    expect(priced.fareEstimated).toBe(false);

    const expired = [ride('bacitra', 91), ride('bacitra', 1)];
    const pricedExpired = priceRouteLegs(
      expired,
      new Map(),
      rules,
      { date: new Date('2026-12-11T08:00:00+08:00') },
      'kaltim'
    );
    expect(pricedExpired.totalFareIdr).toBe(4000);
  });

  it('keeps kaltim isolated while kalsel joins the west-central DAMRI group', async () => {
    const { areRegionsConnected } = await import('../src/services/region.service.js');
    expect(areRegionsConnected('kaltim', 'kalsel')).toBe(true);
    expect(areRegionsConnected('kaltim', 'kalbar')).toBe(true);
    expect(areRegionsConnected('kalsel', 'kalbar')).toBe(true);
    expect(areRegionsConnected('kalsel', 'kalteng')).toBe(true);

    const { rows: [kaltimTransferCount] } = await pool.query(`
      SELECT count(*)::int AS n
      FROM transfers t
      JOIN stops a ON a.id = t.from_stop_id
      JOIN stops b ON b.id = t.to_stop_id
      WHERE a.region_code = 'kaltim' OR b.region_code = 'kaltim'
    `);
    expect(kaltimTransferCount.n).toBe(0);

    const cross = await plan(SEMAYANG, 'jabodetabek:krl:MRI', 'bacitra,krl');
    expect(cross.status).toBe(400);
  });

  it('keeps 050 idempotent with fixed counts and no shapes', async () => {
    const snapshot = async (db = pool) =>
      (
        await db.query(`
          SELECT
            (SELECT count(*)::int FROM stops WHERE region_code IN ('kaltim','kalsel')) AS stops,
            (SELECT count(*)::int FROM routes WHERE region_code IN ('kaltim','kalsel')) AS routes,
            (SELECT count(*)::int FROM route_stops s JOIN routes r ON r.id=s.route_id
              WHERE r.region_code IN ('kaltim','kalsel')) AS route_stops,
            (SELECT count(*)::int FROM fares WHERE region_code IN ('kaltim','kalsel') AND is_active) AS fares,
            (SELECT count(*)::int FROM route_shapes s JOIN routes r ON r.id=s.route_id
              WHERE r.region_code IN ('kaltim','kalsel')) AS shapes,
            (SELECT count(*)::int FROM transfers t JOIN stops a ON a.id=t.from_stop_id
              WHERE a.region_code IN ('kaltim','kalsel')) AS transfers,
            (SELECT count(*)::int FROM data_sources WHERE region_code IN ('kaltim','kalsel')) AS sources
        `)
      ).rows[0];
    const before = await snapshot();
    expect(before).toEqual({
      stops: 35,
      routes: 11,
      route_stops: 80,
      fares: 8,
      shapes: 0,
      transfers: 5,
      sources: 6,
    });
    const sql = await readFile(migration, 'utf8');
    const metadataSql = `SELECT external_id, metadata FROM stops
      WHERE external_id IN ('kalsel:bbk:syamsudin-noor', 'kalsel:bbk:simpang-empat', 'kaltim:bacitra:melawai')
      ORDER BY external_id`;
    const originalMetadata = await pool.query(metadataSql);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Keep historical 050 from overwriting later availability metadata (061).
      const body = sql.replace(/^(?:BEGIN|COMMIT);\r?$/gm, '');
      await client.query(body);
      await client.query(body);
      expect(await snapshot(client)).toEqual(before);
    } finally {
      try {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    }
    expect(await snapshot()).toEqual(before);
    expect((await pool.query(metadataSql)).rows).toEqual(originalMetadata.rows);
  });

  it('keeps mode CHECK constraints covering bacitra and trans_banjarbakula', async () => {
    const { rows } = await pool.query(`
      SELECT conname,
             pg_get_constraintdef(oid) LIKE '%bacitra%' AS has_bacitra,
             pg_get_constraintdef(oid) LIKE '%trans_banjarbakula%' AS has_bbk
      FROM pg_constraint
      WHERE conrelid IN ('stops'::regclass,'routes'::regclass,'fares'::regclass)
        AND conname IN ('stops_mode_check','routes_mode_check','fares_mode_check')
      ORDER BY conname
    `);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.has_bacitra).toBe(true);
      expect(row.has_bbk).toBe(true);
    }
  });
});
