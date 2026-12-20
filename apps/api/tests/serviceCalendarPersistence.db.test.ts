import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { PoolClient } from 'pg';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { getNetwork, getCombinedNetwork, invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { findNextServiceInfo } from '../src/services/routing/serviceInfo.js';
import { parseDepartAt } from '../src/utils/wibTime.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const app = createApp();
type TripTable = 'route_trip_stops' | 'route_trip_calls';
const region = 'calendar_fixture';
let client: PoolClient;
let restoreQuery: (() => void) | undefined;

// All fixtures are synthetic test records; coordinates are copied from existing inventory.
// The real loader and HTTP planner share one connection, then every test rolls back.
describeDb('persisted calendars through the production loader and HTTP planner', () => {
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
    try { await client.query('ROLLBACK'); }
    finally { restoreQuery?.(); invalidateNetworkCache(); }
  });
  afterAll(async () => { client?.release(); await pool.end(); });

  async function fixture(table: TripTable, {
    mask, until = null, from = '2026-01-01', zone = 'Asia/Makassar',
    mode = 'damri', minutes = [540, 600, 660],
  }: { mask?: number; until?: string | null; from?: string; zone?: string; mode?: string; minutes?: number[] } = {}) {
    await client.query(`INSERT INTO regions(code,name,island,timezone,center_lat,center_lng,default_zoom,status)
      SELECT $1,'Synthetic calendar fixture',island,$2,center_lat,center_lng,default_zoom,'active'
      FROM regions WHERE code='sulteng'`, [region, zone]);
    const ids: number[] = [];
    for (const seq of [1, 2, 3]) {
      const result = await client.query<{ id: string }>(`INSERT INTO stops(external_id,code,name,mode,region_code,latitude,longitude)
        SELECT $1,$2,$2,$3,$4,latitude,longitude FROM stops WHERE external_id='krl:B26' RETURNING id`,
      [`calendar:${seq}`, `CAL-${seq}`, mode, region]);
      ids.push(Number(result.rows[0].id));
    }
    const { rows: [route] } = await client.query<{ id: string }>(`INSERT INTO routes(external_id,code,name,mode,region_code,color_hex,avg_headway_minutes,avg_stop_minutes)
      VALUES('calendar:route','CAL','Synthetic scheduled fixture',$1,$2,'#123456',60,60) RETURNING id`, [mode, region]);
    for (const direction of [0, 1]) {
      const stops = direction === 0 ? ids : [...ids].reverse();
      for (const [i, stop] of stops.entries()) {
        await client.query(`INSERT INTO route_stops(route_id,direction_id,stop_id,stop_sequence,distance_from_prev_km,cumulative_distance_km,est_minutes_from_prev)
          VALUES($1,$2,$3,$4,$5,$6,$7)`, [route.id, direction, stop, i + 1, i ? 1 : 0, i, i ? 60 : 0]);
        const time = minutes[i] + direction * 30;
        const calendarColumns = mask === undefined ? '' : ',service_days';
        const calendarValue = mask === undefined ? '' : ',$9';
        const values = [route.id, direction, 'CAL-TRIP', stop, from, time, time, until];
        if (mask !== undefined) values.push(mask);
        const callColumns = table === 'route_trip_calls' ? ',call_sequence,cumulative_km,fare_km' : '';
        const callValues = table === 'route_trip_calls' ? `,${i + 1},${i},${i}` : '';
        await client.query(`INSERT INTO ${table}(route_id,direction_id,trip_code,stop_id,valid_from,arrival_minute,departure_minute,valid_until${calendarColumns}${callColumns})
          VALUES($1,$2,$3,$4,$5,$6,$7,$8${calendarValue}${callValues})`, values);
      }
    }
    invalidateNetworkCache();
    return { ids, routeId: Number(route.id) };
  }

  async function plan(ids: number[], date: string, reverse = false, offset = '+08:00') {
    return request(app).get('/api/routes/plan').query({
      from: ids[reverse ? 2 : 0], to: ids[reverse ? 0 : 2], depart_at: `${date}${offset}`,
    }).expect(200);
  }

  for (const table of ['route_trip_stops', 'route_trip_calls'] as const) {
    describe(table, () => {
      it('keeps omitted calendars daily and preserves direction-specific train times', async () => {
        const { ids } = await fixture(table, { mode: 'ka_lokal' });
        const forward = await plan(ids, '2026-12-19T08:55:00');
        expect(forward.body.routes[0]).toMatchObject({ total_est_minutes: 125, est_arrival_at: '2026-12-19T11:00:00+08:00' });
        expect(forward.body.routes[0].legs[0]).toMatchObject({ trip_code: 'CAL-TRIP', est_wait_minutes: 5, est_ride_minutes: 120 });
        const reverse = await plan(ids, '2026-12-19T09:25:00', true);
        expect(reverse.body.routes[0].est_arrival_at).toBe('2026-12-19T11:30:00+08:00');
        const network = await getNetwork(region);
        expect(network.adj.get(ids[0])?.[0]).toMatchObject({ serviceDays: 127, validUntil: null });
        const next = await plan(ids, '2026-12-19T12:00:00');
        expect(next.body.service_notice).toContain('Perjalanan kereta berikutnya tersedia 2026-12-20 pukul 09:00 WITA');
      });

      it('honors weekdays, weekends and explicitly inactive calendars', async () => {
        const { ids } = await fixture(table, { mask: 62 });
        expect((await plan(ids, '2026-12-18T08:55:00')).body.routes[0].legs[0].est_wait_minutes).toBe(5);
        const saturday = await plan(ids, '2026-12-19T08:55:00');
        expect(saturday.body.routes).toEqual([]);
        expect(saturday.body).toMatchObject({ next_service_at: '09:00' });
        expect(saturday.body.service_notice).toContain('2026-12-21');
        expect(saturday.body.service_notice).toContain('bus');
        await client.query(`UPDATE ${table} SET service_days=65`);
        invalidateNetworkCache();
        expect((await plan(ids, '2026-12-19T08:55:00')).body.routes).not.toEqual([]);
        expect((await plan(ids, '2026-12-18T08:55:00')).body.routes).toEqual([]);
        await client.query(`UPDATE ${table} SET service_days=0`);
        invalidateNetworkCache();
        expect((await plan(ids, '2026-12-19T08:55:00')).body).toMatchObject({ routes: [], next_service_at: null });
      });

      it('enforces inclusive validity, future starts, expiry and the seven-day lookup horizon', async () => {
        const { ids } = await fixture(table, { from: '2026-12-18', until: '2026-12-19', mask: 127 });
        expect((await plan(ids, '2026-12-17T08:55:00')).body.routes).toEqual([]);
        expect((await plan(ids, '2026-12-17T08:55:00')).body.service_notice).toContain('2026-12-18');
        for (const date of ['2026-12-18', '2026-12-19']) {
          expect((await plan(ids, `${date}T08:55:00`)).body.routes[0].est_arrival_at).toBe(`${date}T11:00:00+08:00`);
        }
        expect((await plan(ids, '2026-12-20T08:55:00')).body).toMatchObject({ routes: [], next_service_at: null });
        expect((await plan(ids, '2026-12-01T08:55:00')).body).toMatchObject({ routes: [], next_service_at: null });
      });

      it('anchors overnight intermediate boarding and arrival to the originating weekday', async () => {
        const { ids } = await fixture(table, { mask: 32, from: '2026-12-18', until: '2026-12-18', minutes: [1380, 1500, 1560] });
        const full = await plan(ids, '2026-12-18T22:55:00');
        expect(full.body.routes[0]).toMatchObject({ total_est_minutes: 185, est_arrival_at: '2026-12-19T02:00:00+08:00' });
        const middle = await request(app).get('/api/routes/plan').query({ from: ids[1], to: ids[2], depart_at: '2026-12-19T00:55:00+08:00' }).expect(200);
        expect(middle.body.routes[0]).toMatchObject({ total_est_minutes: 65, est_arrival_at: '2026-12-19T02:00:00+08:00' });
        expect((await plan(ids, '2026-12-19T22:55:00')).body).toMatchObject({ routes: [], next_service_at: null });
      });

      it('includes the walk before an overnight intermediate call in the next-service date', async () => {
        const { ids } = await fixture(table, { mask: 32, minutes: [1380, 1442, 1500] });
        const { rows: [origin] } = await client.query<{ id: string }>(`INSERT INTO stops(external_id,code,name,mode,region_code,latitude,longitude)
          SELECT 'calendar:walk','CAL-W','Synthetic walking origin',mode,region_code,latitude,longitude FROM stops WHERE id=$1 RETURNING id`, [ids[0]]);
        await client.query(`INSERT INTO transfers(from_stop_id,to_stop_id,walk_distance_m,walk_minutes,is_bidirectional)
          VALUES($1,$2,100,5,false)`, [origin.id, ids[1]]);
        invalidateNetworkCache();
        const result = await request(app).get('/api/routes/plan').query({
          from: origin.id, to: ids[2], depart_at: '2026-12-19T00:03:00+08:00',
        }).expect(200);
        expect(result.body.routes).toEqual([]);
        expect(result.body.next_service_at).toBe('00:02');
        expect(result.body.service_notice).toContain('2026-12-26 pukul 00:02 WITA');
      });

      it('formats a persisted mixed-zone boarding instant entirely in the origin timezone', async () => {
        const { ids } = await fixture(table, { zone: 'Asia/Jayapura', mask: 127 });
        // Synthetic owner region differs from the fixture stops; load both through the real loader.
        await client.query("UPDATE routes SET region_code='sulteng' WHERE external_id='calendar:route'");
        const network = await getCombinedNetwork([region, 'sulteng']);
        const depart = parseDepartAt('2026-12-16T12:00:00+09:00', new Date(), 'Asia/Jayapura');
        if ('error' in depart) throw new Error(depart.error);
        const next = findNextServiceInfo(ids[0], ids[2], network, null, depart);
        expect(next.next_service_at).toBe('10:00');
        expect(next.service_notice).toContain('2026-12-17 pukul 10:00 WIT');
      });

      it.each([
        ['Asia/Jakarta', '+07:00', 'WIB'], ['Asia/Makassar', '+08:00', 'WITA'], ['Asia/Jayapura', '+09:00', 'WIT'],
      ])('uses persisted %s timezone for scheduled ferry arrival and next-service notices', async (zone, offset, label) => {
        const { ids } = await fixture(table, { mask: 2, mode: 'kapal_feri', zone });
        const result = await plan(ids, '2026-12-14T08:55:00', false, offset);
        expect(result.body.depart_zone_label).toBe(label);
        expect(result.body.routes[0]).toMatchObject({ est_arrival_at: `2026-12-14T11:00:00${offset}`, arrival_zone_label: label });
        const next = await plan(ids, '2026-12-15T08:55:00', false, offset);
        expect(next.body).toMatchObject({ routes: [], next_service_at: '09:00' });
        expect(next.body.service_notice).toContain(`2026-12-21 pukul 09:00 ${label}`);
        expect(next.body.service_notice).toContain('feri');
        expect(next.body.service_notice).not.toContain('kereta');
      });

      it('rejects invalid masks and date bounds without changing valid rows', async () => {
        await fixture(table);
        for (const assignment of ['service_days=-1', 'service_days=128', 'service_days=NULL', "valid_until='2025-12-31'"]) {
          await client.query('SAVEPOINT invalid_calendar');
          await expect(client.query(`UPDATE ${table} SET ${assignment} WHERE trip_code='CAL-TRIP'`)).rejects.toThrow();
          await client.query('ROLLBACK TO SAVEPOINT invalid_calendar');
        }
        const { rows } = await client.query(`SELECT service_days,valid_until FROM ${table} WHERE trip_code='CAL-TRIP'`);
        expect(rows).toHaveLength(6);
        for (const row of rows) expect(row).toMatchObject({ service_days: 127, valid_until: null });
      });

      it('fails closed if calls of one trip disagree on their calendar', async () => {
        const { ids } = await fixture(table);
        await client.query(`UPDATE ${table} SET service_days=62 WHERE trip_code='CAL-TRIP' AND stop_id=$1`, [ids[0]]);
        invalidateNetworkCache();
        await expect(getNetwork(region)).rejects.toThrow('Inconsistent calendar');
      });
    });
  }

  it('reapplies migration 063 without changing existing calendars or stop times', async () => {
    await fixture('route_trip_calls', { mask: 62, until: '2026-12-31' });
    const sql = (await readFile(new URL('../../../db/migrations/063_persist_service_calendars.sql', import.meta.url), 'utf8')).replace(/^(?:BEGIN|COMMIT);\r?$/gm, '');
    const callsBefore = await client.query('SELECT * FROM route_trip_calls ORDER BY route_id,direction_id,trip_code,valid_from,call_sequence');
    const stopsBefore = await client.query('SELECT * FROM route_trip_stops ORDER BY route_id,direction_id,trip_code,valid_from,stop_id');
    await client.query(sql);
    await client.query(sql);
    expect((await client.query('SELECT * FROM route_trip_calls ORDER BY route_id,direction_id,trip_code,valid_from,call_sequence')).rows).toEqual(callsBefore.rows);
    expect((await client.query('SELECT * FROM route_trip_stops ORDER BY route_id,direction_id,trip_code,valid_from,stop_id')).rows).toEqual(stopsBefore.rows);
  });
});
