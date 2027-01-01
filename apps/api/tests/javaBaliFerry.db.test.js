import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/044_add_java_bali_ferry_bridge.sql', import.meta.url);

describeWithDb('Java-Bali ferry bridge', () => {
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
    const { rows } = await pool.query("SELECT external_id,id FROM stops WHERE external_id LIKE 'sby:%' OR external_id LIKE 'bali:%' OR name IN ('Yogyakarta','Pasar Senen')");
    ids = new Map(rows.map(({ external_id, id }) => [external_id, id]));
  });

  afterAll(async () => { await pool?.end(); });

  const plan = (from, to, modes, departAt = '2026-12-10T08:00:00+07:00') =>
    request(app).get('/api/routes/plan').query({ from: ids.get(from), to: ids.get(to), modes, depart_at: departAt });

  it('joins rail, ferry, and Bali bus with estimated fares and destination WITA', async () => {
    const result = await plan('sby:ka:PW15', 'bali:bus:10595428184', 'ka_lokal,kapal_feri,bus_antarkota');
    expect(result.status).toBe(200);
    const route = result.body.routes[0];
    expect(route).toBeTruthy();
    expect(route.legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode)).toEqual(['kapal_feri', 'bus_antarkota']);
    expect(route.total_est_fare_idr).toBe(66100);
    expect(route.fare_estimated).toBe(true);
    expect(route.arrival_zone_label).toBe('WITA');
    expect(route.est_arrival_at).toContain('+08:00');
    expect(result.body.depart_at).toContain('+07:00');
    expect(Date.parse(route.est_arrival_at) - Date.parse(result.body.depart_at))
      .toBe(route.total_est_minutes * 60_000);
  });

  it('uses Bali origin local time and crosses back to WIB', async () => {
    const result = await plan('bali:bus:10595428184', 'sby:ka:PW15', 'bus_antarkota,kapal_feri,ka_lokal', '2026-12-10T08:00:00+08:00');
    expect(result.status).toBe(200);
    expect(result.body.depart_zone_label).toBe('WITA');
    expect(result.body.routes[0].arrival_zone_label).toBe('WIB');
    expect(result.body.routes[0].fare_estimated).toBe(true);
    expect(Date.parse(result.body.routes[0].est_arrival_at) - Date.parse(result.body.depart_at))
      .toBe(result.body.routes[0].total_est_minutes * 60_000);
  });

  it('plans Surabaya Gubeng to Ngurah Rai via rail, ferry, bus, and TMD', async () => {
    const result = await plan('sby:ka:PW01', 'bali:tmd:4665302989',
      'ka_lokal,kapal_feri,bus_antarkota,trans_metro_dewata', '2026-12-10T05:00:00+07:00');
    expect(result.status).toBe(200);
    expect(result.body.routes.length).toBeGreaterThan(0);
    const modes = result.body.routes[0].legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode);
    expect(modes).toEqual(expect.arrayContaining(['ka_lokal', 'kapal_feri', 'bus_antarkota', 'trans_metro_dewata']));
    expect(result.body.routes[0].arrival_zone_label).toBe('WITA');
  });

  it('offers cross-island journeys from Yogyakarta and Jakarta', async () => {
    for (const from of ['sby:ka:SC01', 'bdg:ka:FU01']) {
      const result = await plan(from, 'bali:bus:10595428184',
        'ka_lokal,kapal_feri,bus_antarkota', '2026-12-10T00:05:00+07:00');
      expect(result.status).toBe(200);
      expect(result.body.routes.length).toBeGreaterThan(0);
      const modes = result.body.routes[0].legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode);
      expect(modes).toContain('kapal_feri');
      expect(modes).toContain('bus_antarkota');
      expect(result.body.routes[0].fare_estimated).toBe(true);
    }
  });

  it('keeps all four transfers within their verified PostGIS thresholds', async () => {
    const { rows } = await pool.query(`SELECT f.external_id a,t.external_id b,
      ST_Distance(f.geom,t.geom) actual_m,x.walk_distance_m stored_m
      FROM transfers x JOIN stops f ON f.id=x.from_stop_id JOIN stops t ON t.id=x.to_stop_id
      WHERE f.external_id IN ('sby:ka:PW15','bali:ferry:1290144292','bali:bus:10595428168','bali:bus:10595428184')
      AND t.external_id IN ('sby:ferry:10288593417','bali:bus:247742937','bali:tmd:10595428168','bali:tmd:10595428184')`);
    expect(rows).toHaveLength(4);
    for (const row of rows) expect(Number(row.actual_m)).toBeLessThanOrEqual(row.a.includes('1059542816') || row.a.includes('10595428184') ? 300 : 450);
  });

  it('keeps migration 044 idempotent and the fixture disconnected', async () => {
    const count = () => pool.query("SELECT (SELECT count(*) FROM stops WHERE mode IN ('kapal_feri','bus_antarkota')) stops,(SELECT count(*) FROM routes WHERE mode IN ('kapal_feri','bus_antarkota')) routes,(SELECT count(*) FROM route_shapes sh JOIN routes r ON r.id=sh.route_id WHERE r.mode='kapal_feri') shapes");
    const before = (await count()).rows[0];
    await pool.query(await readFile(migration, 'utf8'));
    expect((await count()).rows[0]).toEqual(before);
    // 7 ferry/Bali bus stops + 6 bus_antarkota stops (049) + 4 Sultra ASDP ferry ports (057) + 2 Padangbai/Lembar ports (059) + 2 Tenau/Baa ports (065) + 2 Kayangan/Poto Tano ports (066) + 2 Kariangau/Penajam ports (070) + 2 Tengkayu I/Kayan II ports (071) + 1 Radin Inten II airport (074) + 2 Aceh Trans Koetaradja 2A stops (075) + 2 Malut Ahmad Yani/Guraping ports (081) + 2 Maluku Hunimua/Waipirit ports (082) + 1 Malut Pelabuhan Jailolo (083) + 2 Sorong Waisai/Pelabuhan Rakyat ports (084) + 3 Cenderawasih Serui/Waren/Nabire ASDP ports (085) + 2 Kepri Telaga Punggur/Tanjung Uban ports (087) + 2 Babel Pangkalbalam/Tanjung Pandan ports (088)
    expect(Number(before.stops)).toBe(44);
    // 3 ferry/Bali bus routes + 2 bus_antarkota routes (049) + 2 Sultra ASDP ferry routes (057) + 1 Padangbai-Lembar ferry (059) + 1 Express Bahari Kupang-Rote (065) + 1 Kayangan-Poto Tano ferry (066) + 1 Kariangau-Penajam ferry (070) + 1 Tarakan-Tanjung Selor speedboat (071) + 1 Lampung airport shuttle (074) + 1 Aceh Trans Koetaradja 2A (075) + 1 Malut KM Express Cantika 08 Sofifi (081) + 1 Maluku ASDP Hunimua-Waipirit (082) + 1 Malut KM Express Cantika 08 Jailolo (083) + 1 Sorong Belibis Waisai-Sorong (084) + 1 Cenderawasih ASDP KMP Masirei (085) + 1 Kepri ASDP Batam-Bintan (087) + 1 Babel Express Bahari PGK-TJQ (088)
    expect(Number(before.routes)).toBe(21);
    // 2 Ketapang-Gilimanuk ferry shapes (044) + 2 Kayangan-Poto Tano ferry shapes (096) + 2 Batam-Bintan ferry shapes (097)
    expect(Number(before.shapes)).toBe(6);
    const fixture = await request(app).get('/api/stops').query({ region: 'semarang_fixture' });
    if (fixture.status === 200 && fixture.body.stops?.length) {
      const result = await request(app).get('/api/routes/plan').query({ from: ids.get('bali:bus:10595428184'), to: fixture.body.stops[0].id });
      expect(result.status).toBe(400);
    }
  });
});
