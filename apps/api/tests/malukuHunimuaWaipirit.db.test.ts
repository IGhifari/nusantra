import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { isWitRegion, regionTimeZone } from '../src/services/region.service.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const isCi = Boolean(process.env.CI && process.env.CI !== '0' && process.env.CI.toLowerCase() !== 'false');
const MIGRATION_082 = new URL('../../../db/migrations/082_add_maluku_hunimua_waipirit.sql', import.meta.url);

if (isCi && !dbUrl) {
  throw new Error('DATABASE_URL_TEST is required in CI for malukuHunimuaWaipirit.db.test.ts.');
}

(dbUrl ? describe : describe.skip)('Maluku (maluku, WIT) — ASDP Hunimua–Waipirit ferry (migration 082)', () => {
  let app: ReturnType<typeof createApp>;
  let idByExt: Map<string, string>;

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    assertTestDatabaseUrl(pool.options.connectionString);
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    const { rows } = await pool.query<{ external_id: string; id: string }>('SELECT external_id, id::text FROM stops');
    idByExt = new Map(rows.map((r) => [r.external_id, r.id]));
    invalidateNetworkCache();
  });

  afterAll(async () => {
    await pool.end();
  });

  const plan = (fromExt: string, toExt: string, departAt: string) =>
    request(app).get('/api/routes/plan').query({
      from: idByExt.get(fromExt),
      to: idByExt.get(toExt),
      depart_at: departAt,
    });

  it('activates maluku as an independent WIT region with limited_corridor coverage and isolates maluku from malut', async () => {
    expect(isWitRegion('maluku')).toBe(true);
    expect(regionTimeZone('maluku')).toBe('Asia/Jayapura');

    const res = await request(app).get('/api/regions').expect(200);
    const maluku = res.body.regions.find((r: { code: string }) => r.code === 'maluku');
    expect(maluku).toBeTruthy();
    expect(maluku.timezone).toBe('Asia/Jayapura');
    expect(maluku.coverage).toMatchObject({
      classification: 'limited_corridor',
      served_active_routes: 1,
      served_stops: 2,
    });

    // Independent from malut & jabodetabek -> HTTP 400
    const crossMalut = await plan('maluku:feri:hunimua', 'malut:feri:ahmad-yani', '2026-12-21T08:00:00+09:00');
    expect(crossMalut.status).toBe(400);
    const crossJkt = await plan('maluku:feri:hunimua', 'krl:B09', '2026-12-21T08:00:00+09:00');
    expect(crossJkt.status).toBe(400);
  });

  it('plans weekday bidirectional crossings 05:30–21:30 WIT with Rp27.500 estimated fare and blocks after closing', async () => {
    // Mon 2026-12-21 08:00 WIT Hunimua -> Waipirit
    const fwd = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T08:00:00+09:00').expect(200);
    expect(fwd.body.depart_zone_label).toBe('WIT');
    expect(fwd.body.depart_at).toBe('2026-12-21T08:00:00+09:00');
    expect(fwd.body.routes).toHaveLength(1);
    const route = fwd.body.routes[0];
    expect(route).toMatchObject({
      total_est_fare_idr: 27500,
      fare_estimated: true,
      has_assumed_hours: false,
      arrival_zone_label: 'WIT',
      transfer_count: 0,
    });
    expect(route.legs[0]).toMatchObject({
      route_code: 'FERI-HW',
      mode: 'kapal_feri',
      est_wait_minutes: 37.5,
      est_ride_minutes: 90,
      distance_km: 19.17,
    });
    const warnText = route.warnings.join(' ');
    expect(warnText).toContain('~75 menit merupakan estimasi; jam operasional 05:30–21:30 WIT.');
    expect(warnText).toContain('Ferizy');
    expect(warnText).toContain('estimasi garis lurus');

    // Reverse Waipirit -> Hunimua at 05:30 WIT opening
    const rev = await plan('maluku:feri:waipirit', 'maluku:feri:hunimua', '2026-12-21T05:30:00+09:00').expect(200);
    expect(rev.body.routes).toHaveLength(1);
    expect(rev.body.routes[0].total_est_fare_idr).toBe(27500);
    expect(rev.body.routes[0].legs[0].distance_km).toBe(19.17);

    // Weekday strict closing: 20:52 WIT (20:52 + 37.5m = 21:29.5 <= 21:30) accepted; 20:53 WIT blocked
    const lastBoard = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T20:52:00+09:00').expect(200);
    expect(lastBoard.body.routes).toHaveLength(1);

    const closedLate = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T20:53:00+09:00').expect(200);
    expect(closedLate.body.routes).toEqual([]);
    expect(closedLate.body.next_service_at).toBe('05:30');
    expect(closedLate.body.service_notice).toContain('WIT');

    // Weekday pre-opening 05:29 WIT blocked -> next_service_at 05:30
    const beforeOpen = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T05:29:00+09:00').expect(200);
    expect(beforeOpen.body.routes).toEqual([]);
    expect(beforeOpen.body.next_service_at).toBe('05:30');
  });

  it('models corroborated daytime service on weekends (05:30–21:30 WIT) and blocks unverified overnight sailings', async () => {
    // Saturday 2026-12-26 10:00 WIT -> operates within corroborated daily regular window (~75m est.)
    const satDay = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-26T10:00:00+09:00').expect(200);
    expect(satDay.body.routes).toHaveLength(1);
    expect(satDay.body.routes[0]).toMatchObject({
      total_est_fare_idr: 27500,
      fare_estimated: true,
      has_assumed_hours: false,
      arrival_zone_label: 'WIT',
    });
    expect(satDay.body.routes[0].legs[0]).toMatchObject({
      est_wait_minutes: 37.5,
      est_ride_minutes: 90,
    });
    expect(satDay.body.routes[0].warnings.join(' ')).toContain('~75 menit merupakan estimasi');

    // Unverified overnight periods (Sat 02:00, Sun 23:30, Mon 00:00 WIT) are blocked rather than fabricating headway
    for (const ts of ['2026-12-26T02:00:00+09:00', '2026-12-27T23:30:00+09:00', '2026-12-28T00:00:00+09:00']) {
      const closed = await plan('maluku:feri:waipirit', 'maluku:feri:hunimua', ts).expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('05:30');
      expect(closed.body.service_notice).toContain('05:30 WIT');
    }
  });

  it('preserves Cantika 08 Rp65.000 estimated fare parity in malut', async () => {
    const cantika = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-21T06:59:00+09:00').expect(200);
    expect(cantika.body.routes).toHaveLength(1);
    expect(cantika.body.routes[0]).toMatchObject({
      total_est_fare_idr: 65000,
      fare_estimated: true,
      est_arrival_local: '07:30',
      arrival_zone_label: 'WIT',
    });
  });

  it('keeps migration 082 idempotent (2-pass) with stable counts', async () => {
    const sql = await readFile(MIGRATION_082, 'utf8');
    const snapshot = async () =>
      (
        await pool.query(`
          SELECT
            (SELECT count(*)::int FROM regions WHERE status = 'active') AS regions,
            (SELECT count(*)::int FROM routes WHERE is_active) AS routes,
            (SELECT count(*)::int FROM stops WHERE is_active) AS stops,
            (SELECT count(*)::int FROM route_service_windows) AS windows,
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
