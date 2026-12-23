import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { areRegionsConnected, regionTimeZone } from '../src/services/region.service.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('maduraTransJatim.db.test.ts');
const MIGRATION_086 = new URL('../../../db/migrations/086_add_madura_trans_jatim_connectivity.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Madura (madura, WIB) — Trans Jatim Koridor 5 Cakraningrat (migration 086)', () => {
  let app: DbRouteTestHarness['app'];
  let plan: DbRouteTestHarness['plan'];

  beforeAll(async () => {
    ({ app, plan } = await createDbRouteTestHarness(dbUrl));
  });

  it.each(['fastest', 'cheapest', 'fewest_transfers'])('respects K5 cutoff both ways without cycling back (%s)', async sort => {
    const a = 'sby:tj:11126772859';
    const b = 'madura:tj:bangkalan';
    for (const [from, to] of [[a, b], [b, a]] as const) {
      for (const time of ['20:52', '04:59', '21:01', '05:00', '20:51']) {
        const { body } = await plan(from, to, `2026-12-23T${time}:00+07:00`).query({ sort }).expect(200);
        if (time === '05:00' || time === '20:51') {
          expect(body.routes[0]).toMatchObject({
            total_est_minutes: 109, total_est_fare_idr: 5000,
            legs: [{ route_code: 'TJ-K5' }],
            warnings: expect.arrayContaining([expect.stringContaining('terminal-ke-terminal')]),
          });
        } else {
          expect(body.routes.length).toBe(0);
          expect(body.next_service_at).toBe('05:00');
        }
      }
    }
  }, 20000);

  afterAll(async () => {
    await pool.end();
  });

  it('activates madura (WIB) connected to Java, discovered via regions=all, and rejects disconnected regions', async () => {
    expect(regionTimeZone('madura')).toBe('Asia/Jakarta');
    expect(areRegionsConnected('madura', 'surabaya_raya')).toBe(true);
    expect(areRegionsConnected('madura', 'sorong')).toBe(false);
    expect(areRegionsConnected('madura', 'aceh')).toBe(false);

    const regRes = await request(app).get('/api/regions').expect(200);
    const madura = regRes.body.regions.find((r: { code: string }) => r.code === 'madura');
    expect(madura).toBeTruthy();
    expect(madura.name).toBe('Madura');
    expect(madura.timezone).toBe('Asia/Jakarta');
    expect(madura.coverage).toMatchObject({
      classification: 'limited_corridor',
      served_active_routes: 1,
      served_stops: 1,
    });

    // Automatically discoverable through national regions=all without frontend allowlist
    const searchRes = await request(app).get('/api/stops').query({ regions: 'all', q: 'Bangkalan', limit: 10 }).expect(200);
    expect(searchRes.body.stops.some((s: { external_id: string }) => s.external_id === 'madura:tj:bangkalan')).toBe(true);

    // Disconnected regions strictly return HTTP 400
    expect((await plan('madura:tj:bangkalan', 'sorong:feri:waisai', '2026-12-22T08:00:00+07:00')).status).toBe(400);
    expect((await plan('madura:tj:bangkalan', 'aceh:bus:sim', '2026-12-22T08:00:00+07:00')).status).toBe(400);
    expect((await plan('madura:tj:bangkalan', 'kalbar:damri:sei-ambawang', '2026-12-22T08:00:00+07:00')).status).toBe(400);
  });

  it('plans bidirectional Purabaya <-> Bangkalan (TJ-K5, 59 km, 100m est., Rp5.000 general, warnings) and connects to Surabaya network', async () => {
    // 1. Purabaya -> Bangkalan (08:00 WIB)
    const out = await plan('sby:tj:11126772859', 'madura:tj:bangkalan', '2026-12-22T08:00:00+07:00').expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes).toHaveLength(1);
    const rOut = out.body.routes[0];
    expect(rOut).toMatchObject({
      total_est_fare_idr: 5000,
      arrival_zone_label: 'WIB',
      transfer_count: 0,
    });
    expect(rOut.legs[0]).toMatchObject({
      route_code: 'TJ-K5',
      mode: 'trans_jatim',
      est_ride_minutes: 100,
      distance_km: 59,
    });
    expect(rOut.warnings.join(' ')).toContain('terminal-ke-terminal');
    expect(rOut.warnings.join(' ')).toContain('15–20 menit');
    expect(rOut.warnings.join(' ')).toContain('non-tunai');

    // 2. Bangkalan -> Purabaya (14:00 WIB)
    const rev = await plan('madura:tj:bangkalan', 'sby:tj:11126772859', '2026-12-22T14:00:00+07:00').expect(200);
    expect(rev.body.routes).toHaveLength(1);
    expect(rev.body.routes[0]).toMatchObject({
      total_est_fare_idr: 5000,
      transfer_count: 0,
    });
    expect(rev.body.routes[0].legs[0]).toMatchObject({
      route_code: 'TJ-K5',
      est_ride_minutes: 100,
      distance_km: 59,
    });

    // 3. Cross-region existing Surabaya network (Suroboyo Bus Rajawali / Tunjungan or TJ-K1 Porong) <-> Bangkalan
    const toMadura = await plan('sby:tj:10965719738', 'madura:tj:bangkalan', '2026-12-22T08:00:00+07:00').expect(200);
    expect(toMadura.body.routes.length).toBeGreaterThan(0);
    expect(toMadura.body.routes[0].legs.some((l: { route_code?: string }) => l.route_code === 'TJ-K5')).toBe(true);

    const fromMadura = await plan('madura:tj:bangkalan', 'sby:tj:10841176385', '2026-12-22T08:00:00+07:00').expect(200);
    expect(fromMadura.body.routes.length).toBeGreaterThan(0);
    expect(fromMadura.body.routes[0].legs.some((l: { route_code?: string }) => l.route_code === 'TJ-K5')).toBe(true);
  });

  it('enforces 05:00-21:00 WIB strict service window boundaries and next-service notice', async () => {
    // 04:59 WIB from Bangkalan (TJ-K5 only) -> closed, next 05:00
    const beforeOpen = await plan('madura:tj:bangkalan', 'sby:tj:11126772859', '2026-12-22T04:59:00+07:00').expect(200);
    expect(beforeOpen.body.routes).toEqual([]);
    expect(beforeOpen.body.next_service_at).toBe('05:00');

    // 05:00 WIB -> open
    const atOpen = await plan('sby:tj:11126772859', 'madura:tj:bangkalan', '2026-12-22T05:00:00+07:00').expect(200);
    expect(atOpen.body.routes).toHaveLength(1);

    // 20:45 WIB -> open (with last-service warning before 21:00 closing)
    const beforeClose = await plan('madura:tj:bangkalan', 'sby:tj:11126772859', '2026-12-22T20:45:00+07:00').expect(200);
    expect(beforeClose.body.routes).toHaveLength(1);

    // 21:01 WIB -> closed, next 05:00
    const afterClose = await plan('madura:tj:bangkalan', 'sby:tj:11126772859', '2026-12-22T21:01:00+07:00').expect(200);
    expect(afterClose.body.routes).toEqual([]);
    expect(afterClose.body.next_service_at).toBe('05:00');
  });

  it('keeps MADURA-TRANS-JATIM Rp5.000 isolated from JTM-TRANS-JATIM and never auto-applies Rp2.500 student fare', async () => {
    const { rows: tjFares } = await pool.query("SELECT * FROM fares WHERE mode = 'trans_jatim' AND is_active = TRUE");
    const maduraRes = computeFare('trans_jatim', 59, tjFares, {
      regionCode: 'madura',
      routeCode: 'TJ-K5',
      fareCode: 'MADURA-TRANS-JATIM',
    });
    expect(maduraRes).toMatchObject({
      fareIdr: 5000,
      unavailable: false,
      ruleCode: 'MADURA-TRANS-JATIM',
    });

    const sbyRes = computeFare('trans_jatim', 30, tjFares, {
      regionCode: 'surabaya_raya',
      routeCode: 'TJ-K1',
    });
    expect(sbyRes).toMatchObject({
      fareIdr: 5000,
      unavailable: false,
      ruleCode: 'JTM-TRANS-JATIM',
    });
  });

  it('keeps migration 086 idempotent with zero duplicated Purabaya stops and zero artificial transfers', async () => {
    const snapshot = async () => {
      const { rows } = await pool.query(`
        SELECT
          (SELECT count(*)::int FROM stops WHERE region_code = 'madura' AND is_active = TRUE) AS madura_stops,
          (SELECT count(*)::int FROM stops WHERE external_id = 'sby:tj:11126772859') AS purabaya_count,
          (SELECT count(*)::int FROM routes WHERE region_code = 'madura' AND is_active = TRUE) AS madura_routes,
          (SELECT count(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.external_id = 'madura:tj:k5') AS route_stops,
          (SELECT count(*)::int FROM route_service_windows w JOIN routes r ON r.id = w.route_id WHERE r.external_id = 'madura:tj:k5') AS windows,
          (SELECT count(*)::int FROM data_sources WHERE region_code = 'madura') AS sources,
          (SELECT count(*)::int FROM transfers t JOIN stops s ON s.id IN (t.from_stop_id, t.to_stop_id) WHERE s.region_code = 'madura') AS madura_transfers
      `);
      return rows[0];
    };

    const before = await snapshot();
    expect(before).toEqual({
      madura_stops: 1,
      purabaya_count: 1,
      madura_routes: 1,
      route_stops: 4,
      windows: 1,
      sources: 2,
      madura_transfers: 0,
    });

    await pool.query(await readFile(MIGRATION_086, 'utf8'));
    expect(await snapshot()).toEqual(before);
  });
});
