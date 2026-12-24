import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { computeFare } from '../src/services/fare.service.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import type { FareRow } from '../src/types/db.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const MIGRATION_089 = new URL('../../../db/migrations/089_update_depok_fare_validity.sql', import.meta.url);
const app = createApp();

describeDb('Phase 16.3A.1: BisKita Trans Depok (TD-K1) 2027 tariff transition (migration 089)', () => {
  let fromId: number;
  let toId: number;
  let allFares: FareRow[] = [];

  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    invalidateNetworkCache();
    const { rows: stops } = await pool.query<{ id: string }>(
      `SELECT s.id
       FROM route_stops rs
       JOIN routes r ON r.id = rs.route_id
       JOIN stops s ON s.id = rs.stop_id
       WHERE r.external_id = 'bodetabek:td:k1' AND rs.direction_id = 0
       ORDER BY rs.stop_sequence`
    );
    expect(stops.length).toBeGreaterThanOrEqual(2);
    fromId = Number(stops[0].id);
    toId = Number(stops[stops.length - 1].id);
    allFares = (await pool.query<FareRow>(`SELECT * FROM fares WHERE is_active = TRUE`)).rows;
  });

  it('persists non-overlapping BODETABEK-DEPOK (..2026-12-31) and BODETABEK-DEPOK-2027 (2027-01-01..) with canonical provenance', async () => {
    const { rows } = await pool.query<{
      code: string; base_fare_idr: number; valid_from: string; valid_to: string | null; is_active: boolean;
    }>(
      `SELECT code, base_fare_idr, valid_from::text, valid_to::text, is_active
       FROM fares
       WHERE code IN ('BODETABEK-DEPOK', 'BODETABEK-DEPOK-2027')
       ORDER BY code`
    );
    expect(rows).toEqual([
      { code: 'BODETABEK-DEPOK', base_fare_idr: 0, valid_from: '2024-07-14', valid_to: '2026-12-31', is_active: true },
      { code: 'BODETABEK-DEPOK-2027', base_fare_idr: 6000, valid_from: '2027-01-01', valid_to: null, is_active: true },
    ]);

    const { rows: src } = await pool.query<{ source_url: string; verified_at: string }>(
      `SELECT source_url, verified_at::text FROM data_sources WHERE code = 'bodetabek-trans-depok'`
    );
    expect(src[0]?.source_url).toBe('https://berita.depok.go.id/mulai-1-januari-2027-biskita-trans-depok-koridor-1-berlaku-tarif-rp6000');
    expect(src[0]?.verified_at).toBe('2026-12-24');
  });

  it('prices TD-K1 API itineraries at Rp0 on 2026-12-24 & 2026-12-31, Rp6.000 on 2027-01-01 & 2027-01-02, and unavailable before 2024-07-14', async () => {
    const planAt = async (departAt: string, sort = 'fastest') => {
      const res = await request(app)
        .get('/api/routes/plan')
        .query({ from: fromId, to: toId, modes: 'bus_bodetabek', depart_at: departAt, sort })
        .expect(200);
      return res.body.routes[0];
    };

    const dec24 = await planAt('2026-12-24T09:00:00+07:00');
    expect(dec24.total_est_fare_idr).toBe(0);
    expect(dec24.fare_unavailable).toBeUndefined();

    const dec31 = await planAt('2026-12-31T18:00:00+07:00', 'cheapest');
    expect(dec31.total_est_fare_idr).toBe(0);
    expect(dec31.fare_unavailable).toBeUndefined();

    const jan1 = await planAt('2027-01-01T09:00:00+07:00', 'cheapest');
    expect(jan1.total_est_fare_idr).toBe(6000);
    expect(jan1.fare_unavailable).toBeUndefined();

    const jan2 = await planAt('2027-01-02T09:00:00+07:00');
    expect(jan2.total_est_fare_idr).toBe(6000);

    const prePromo = await planAt('2024-07-13T09:00:00+07:00');
    expect(prePromo.total_est_fare_idr).toBeNull();
    expect(prePromo.fare_unavailable).toBe(true);
  });

  it('enforces exact WIB midnight UTC boundary (16:59Z vs 17:00Z) and keeps other Bodetabek corridors isolated', () => {
    // 2026-12-31T16:59:00Z = 2026-12-31 23:59 WIB -> Rp0
    const beforeMidnight = computeFare('bus_bodetabek', 5, allFares, {
      now: new Date('2026-12-31T16:59:00Z'), routeCode: 'TD-K1', warn: () => {},
    });
    expect(beforeMidnight).toEqual({ fareIdr: 0, estimated: false, unavailable: false, ruleCode: 'BODETABEK-DEPOK' });

    // 2026-12-31T17:00:00Z = 2027-01-01 00:00 WIB -> Rp6.000
    const atMidnight = computeFare('bus_bodetabek', 5, allFares, {
      now: new Date('2026-12-31T17:00:00Z'), routeCode: 'TD-K1', warn: () => {},
    });
    expect(atMidnight).toEqual({ fareIdr: 6000, estimated: false, unavailable: false, ruleCode: 'BODETABEK-DEPOK-2027' });

    // Other Bodetabek corridors unchanged on 2027-01-01
    const jan1 = new Date('2027-01-01T02:00:00Z');
    expect(computeFare('bus_bodetabek', 5, allFares, { now: jan1, routeCode: 'BK-K1', warn: () => {} }).fareIdr).toBe(6000);
    expect(computeFare('bus_bodetabek', 5, allFares, { now: jan1, routeCode: 'TB-K1', warn: () => {} }).fareIdr).toBe(4500);
    expect(computeFare('bus_bodetabek', 5, allFares, { now: jan1, routeCode: 'WB-K1', warn: () => {} }).fareIdr).toBe(4300);
    expect(computeFare('bus_bodetabek', 5, allFares, { now: jan1, routeCode: 'TY-K1', warn: () => {} }).fareIdr).toBe(2000);
    expect(computeFare('bus_bodetabek', 5, allFares, { now: jan1, routeCode: 'TP-K1', warn: () => {} }).fareIdr).toBe(4000);
  });

  it('keeps migration 089 idempotent across repeated replay', async () => {
    const sql = await readFile(MIGRATION_089, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    const { rows } = await pool.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM fares WHERE code IN ('BODETABEK-DEPOK', 'BODETABEK-DEPOK-2027')`
    );
    expect(rows[0].cnt).toBe(2);
  });
});
