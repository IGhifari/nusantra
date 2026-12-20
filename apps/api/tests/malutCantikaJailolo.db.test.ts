import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const isCi = Boolean(process.env.CI && process.env.CI !== '0' && process.env.CI.toLowerCase() !== 'false');
const MIGRATION_083 = new URL('../../../db/migrations/083_add_additional_maluku_connectivity.sql', import.meta.url);

if (isCi && !dbUrl) {
  throw new Error('DATABASE_URL_TEST is required in CI for malutCantikaJailolo.db.test.ts.');
}

(dbUrl ? describe : describe.skip)('Maluku Utara (malut, WIT) — KM Express Cantika 08 Ternate–Jailolo (migration 083)', () => {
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

  it('expands malut coverage to 2 served routes and 3 served stops while preserving maluku isolation', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const malut = res.body.regions.find((r: { code: string }) => r.code === 'malut');
    expect(malut).toBeTruthy();
    expect(malut.timezone).toBe('Asia/Jayapura');
    expect(malut.coverage).toMatchObject({
      classification: 'partial_network',
      served_active_routes: 2,
      served_stops: 3,
    });

    const crossMaluku = await plan('malut:feri:jailolo', 'maluku:feri:hunimua', '2026-12-25T07:30:00+09:00');
    expect(crossMaluku.status).toBe(400);
  });

  it('plans Friday–Sunday bidirectional scheduled crossings with Rp100.000 estimated fare and excludes Mon–Thu', async () => {
    // Friday 2026-12-25 07:45 WIT: Ahmad Yani -> Jailolo (08:00 -> 08:55 WIT)
    const friFwd = await plan('malut:feri:ahmad-yani', 'malut:feri:jailolo', '2026-12-25T07:45:00+09:00').expect(200);
    expect(friFwd.body.depart_zone_label).toBe('WIT');
    expect(friFwd.body.routes).toHaveLength(1);
    const route = friFwd.body.routes[0];
    expect(route).toMatchObject({
      total_est_fare_idr: 100000,
      fare_estimated: true,
      est_arrival_local: '08:55',
      arrival_zone_label: 'WIT',
      transfer_count: 0,
    });
    expect(route.legs[0]).toMatchObject({
      route_code: 'EC08-TTE-JLO',
      mode: 'kapal_feri',
      est_wait_minutes: 15,
      est_ride_minutes: 55,
      distance_km: 31.97,
    });
    expect(route.warnings.join(' ')).toContain('45–56 menit');
    expect(route.warnings.join(' ')).toContain('estimasi garis lurus');

    // Exact departure at 08:00 WIT on Saturday accepted
    const satExact = await plan('malut:feri:ahmad-yani', 'malut:feri:jailolo', '2026-12-26T08:00:00+09:00').expect(200);
    expect(satExact.body.routes).toHaveLength(1);
    expect(satExact.body.routes[0].est_arrival_local).toBe('08:55');

    // Missed Friday 08:01 WIT -> next service Saturday 08:00 WIT
    const missedFri = await plan('malut:feri:ahmad-yani', 'malut:feri:jailolo', '2026-12-25T08:01:00+09:00').expect(200);
    expect(missedFri.body.routes).toEqual([]);
    expect(missedFri.body.next_service_at).toBe('08:00');
    expect(missedFri.body.service_notice).toContain('2026-12-26');

    // Reverse Sunday 2026-12-27 16:15 WIT: Jailolo -> Ahmad Yani (16:30 -> 17:25 WIT)
    const sunRev = await plan('malut:feri:jailolo', 'malut:feri:ahmad-yani', '2026-12-27T16:15:00+09:00').expect(200);
    expect(sunRev.body.routes).toHaveLength(1);
    expect(sunRev.body.routes[0]).toMatchObject({
      total_est_fare_idr: 100000,
      fare_estimated: true,
      est_arrival_local: '17:25',
      arrival_zone_label: 'WIT',
    });

    // Monday 2026-12-21 excluded (vessel serves Sofifi Mon–Thu) -> next service Friday 2026-12-25 08:00 WIT
    const monExcluded = await plan('malut:feri:ahmad-yani', 'malut:feri:jailolo', '2026-12-21T07:30:00+09:00').expect(200);
    expect(monExcluded.body.routes).toEqual([]);
    expect(monExcluded.body.next_service_at).toBe('08:00');
    expect(monExcluded.body.service_notice).toContain('2026-12-25');
  });

  it('prevents impossible same-vessel overlap between Sofifi (Mon–Thu) and Jailolo (Fri–Sun) and preserves existing Maluku services', async () => {
    // Same-day transfer Guraping (Sofifi) <-> Jailolo via Ahmad Yani is impossible because service_days (30 vs 97) are disjoint
    const monCross = await plan('malut:feri:guraping', 'malut:feri:jailolo', '2026-12-21T06:30:00+09:00').expect(200);
    expect(monCross.body.routes).toEqual([]);
    const friCross = await plan('malut:feri:jailolo', 'malut:feri:guraping', '2026-12-25T07:00:00+09:00').expect(200);
    expect(friCross.body.routes).toEqual([]);

    // Cantika 08 Sofifi parity preserved (Mon 07:00 WIT, Rp65.000)
    const sofifi = await plan('malut:feri:ahmad-yani', 'malut:feri:guraping', '2026-12-21T06:59:00+09:00').expect(200);
    expect(sofifi.body.routes).toHaveLength(1);
    expect(sofifi.body.routes[0]).toMatchObject({ total_est_fare_idr: 65000, est_arrival_local: '07:30' });

    // Hunimua-Waipirit parity preserved (Rp27.500, 20:52 valid, 20:53 blocked)
    const hwOk = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T20:52:00+09:00').expect(200);
    expect(hwOk.body.routes).toHaveLength(1);
    expect(hwOk.body.routes[0].total_est_fare_idr).toBe(27500);
    const hwClosed = await plan('maluku:feri:hunimua', 'maluku:feri:waipirit', '2026-12-21T20:53:00+09:00').expect(200);
    expect(hwClosed.body.routes).toEqual([]);
  });

  it('keeps migration 083 idempotent (2-pass) with stable counts', async () => {
    const sql = await readFile(MIGRATION_083, 'utf8');
    const snapshot = async () =>
      (
        await pool.query(`
          SELECT
            (SELECT count(*)::int FROM regions WHERE status = 'active') AS regions,
            (SELECT count(*)::int FROM routes WHERE is_active) AS routes,
            (SELECT count(*)::int FROM stops WHERE is_active) AS stops,
            (SELECT count(*)::int FROM route_trip_stops) AS trip_stops,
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
