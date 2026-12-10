import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/045_add_sumatra_sunda_strait_backbone.sql', import.meta.url);

describeWithDb('Sumatra southern backbone (Sunda Strait)', () => {
  let pool;
  let app;
  let ids;

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({ trustProxy: 1, rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }) });
    const { rows } = await pool.query("SELECT external_id,id FROM stops WHERE external_id LIKE 'sumbagsel:%' OR external_id = 'jkt:ka:LM11'");
    ids = new Map(rows.map(({ external_id, id }) => [external_id, id]));
  });

  afterAll(async () => { await pool?.end(); });

  const plan = (from, to, modes, departAt = '2026-12-10T05:00:00+07:00') =>
    request(app).get('/api/routes/plan').query({ from: ids.get(from), to: ids.get(to), modes, depart_at: departAt });

  it('menghubungkan Merak ke Kertapati lewat feri, DAMRI, dan KA Rajabasa', async () => {
    const result = await plan('jkt:ka:LM11', 'sumbagsel:ka:KPT', 'ka_lokal,kapal_feri,damri');
    expect(result.status).toBe(200);
    const route = result.body.routes[0];
    expect(route).toBeTruthy();
    const rideModes = route.legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode);
    expect(rideModes).toEqual(expect.arrayContaining(['kapal_feri', 'damri', 'ka_lokal']));
    expect(route.arrival_zone_label).toBe('WIB');
    expect(route.fare_estimated).toBe(true);
    expect(Date.parse(route.est_arrival_at) - Date.parse(result.body.depart_at))
      .toBe(route.total_est_minutes * 60_000);
  });

  it('memakai tarif PSO Rajabasa Rp32.000 untuk Tanjungkarang–Kertapati', async () => {
    const result = await plan('sumbagsel:ka:TNK', 'sumbagsel:ka:KPT', 'ka_lokal', '2026-12-10T08:30:00+07:00');
    expect(result.status).toBe(200);
    const route = result.body.routes[0];
    expect(route).toBeTruthy();
    expect(route.legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode)).toEqual(['ka_lokal']);
    expect(route.total_est_fare_idr).toBe(32000);
    expect(route.fare_estimated).toBe(false);
    expect(route.arrival_zone_label).toBe('WIB');
  });

  it('menjaga tiga transfer dalam ambang 450 m', async () => {
    const { rows } = await pool.query(`SELECT f.external_id a,t.external_id b,
      ST_Distance(f.geom,t.geom) actual_m,x.walk_distance_m stored_m
      FROM transfers x JOIN stops f ON f.id=x.from_stop_id JOIN stops t ON t.id=x.to_stop_id
      WHERE f.external_id LIKE 'sumbagsel:%' OR t.external_id LIKE 'sumbagsel:%'`);
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(Number(row.actual_m)).toBeLessThanOrEqual(450);
    const byPair = new Map(rows.map((row) => [`${row.a}|${row.b}`, Math.round(Number(row.actual_m))]));
    expect(byPair.get('jkt:ka:LM11|sumbagsel:ferry:531146156')).toBe(106);
    expect(byPair.get('sumbagsel:ferry:542826366|sumbagsel:damri:14136699501')).toBe(406);
    expect(byPair.get('sumbagsel:damri:154318847|sumbagsel:ka:TNK')).toBe(203);
  });

  it('menyimpan 8 shape rel dan tetap idempoten saat migrasi diulang', async () => {
    const count = () => pool.query(`SELECT
      (SELECT count(*) FROM stops WHERE external_id LIKE 'sumbagsel:%') stops,
      (SELECT count(*) FROM routes WHERE region_code='sumbagsel') routes,
      (SELECT count(*) FROM route_stops rs JOIN routes r ON r.id=rs.route_id WHERE r.region_code='sumbagsel') route_stops,
      (SELECT count(*) FROM transfers x JOIN stops f ON f.id=x.from_stop_id JOIN stops t ON t.id=x.to_stop_id
        WHERE f.external_id LIKE 'sumbagsel:%' OR t.external_id LIKE 'sumbagsel:%') transfers,
      (SELECT count(*) FROM route_shapes rs JOIN routes r ON r.id=rs.route_id WHERE r.region_code='sumbagsel') shapes`);
    const before = (await count()).rows[0];
    await pool.query(await readFile(migration, 'utf8'));
    expect((await count()).rows[0]).toEqual(before);
    expect(Number(before.stops)).toBe(57);
    expect(Number(before.routes)).toBe(6);
    expect(Number(before.route_stops)).toBe(141);
    expect(Number(before.transfers)).toBe(3);
    expect(Number(before.shapes)).toBe(8);
  });

  it('menghubungkan sumbagsel ke jaringan lain tetapi semarang_fixture tetap terisolasi', async () => {
    const baliStops = await request(app).get('/api/stops').query({ region: 'bali', limit: 1 });
    const connected = await request(app).get('/api/routes/plan')
      .query({ from: ids.get('sumbagsel:ka:KPT'), to: baliStops.body.stops[0].id });
    expect(connected.status).toBe(200);

    const fixture = await request(app).get('/api/stops').query({ region: 'semarang_fixture' });
    if (fixture.status === 200 && fixture.body.stops?.length) {
      const blocked = await request(app).get('/api/routes/plan')
        .query({ from: ids.get('sumbagsel:ka:KPT'), to: fixture.body.stops[0].id });
      expect(blocked.status).toBe(400);
    }
  });
});
