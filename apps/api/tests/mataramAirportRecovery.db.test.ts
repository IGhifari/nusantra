import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { getNetwork, invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const app = createApp();
const ids = new Map<string, number>();
beforeAll(async () => {
  assertTestDatabaseUrl(pool.options.connectionString);
  const { rows } = await pool.query<{ id: string; code: string }>("SELECT id,code FROM stops WHERE code IN ('DM-MTR','DM-BIZAM','DM-EPM','FR-LMB')");
  for (const r of rows) ids.set(r.code, Number(r.id));
  invalidateNetworkCache();
});
afterAll(async () => { await pool.end(); });
function plan(time: string, from = 'DM-MTR', to = 'DM-BIZAM') {
  return request(app).get('/api/routes/plan').query({ from: ids.get(from), to: ids.get(to), region: 'lombok', depart_at: time });
}
describe('narrow Pool Mataram airport recovery', () => {
  it('loads only one direction and twelve persisted daily catalogue trips', async () => {
    const net = await getNetwork('lombok');
    const edges = net.adj.get(ids.get('DM-MTR') ?? -1) ?? [];
    const rides = edges.filter(e => e.kind === 'ride');
    expect(rides).toHaveLength(12);
    expect(rides.every(e => e.kind === 'ride' && e.serviceDays === 127 && e.minutes === 40 && e.directionId === 0)).toBe(true);
    expect(net.adj.get(ids.get('DM-BIZAM') ?? -1) ?? []).toEqual([]);
  });
  it.each(['2026-12-18','2026-12-19','2026-12-20'])('uses an actual catalogue departure on %s, with provisional arrival and price', async date => {
    const res = await plan(`${date}T08:55:00+08:00`).expect(200);
    expect(res.body.depart_zone_label).toBe('WITA');
    const route = res.body.routes[0];
    expect(route).toMatchObject({ total_est_minutes: 45, total_est_fare_idr: 35000, fare_estimated: true, has_assumed_hours: true, est_arrival_local: '09:40', transfer_count: 0 });
    expect(route.legs).toHaveLength(1);
    expect(route.legs[0]).toMatchObject({ route_code: 'DM-BIZAM', direction_id: 0, trip_code: 'DM-MTR-BIL-09', est_wait_minutes: 5, est_ride_minutes: 40, from_stop: { id: String(ids.get('DM-MTR')) }, to_stop: { id: String(ids.get('DM-BIZAM')) } });
    expect(route.warnings.join(' ')).toMatch(/bukan jaminan boarding/);
    expect(route.warnings.join(' ')).toMatch(/skematis/);
  });
  it('uses depart_at at first/last boarding boundaries without invented half-headway waits', async () => {
    for (const [time, wait] of [['03:59',1],['04:00',0],['14:59',1],['15:00',0]] as const) {
      const res = await plan(`2026-12-17T${time}:00+08:00`).expect(200);
      expect(res.body.routes[0].legs[0].est_wait_minutes).toBe(wait);
      expect(res.body.routes[0].total_est_minutes).toBe(wait + 40);
    }
    const missed = await plan('2026-12-17T15:01:00+08:00').expect(200);
    expect(missed.body.routes).toEqual([]);
    expect(missed.body.next_service_at).toBe('04:00');
    expect(missed.body.service_notice).toMatch(/2026-12-18.*WITA/);
    expect(missed.body.service_notice).toMatch(/Perkiraan.*katalog operator.*bukan jaminan boarding/);
    const expired = await plan('2026-12-16T08:55:00+08:00').expect(200);
    expect(expired.body.routes).toEqual([]);
  });
  it('keeps reverse, Epicentrum and ferry links unavailable without fabricated transfers', async () => {
    const reverse = await plan('2026-12-17T09:00:00+08:00','DM-BIZAM','DM-MTR').expect(200);
    expect(reverse.body.routes).toEqual([]);
    expect(reverse.body.next_service_at).toBeNull();
    expect(reverse.body.service_notice).toMatch(/arah balik/);
    for (const [from,to] of [['DM-EPM','DM-BIZAM'],['FR-LMB','DM-MTR']]) {
      const res = await plan('2026-12-17T09:00:00+08:00',from,to).expect(200);
      expect(res.body.routes).toEqual([]);
      expect(res.body.next_service_at).toBeNull();
    }
  });
  it('reapplies migration 064 twice without changing unrelated records', async () => {
    const sql = await readFile(new URL('../../../db/migrations/064_recover_mataram_airport_service.sql', import.meta.url),'utf8');
    const before = await pool.query('SELECT count(*) FROM transfers');
    await pool.query(sql);
    await pool.query(sql);
    const { rows: [r] } = await pool.query("SELECT count(*)::int n FROM route_trip_stops WHERE route_id=(SELECT id FROM routes WHERE code='DM-BIZAM')");
    expect(r.n).toBe(24);
    expect((await pool.query('SELECT count(*) FROM transfers')).rows).toEqual(before.rows);
    invalidateNetworkCache();
  });
});
