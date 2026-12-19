import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import type { RouteSummary } from '../src/services/routing/types.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const app = createApp();
const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeDb = dbUrl ? describe : describe.skip;
const MIGRATION_060 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/060_remediate_jabodetabek_transfers.sql'
);

interface StopRow {
  id: string;
  external_id: string;
}

const stopsByExt = new Map<string, number>();

describeDb('Phase 15.4B — Jabodetabek Transfer Remediation', () => {
  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    assertTestDatabaseUrl(pool.options.connectionString);
    expect(pool.options.connectionString === dbUrl, 'API pool must use DATABASE_URL_TEST').toBe(true);
    const { rows } = await pool.query<StopRow>(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
      [[
        'krl:B26',
        'tj:B08181P',
        'mrt:M12',
        'lrt:JB01',
        'lrt:LJ11',
        'lrt:LJ01',
        'lrt:LJ06',
        'lrt:LJ07',
        'lrt:LJ08',
        'krl:B09',
        'bodetabek:td:node:11684382598',
        'tj:B00226P',
      ]]
    );
    for (const row of rows) {
      stopsByExt.set(row.external_id, Number(row.id));
    }
  });

  it('removes unsupported Bogor-Botani (1,918m) and Harjamukti-Buperta (354m) walking transfers', async () => {
    const { rows } = await pool.query(
      `SELECT t.id FROM transfers t
       JOIN stops sf ON sf.id = t.from_stop_id
       JOIN stops st ON st.id = t.to_stop_id
       WHERE (sf.external_id = 'krl:B26' AND st.external_id = 'tj:B08181P')
          OR (sf.external_id = 'tj:B08181P' AND st.external_id = 'krl:B26')
          OR (sf.external_id = 'bodetabek:td:node:11684382598' AND st.external_id = 'tj:B00226P')
          OR (sf.external_id = 'tj:B00226P' AND st.external_id = 'bodetabek:td:node:11684382598')`
    );
    expect(rows).toHaveLength(0);

    const pairs = [
      ['krl:B26', 'tj:B08181P'],
      ['bodetabek:td:node:11684382598', 'tj:B00226P'],
    ];
    const removedEdges = new Set(pairs.flatMap(([a, b]) => [
      `${stopsByExt.get(a)}:${stopsByExt.get(b)}`,
      `${stopsByExt.get(b)}:${stopsByExt.get(a)}`,
    ]));
    for (const [a, b] of pairs.flatMap(([a, b]) => [[a, b], [b, a]])) {
      const res = await request(app)
        .get('/api/routes/plan')
        .query({
          from: stopsByExt.get(a),
          to: stopsByExt.get(b),
          region: 'jabodetabek',
          depart_at: '2026-12-16T09:00:00+07:00',
        })
        .expect(200);

      for (const route of res.body.routes) {
        for (const leg of route.legs) {
          if (leg.type === 'transfer') {
            // Consecutive walking edges can be merged into one API leg.
            for (let i = 1; i < leg.stops.length; i += 1) {
              expect(removedEdges.has(`${leg.stops[i - 1].id}:${leg.stops[i].id}`)).toBe(false);
            }
          }
        }
      }
      if (a === 'krl:B26' || b === 'krl:B26') {
        expect(res.body.routes.some((route: RouteSummary) => route.legs.some(
          (leg) => leg.type === 'ride' && leg.route_code === 'TP-K2'
        ))).toBe(true);
      }
    }
  });

  it('preserves the specific JPM Dukuh Atas pedestrian exception in both directions', async () => {
    const pairs: Array<[string, string, number]> = [
      ['mrt:M12', 'lrt:JB01', 533],
      ['lrt:JB01', 'mrt:M12', 533],
    ];

    for (const [fromExt, toExt, expectedDist] of pairs) {
      const res = await request(app)
        .get('/api/routes/plan')
        .query({
          from: stopsByExt.get(fromExt),
          to: stopsByExt.get(toExt),
          region: 'jabodetabek',
          depart_at: '2026-12-16T09:00:00+07:00',
        })
        .expect(200);

      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);
      const hasTransfer = res.body.routes.some((r: RouteSummary) =>
        r.legs.some((l) => l.type === 'transfer' && l.walk_distance_m === expectedDist
          && Number(l.from_stop.id) === stopsByExt.get(fromExt)
          && Number(l.to_stop.id) === stopsByExt.get(toExt)
          && l.est_minutes === 7)
      );
      expect(hasTransfer).toBe(true);
    }
  });

  it('defers Phase 1B boarding and every affected transfer while preserving Phase 1A', async () => {
    const deferred = ['lrt:LJ07', 'lrt:LJ08', 'lrt:LJ11'];
    const ids = deferred.map((ext) => stopsByExt.get(ext));
    expect((await pool.query(
      'SELECT id FROM transfers WHERE from_stop_id = ANY($1::bigint[]) OR to_stop_id = ANY($1::bigint[])', [ids]
    )).rows).toHaveLength(0);
    expect((await pool.query(
      'SELECT id FROM route_stops WHERE stop_id = ANY($1::bigint[])', [ids]
    )).rows).toHaveLength(0);

    for (const ext of deferred) {
      const search = await request(app).get('/api/stops').query({ region: 'jabodetabek', q: ext === 'lrt:LJ11' ? 'Manggarai' : ext === 'lrt:LJ07' ? 'Rawamangun' : 'Pramuka' }).expect(200);
      expect(search.body.stops.some((stop: { id: number | string }) => Number(stop.id) === stopsByExt.get(ext))).toBe(true);
      for (const [from, to] of [[stopsByExt.get(ext), stopsByExt.get('krl:B09')], [stopsByExt.get('krl:B09'), stopsByExt.get(ext)]]) {
        const res = await request(app).get('/api/routes/plan').query({ from, to, region: 'jabodetabek', depart_at: '2026-12-16T09:00:00+07:00' }).expect(200);
        expect(res.body.routes).toEqual([]);
        expect(res.body.service_notice).toContain('belum terverifikasi');
        expect(res.body.next_service_at).toBeNull();
      }
    }
    for (const [from, to] of [['lrt:LJ01', 'lrt:LJ06'], ['lrt:LJ06', 'lrt:LJ01']]) {
      const res = await request(app).get('/api/routes/plan').query({ from: stopsByExt.get(from), to: stopsByExt.get(to), modes: 'lrt', depart_at: '2026-12-16T09:00:00+07:00' }).expect(200);
      expect(res.body.routes[0].legs).toHaveLength(1);
      expect(res.body.routes[0].legs[0].route_code).toBe('LJ');
      expect(res.body.routes[0].legs[0].stops).toHaveLength(6);
      expect(res.body.routes[0].total_est_fare_idr).toBe(5000);
    }
  });

  it('enforces zero undocumented transfer distance violations across DB and keeps migration 060 idempotent', async () => {
    const sql = await readFile(MIGRATION_060, 'utf8');
    const stateSql = `SELECT
      (SELECT md5(jsonb_agg(to_jsonb(rs) ORDER BY id)::text) FROM route_stops rs) AS sequences,
      (SELECT md5(jsonb_agg(to_jsonb(sh) ORDER BY route_id, direction_id)::text) FROM route_shapes sh) AS shapes`;
    const originalState = await pool.query(stateSql);
    const before = await pool.query('SELECT COUNT(*)::int AS cnt FROM transfers');
    await pool.query(sql);
    const after = await pool.query('SELECT COUNT(*)::int AS cnt FROM transfers');
    expect(after.rows[0].cnt).toBe(before.rows[0].cnt);
    await pool.query(sql);
    expect((await pool.query('SELECT COUNT(*)::int AS cnt FROM transfers')).rows).toEqual(after.rows);
    expect(after.rows[0].cnt).toBe(1786);
    expect((await pool.query(stateSql)).rows).toEqual(originalState.rows);

    const violations = await pool.query(
      `SELECT sf.external_id AS from_ext, st.external_id AS to_ext, ROUND(ST_Distance(sf.geom, st.geom))::int AS actual_m
       FROM transfers t
       JOIN stops sf ON sf.id = t.from_stop_id
       JOIN stops st ON st.id = t.to_stop_id
       WHERE (
         ROUND(ST_Distance(sf.geom, st.geom)) > 450
         OR (
           sf.mode NOT IN ('krl','mrt','lrt','ka_lokal','ka_bandara','whoosh','krl_diy','ka_yia','kapal_feri')
           AND st.mode NOT IN ('krl','mrt','lrt','ka_lokal','ka_bandara','whoosh','krl_diy','ka_yia','kapal_feri')
           AND ROUND(ST_Distance(sf.geom, st.geom)) > 300
         )
       )
       AND NOT (
         (sf.external_id = 'mrt:M12' AND st.external_id = 'lrt:JB01')
       )`
    );
    expect(violations.rows).toHaveLength(0);
  });
});
