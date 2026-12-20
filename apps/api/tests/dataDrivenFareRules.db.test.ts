import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { PoolClient } from 'pg';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const MIGRATION_079 = new URL('../../../db/migrations/079_add_route_fare_code.sql', import.meta.url);
const app = createApp();
const REGION = 'i3_fixture';

let client: PoolClient;
let restoreQuery: (() => void) | undefined;

describeDb('Data-driven routes.fare_code (Phase 15.7I.3, migration 079)', () => {
  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    assertTestDatabaseUrl(pool.options.connectionString);
    expect(pool.options.connectionString).toBe(process.env.DATABASE_URL_TEST);
    client = await pool.connect();
  });

  beforeEach(async () => {
    await client.query('BEGIN');
    let queryChain: Promise<unknown> = Promise.resolve();
    const rawQuery = client.query.bind(client);
    const spy = vi.spyOn(pool, 'query').mockImplementation((...args: unknown[]) => {
      const next = queryChain.then(() => Reflect.apply(rawQuery, client, args));
      queryChain = next.catch(() => {});
      return next;
    });
    restoreQuery = () => spy.mockRestore();
    invalidateNetworkCache();
  });

  afterEach(async () => {
    try {
      await client.query('ROLLBACK');
    } finally {
      restoreQuery?.();
      invalidateNetworkCache();
    }
  });

  afterAll(async () => {
    client?.release();
    await pool.end();
  });

  async function seedSyntheticDamriRegion(): Promise<{
    stopA: number;
    stopB: number;
    stopC: number;
    stopD: number;
  }> {
    await client.query(
      `INSERT INTO regions(code, name, island, timezone, center_lat, center_lng, default_zoom, status)
       SELECT $1, 'Synthetic I3 Fare Fixture', island, 'Asia/Jakarta', center_lat, center_lng, default_zoom, 'active'
       FROM regions WHERE code = 'jambi'`,
      [REGION]
    );

    const stopIds: number[] = [];
    for (const [slug, code, name] of [
      ['a', 'I3-A', 'Synthetic Hub A'],
      ['b', 'I3-B', 'Synthetic Hub B'],
      ['c', 'I3-C', 'Synthetic Hub C'],
      ['d', 'I3-D', 'Synthetic Hub D'],
    ] as const) {
      const { rows: [row] } = await client.query<{ id: string }>(
        `INSERT INTO stops(external_id, code, name, mode, region_code, latitude, longitude)
         SELECT $1, $2, $3, 'damri', $4, latitude, longitude
         FROM stops WHERE external_id = 'krl:B26'
         RETURNING id`,
        [`i3:${slug}`, code, name, REGION]
      );
      stopIds.push(Number(row.id));
    }

    await client.query(
      `INSERT INTO fares(code, mode, region_code, service_name, scheme, base_fare_idr, valid_from, is_active, notes)
       VALUES('I3-DAMRI-SHARED', 'damri', $1, 'Synthetic I3 DAMRI', 'flat', 55000, DATE '2026-01-01', TRUE, 'Synthetic I3 shared DAMRI fare')`,
      [REGION]
    );

    const addRoute = async (
      extId: string,
      code: string,
      name: string,
      fareCode: string | null,
      fromId: number,
      toId: number
    ) => {
      const { rows: [route] } = await client.query<{ id: string }>(
        `INSERT INTO routes(external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code)
         VALUES($1, $2, $3, 'damri', $4, '#1D4ED8', 60, 45, $5)
         RETURNING id`,
        [extId, code, name, REGION, fareCode]
      );
      const routeId = Number(route.id);
      await client.query(
        `INSERT INTO route_stops(route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
         VALUES($1, 0, $2, 1, 0, 0, 0), ($1, 0, $3, 2, 25, 25, 45)`,
        [routeId, fromId, toId]
      );
      await client.query(
        `INSERT INTO route_trip_stops(route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute)
         VALUES($1, 0, $2, $3, '2026-01-01', 480, 480), ($1, 0, $2, $4, '2026-01-01', 525, 525)`,
        [routeId, `${code}-01`, fromId, toId]
      );
    };

    const [stopA, stopB, stopC, stopD] = stopIds;
    await addRoute('i3:damri:a', 'DM-I3-A', 'Synthetic DAMRI A', 'I3-DAMRI-SHARED', stopA, stopB);
    await addRoute('i3:damri:b', 'DM-I3-B', 'Synthetic DAMRI B (shared fare)', 'I3-DAMRI-SHARED', stopB, stopC);
    await addRoute('i3:damri:u', 'DM-I3-UNMAPPED', 'Synthetic DAMRI Unmapped', null, stopC, stopD);
    invalidateNetworkCache();
    return { stopA, stopB, stopC, stopD };
  }

  it('keeps migration 079 idempotent (2-pass) with zero orphan fare_code references', async () => {
    const sql = await readFile(MIGRATION_079, 'utf8');
    const snapshot = async () =>
      (
        await client.query(`
          SELECT
            (SELECT count(*)::int FROM routes WHERE fare_code IS NOT NULL) AS mapped_routes,
            (SELECT count(*)::int FROM routes WHERE mode = 'damri' AND fare_code IS NOT NULL) AS mapped_damri,
            (SELECT count(*)::int FROM routes r LEFT JOIN fares f ON f.code = r.fare_code
              WHERE r.fare_code IS NOT NULL AND f.code IS NULL) AS orphan_refs
        `)
      ).rows[0];

    const before = await snapshot();
    expect(before).toEqual({ mapped_routes: 21, mapped_damri: 21, orphan_refs: 0 });

    await client.query(sql);
    await client.query(sql);
    expect(await snapshot()).toEqual(before);

    const { rows: unmapped } = await client.query<{ code: string }>(
      `SELECT code FROM routes WHERE mode = 'damri' AND is_active = TRUE AND fare_code IS NULL ORDER BY code`
    );
    expect(unmapped.map((row) => row.code)).toEqual(['DM-PNK-SKW', 'DM-PNK-STG', 'DM-PR-PKB']);
  });

  it('resolves new synthetic DAMRI routes and shared fare_code purely from DB metadata with zero TS edits', async () => {
    const { stopA, stopB, stopC } = await seedSyntheticDamriRegion();

    const resA = await request(app)
      .get('/api/routes/plan')
      .query({ from: stopA, to: stopB, depart_at: '2026-12-19T07:30:00+07:00' })
      .expect(200);
    expect(resA.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(resA.body.routes[0]).toMatchObject({
      total_est_fare_idr: 55000,
      fare_estimated: true,
    });
    expect(resA.body.routes[0].fare_unavailable).toBeFalsy();

    const resB = await request(app)
      .get('/api/routes/plan')
      .query({ from: stopB, to: stopC, depart_at: '2026-12-19T07:30:00+07:00' })
      .expect(200);
    expect(resB.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(resB.body.routes[0]).toMatchObject({
      total_est_fare_idr: 55000,
      fare_estimated: true,
    });
    expect(resB.body.routes[0].fare_unavailable).toBeFalsy();
  });

  it('returns fare_unavailable (never Rp0) for unmapped DAMRI routes with fare_code = NULL', async () => {
    const { stopC, stopD } = await seedSyntheticDamriRegion();

    const res = await request(app)
      .get('/api/routes/plan')
      .query({ from: stopC, to: stopD, depart_at: '2026-12-19T07:30:00+07:00' })
      .expect(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(res.body.routes[0]).toMatchObject({
      total_est_fare_idr: null,
      fare_estimated: true,
      fare_unavailable: true,
    });
  });

  it('rejects invalid routes.fare_code via PostgreSQL foreign key constraint', async () => {
    await seedSyntheticDamriRegion();
    await expect(
      client.query(
        `UPDATE routes SET fare_code = 'NO-SUCH-FARE-I3' WHERE external_id = 'i3:damri:a'`
      )
    ).rejects.toMatchObject({ code: '23503' });
  });
});
