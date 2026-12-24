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
const MIGRATION_090 = new URL('../../../db/migrations/090_add_estimated_regional_fares.sql', import.meta.url);
const app = createApp();

describeDb('Phase 16.3B: Estimated regional fares and deferred-route isolation (migration 090)', () => {
  const stopByExt = new Map<string, number>();
  let fares: FareRow[] = [];

  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    invalidateNetworkCache();
    const { rows } = await pool.query<{ id: string; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
      [[
        'babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan',
        'kalbar:damri:ambawang', 'kalbar:damri:singkawang', 'kalbar:damri:sintang',
        'kalteng:damri:wagara', 'kalteng:damri:pangkalan-bun',
        'sulsel:ka:mangilu', 'sulsel:ka:labakkang', 'sulsel:ka:garongkong',
        'cenderawasih:feri:serui', 'cenderawasih:feri:nabire-asdp',
      ]]
    );
    for (const r of rows) stopByExt.set(r.external_id, Number(r.id));
    fares = (await pool.query<FareRow>(`SELECT * FROM fares WHERE is_active = TRUE`)).rows;
  });

  const plan = (fromExt: string, toExt: string, departAt: string) =>
    request(app).get('/api/routes/plan').query({
      from: stopByExt.get(fromExt),
      to: stopByExt.get(toExt),
      depart_at: departAt,
    });

  it('prices all 4 ESTIMATED corridors accurately via /api/routes/plan with fare_estimated=true', async () => {
    const cases: Array<[string, string, string, number]> = [
      ['babel:feri:pangkalbalam', 'babel:feri:tanjung-pandan', '2026-12-23T12:30:00+07:00', 260000],
      ['babel:feri:tanjung-pandan', 'babel:feri:pangkalbalam', '2026-12-27T06:30:00+07:00', 260000],
      ['kalbar:damri:ambawang', 'kalbar:damri:singkawang', '2026-12-24T07:30:00+07:00', 110000],
      ['kalbar:damri:ambawang', 'kalbar:damri:sintang', '2026-12-24T07:30:00+07:00', 160000],
      ['kalbar:damri:sintang', 'kalbar:damri:ambawang', '2026-12-24T07:30:00+07:00', 160000],
      ['kalteng:damri:wagara', 'kalteng:damri:pangkalan-bun', '2026-12-24T07:30:00+07:00', 220000],
      ['kalteng:damri:pangkalan-bun', 'kalteng:damri:wagara', '2026-12-24T18:30:00+07:00', 220000],
    ];
    for (const [fromExt, toExt, departAt, expectedFare] of cases) {
      const res = await plan(fromExt, toExt, departAt).expect(200);
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);
      expect(res.body.routes[0].total_est_fare_idr).toBe(expectedFare);
      expect(res.body.routes[0].fare_estimated).toBe(true);
      expect(res.body.routes[0].fare_unavailable).toBeUndefined();
    }
  });

  it('keeps DEFERRED corridors (ACL Mangilu, SU-DB, ASDP-MASIREI) and unmapped DAMRI routes fare_unavailable', async () => {
    // ACL Mangilu -> Garongkong remains unavailable, while verified shared Labakkang -> Garongkong stays Rp5.000
    const aclMgl = await plan('sulsel:ka:mangilu', 'sulsel:ka:garongkong', '2026-12-24T15:30:00+08:00').expect(200);
    expect(aclMgl.body.routes[0].total_est_fare_idr).toBeNull();
    expect(aclMgl.body.routes[0].fare_unavailable).toBe(true);

    const aclLbk = await plan('sulsel:ka:labakkang', 'sulsel:ka:garongkong', '2026-12-24T15:30:00+08:00').expect(200);
    expect(aclLbk.body.routes[0].total_est_fare_idr).toBe(5000);

    // ASDP Masirei Tuesday WIT remains fare_unavailable
    const masirei = await plan('cenderawasih:feri:serui', 'cenderawasih:feri:nabire-asdp', '2026-12-22T12:30:00+09:00').expect(200);
    expect(masirei.body.routes[0].total_est_fare_idr).toBeNull();
    expect(masirei.body.routes[0].fare_unavailable).toBe(true);

    // SU-DB and unmapped isolated DAMRI (fareCode: null) remain unavailable
    const now = new Date('2026-12-24T02:00:00Z');
    expect(computeFare('ka_lokal', 25, fares, { now, regionCode: 'sumut', routeCode: 'SU-DB', warn: () => {} }).unavailable).toBe(true);
    expect(computeFare('damri', 50, fares, { now, regionCode: 'kalbar', routeCode: 'DM-UNMAPPED', fareCode: null, warn: () => {} }).unavailable).toBe(true);
    expect(computeFare('damri', 50, fares, { now, regionCode: 'kalteng', routeCode: 'DM-UNMAPPED', fareCode: null, warn: () => {} }).unavailable).toBe(true);
  });

  it('keeps migration 090 idempotent across repeated replay', async () => {
    const sql = await readFile(MIGRATION_090, 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    const { rows } = await pool.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM fares WHERE code IN ('BABEL-EXPRESS-BAHARI-EXEC','KALBAR-DAMRI-SINGKAWANG','KALBAR-DAMRI-SINTANG','KALTENG-DAMRI-PKB')`
    );
    expect(rows[0].cnt).toBe(4);
  });
});
