import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { isWitRegion, regionTimeZone } from '../src/services/region.service.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('malutCantika.db.test.ts');
const MIGRATION_081 = new URL('../../../db/migrations/081_add_malut_cantika_service.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('North Maluku (malut, WIT) — KM Express Cantika 08 (migration 081)', () => {
  let app: DbRouteTestHarness['app'];
  let idByExt: DbRouteTestHarness['idByExt'];
  let plan: DbRouteTestHarness['plan'];

  beforeAll(async () => {
    ({ app, idByExt, plan } = await createDbRouteTestHarness(dbUrl));
  });

  afterAll(async () => {
    await pool.end();
  });

  it('activates malut as an independent WIT (Asia/Jayapura) region with partial_network coverage', async () => {
    expect(isWitRegion('malut')).toBe(true);
    expect(regionTimeZone('malut')).toBe('Asia/Jayapura');

    const res = await request(app).get('/api/regions').expect(200);
    const malut = res.body.regions.find((r: { code: string }) => r.code === 'malut');
    expect(malut).toBeTruthy();
    expect(malut.timezone).toBe('Asia/Jayapura');
    expect(malut.coverage).toMatchObject({
      classification: 'partial_network',
      served_active_routes: 2,
      served_stops: 3,
    });

    // Cross-region isolation vs Jabodetabek -> HTTP 400
    const cross = await plan('malut:feri:ahmad-yani', 'krl:B09', '2026-12-21T06:30:00+09:00');
    expect(cross.status).toBe(400);
  });

  it('plans Mon–Thu outbound 06:59/07:00 WIT and blocks 07:01 WIT & Fri–Sun', async () => {
    // Mon 2026-12-21 06:59 WIT -> boards 07:00, arrives 07:30 WIT, Rp65.000 estimated, 23.12 km
    const mon = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-21T06:59:00+09:00').expect(200);
    expect(mon.body.depart_zone_label).toBe('WIT');
    expect(mon.body.depart_at).toBe('2026-12-21T06:59:00+09:00');
    expect(mon.body.routes).toHaveLength(1);
    const route = mon.body.routes[0];
    expect(route).toMatchObject({
      total_est_fare_idr: 65000,
      fare_estimated: true,
      est_arrival_local: '07:30',
      est_arrival_at: '2026-12-21T07:30:00+09:00',
      arrival_zone_label: 'WIT',
      transfer_count: 0,
    });
    expect(route.legs[0]).toMatchObject({
      route_code: 'EC08-TTE-SOF',
      mode: 'kapal_feri',
      est_wait_minutes: 1,
      est_ride_minutes: 30,
      distance_km: 23.12,
    });
    expect(route.warnings.join(' ')).toContain('Februari 2026');
    expect(route.warnings.join(' ')).toContain('estimasi garis lurus');

    // Exact 07:00 WIT boarding
    const exact = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-21T07:00:00+09:00').expect(200);
    expect(exact.body.routes).toHaveLength(1);
    expect(exact.body.routes[0].legs[0].est_wait_minutes).toBe(0);
    expect(exact.body.routes[0].est_arrival_at).toBe('2026-12-21T07:30:00+09:00');

    // Missed 07:01 WIT on Mon -> next service Tue 07:00 WIT
    const missedMon = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-21T07:01:00+09:00').expect(200);
    expect(missedMon.body.routes).toEqual([]);
    expect(missedMon.body.next_service_at).toBe('07:00');
    expect(missedMon.body.service_notice).toContain('2026-12-22');
    expect(missedMon.body.service_notice).toContain('WIT');

    // Thu 2026-12-24 07:01 WIT missed -> skips Fri/Sat/Sun to Mon 2026-12-28 07:00 WIT
    const missedThu = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-24T07:01:00+09:00').expect(200);
    expect(missedThu.body.routes).toEqual([]);
    expect(missedThu.body.next_service_at).toBe('07:00');
    expect(missedThu.body.service_notice).toContain('2026-12-28');

    // Fri 2026-12-25, Sat 2026-12-26, Sun 2026-12-27 excluded (Jailolo days)
    for (const date of ['2026-12-25', '2026-12-26', '2026-12-27']) {
      const offDay = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', `${date}T06:30:00+09:00`).expect(200);
      expect(offDay.body.routes).toEqual([]);
      expect(offDay.body.next_service_at).toBe('07:00');
      expect(offDay.body.service_notice).toContain('2026-12-28');
    }
  });

  it('plans Mon–Thu reverse Guraping -> Ahmad Yani 16:30–17:00 WIT and blocks 16:31 WIT', async () => {
    const rev = await plan('malut:feri:guraping', 'malut:feri:ahmad-yani', '2026-12-21T16:15:00+09:00').expect(200);
    expect(rev.body.depart_zone_label).toBe('WIT');
    expect(rev.body.routes).toHaveLength(1);
    expect(rev.body.routes[0]).toMatchObject({
      total_est_fare_idr: 65000,
      fare_estimated: true,
      est_arrival_local: '17:00',
      est_arrival_at: '2026-12-21T17:00:00+09:00',
      arrival_zone_label: 'WIT',
    });
    expect(rev.body.routes[0].legs[0]).toMatchObject({
      route_code: 'EC08-TTE-SOF',
      est_wait_minutes: 15,
      est_ride_minutes: 30,
      distance_km: 23.12,
    });

    const missedRev = await plan('malut:feri:guraping', 'malut:feri:ahmad-yani', '2026-12-21T16:31:00+09:00').expect(200);
    expect(missedRev.body.routes).toEqual([]);
    expect(missedRev.body.next_service_at).toBe('16:30');
    expect(missedRev.body.service_notice).toContain('2026-12-22');
  });

  it('propagates fare_estimated=true for explicit kapal_feri fare_code without leaking to non-ferry modes', async () => {
    const { rows: malutFares } = await pool.query("SELECT * FROM fares WHERE region_code = 'malut' AND is_active = TRUE");
    const res = computeFare('kapal_feri', 23.12, malutFares, {
      regionCode: 'malut',
      routeCode: 'EC08-TTE-SOF',
      fareCode: 'MALUT-CANTIKA-08-EXEC',
      now: new Date('2026-12-21T07:00:00+09:00'),
    });
    expect(res).toMatchObject({
      fareIdr: 65000,
      estimated: true,
      unavailable: false,
      ruleCode: 'MALUT-CANTIKA-08-EXEC',
    });
  });

  it('handles synthetic overnight WIT scheduled trips across midnight without host TZ drift', async () => {
    const client = await pool.connect();
    let restore: (() => void) | undefined;
    try {
      await client.query('BEGIN');
      let chain: Promise<unknown> = Promise.resolve();
      const rawQuery = client.query.bind(client);
      const spy = vi.spyOn(pool, 'query').mockImplementation((...args: unknown[]) => {
        const next = chain.then(() => Reflect.apply(rawQuery, client, args));
        chain = next.catch(() => {});
        return next;
      });
      restore = () => spy.mockRestore();

      const { rows: [r] } = await client.query<{ id: string }>(
        `INSERT INTO routes(external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code)
         VALUES('malut:feri:synth-overnight', 'SYN-WIT', 'Synthetic Overnight WIT', 'kapal_feri', 'malut', '#0284C7', 60, 90, 'MALUT-CANTIKA-08-EXEC')
         RETURNING id`
      );
      const ayId = Number(idByExt.get('malut:feri:ahmad-yani'));
      const grId = Number(idByExt.get('malut:feri:guraping'));
      await client.query(
        `INSERT INTO route_stops(route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
         VALUES($1, 0, $2, 1, 0, 0, 0), ($1, 0, $3, 2, 23.12, 23.12, 90)`,
        [r.id, ayId, grId]
      );
      // 23:30 WIT (1410) -> 01:00+1 WIT (1500) on Mondays (bit 1 -> mask 2)
      await client.query(
        `INSERT INTO route_trip_stops(route_id, direction_id, trip_code, stop_id, valid_from, arrival_minute, departure_minute, time_estimated, service_days)
         VALUES($1, 0, 'SYN-WIT-2330', $2, DATE '2026-01-01', 1410, 1410, TRUE, 2),
               ($1, 0, 'SYN-WIT-2330', $3, DATE '2026-01-01', 1500, 1500, TRUE, 2)`,
        [r.id, ayId, grId]
      );
      invalidateNetworkCache();

      const res = await request(app)
        .get('/api/routes/plan')
        .query({ from: ayId, to: grId, depart_at: '2026-12-21T23:15:00+09:00' })
        .expect(200);
      expect(res.body.routes).toHaveLength(1);
      expect(res.body.routes[0]).toMatchObject({
        est_arrival_local: '01:00',
        est_arrival_at: '2026-12-22T01:00:00+09:00',
        arrival_zone_label: 'WIT',
      });
    } finally {
      try {
        await client.query('ROLLBACK');
      } finally {
        restore?.();
        client.release();
        invalidateNetworkCache();
      }
    }
  });

  it('keeps migration 081 idempotent (2-pass) with stable counts', async () => {
    const sql = await readFile(MIGRATION_081, 'utf8');
    const snapshot = async () =>
      (
        await pool.query(`
          SELECT
            (SELECT count(*)::int FROM regions WHERE status = 'active') AS regions,
            (SELECT count(*)::int FROM routes WHERE is_active) AS routes,
            (SELECT count(*)::int FROM stops WHERE is_active) AS stops,
            (SELECT count(*)::int FROM route_trip_stops) AS rts,
            (SELECT count(*)::int FROM fares WHERE is_active) AS fares,
            (SELECT count(*)::int FROM data_sources) AS ds
        `)
      ).rows[0];
    const before = await snapshot();
    await pool.query(sql);
    await pool.query(sql);
    expect(await snapshot()).toEqual(before);
  });
});
