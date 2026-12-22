import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { computeFare } from '../src/services/fare.service.js';
import { areRegionsConnected, regionTimeZone } from '../src/services/region.service.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('kepriAsdpFerry.db.test.ts');
const MIGRATION_087 = new URL('../../../db/migrations/087_add_kepri_batam_bintan_connectivity.sql', import.meta.url);

(dbUrl ? describe : describe.skip)('Kepulauan Riau (kepri, WIB) — ASDP RoRo Batam–Bintan (migration 087)', () => {
  let app: DbRouteTestHarness['app'];
  let plan: DbRouteTestHarness['plan'];

  beforeAll(async () => {
    ({ app, plan } = await createDbRouteTestHarness(dbUrl));
  });

  afterAll(async () => {
    await pool.end();
  });

  it('activates kepri as an isolated WIB region discovered via regions=all and rejects cross-region routing', async () => {
    expect(regionTimeZone('kepri')).toBe('Asia/Jakarta');
    expect(areRegionsConnected('kepri', 'riau')).toBe(false);
    expect(areRegionsConnected('kepri', 'jabodetabek')).toBe(false);
    expect(areRegionsConnected('kepri', 'madura')).toBe(false);

    const regRes = await request(app).get('/api/regions').expect(200);
    const kepri = regRes.body.regions.find((r: { code: string }) => r.code === 'kepri');
    expect(kepri).toBeTruthy();
    expect(kepri.name).toBe('Kepulauan Riau');
    expect(kepri.timezone).toBe('Asia/Jakarta');
    expect(kepri.coverage).toMatchObject({
      classification: 'limited_corridor',
      served_active_routes: 1,
      served_stops: 2,
    });

    // Automatically discoverable through national regions=all without frontend allowlist
    const searchRes = await request(app).get('/api/stops').query({ regions: 'all', q: 'Telaga Punggur', limit: 10 }).expect(200);
    expect(searchRes.body.stops.some((s: { external_id: string }) => s.external_id === 'kepri:feri:telaga-punggur')).toBe(true);

    // Strict cross-region isolation -> HTTP 400
    expect((await plan('kepri:feri:telaga-punggur', 'riau:tmp:1', '2026-12-22T09:00:00+07:00')).status).toBe(400);
    expect((await plan('kepri:feri:tanjung-uban', 'krl:B09', '2026-12-22T09:00:00+07:00')).status).toBe(400);
    expect((await plan('kepri:feri:telaga-punggur', 'madura:tj:bangkalan', '2026-12-22T09:00:00+07:00')).status).toBe(400);
  });

  it('plans bidirectional Telaga Punggur <-> Tanjung Uban (FERI-BATAM-BINTAN, 45m ride, 30m est. wait, Rp27.000 est., warnings)', async () => {
    // Direction 0: Telaga Punggur -> Tanjung Uban (09:00 WIB)
    const out = await plan('kepri:feri:telaga-punggur', 'kepri:feri:tanjung-uban', '2026-12-22T09:00:00+07:00').expect(200);
    expect(out.body.depart_zone_label).toBe('WIB');
    expect(out.body.routes).toHaveLength(1);
    const rOut = out.body.routes[0];
    expect(rOut).toMatchObject({
      total_est_fare_idr: 27000,
      fare_estimated: true,
      arrival_zone_label: 'WIB',
      transfer_count: 0,
      total_est_minutes: 75,
    });
    expect(rOut.legs[0]).toMatchObject({
      route_code: 'FERI-BATAM-BINTAN',
      mode: 'kapal_feri',
      est_wait_minutes: 30,
      est_ride_minutes: 45,
    });
    expect(rOut.legs[0].distance_km).toBeGreaterThan(9.5);
    expect(rOut.legs[0].distance_km).toBeLessThan(11.5);
    expect(rOut.warnings.join(' ')).toContain('30–60 menit');
    expect(rOut.warnings.join(' ')).toContain('Ferizy');
    expect(rOut.warnings.join(' ')).toContain('estimasi garis lurus');

    // Direction 1: Tanjung Uban -> Telaga Punggur (14:00 WIB)
    const rev = await plan('kepri:feri:tanjung-uban', 'kepri:feri:telaga-punggur', '2026-12-22T14:00:00+07:00').expect(200);
    expect(rev.body.routes).toHaveLength(1);
    expect(rev.body.routes[0]).toMatchObject({
      total_est_fare_idr: 27000,
      fare_estimated: true,
      total_est_minutes: 75,
    });
    expect(rev.body.routes[0].legs[0]).toMatchObject({
      route_code: 'FERI-BATAM-BINTAN',
      est_wait_minutes: 30,
      est_ride_minutes: 45,
    });
  });

  it('enforces 07:30-18:00 WIB strict service window opening (07:29/07:30) and exact boarding cutoff (17:30/17:31)', async () => {
    // 07:29 WIB -> closed, next 07:30
    const beforeOpen = await plan('kepri:feri:telaga-punggur', 'kepri:feri:tanjung-uban', '2026-12-22T07:29:00+07:00').expect(200);
    expect(beforeOpen.body.routes).toEqual([]);
    expect(beforeOpen.body.next_service_at).toBe('07:30');

    // 07:30 WIB -> open
    const atOpen = await plan('kepri:feri:telaga-punggur', 'kepri:feri:tanjung-uban', '2026-12-22T07:30:00+07:00').expect(200);
    expect(atOpen.body.routes).toHaveLength(1);

    // 17:30 WIB -> exact boarding cutoff (17:30 + 30m half-headway = 18:00 <= 18:00) -> open
    const atCutoff = await plan('kepri:feri:tanjung-uban', 'kepri:feri:telaga-punggur', '2026-12-22T17:30:00+07:00').expect(200);
    expect(atCutoff.body.routes).toHaveLength(1);

    // 17:31 WIB -> 1 minute past cutoff (17:31 + 30m = 18:01 > 18:00) -> closed, next 07:30
    const afterCutoff = await plan('kepri:feri:tanjung-uban', 'kepri:feri:telaga-punggur', '2026-12-22T17:31:00+07:00').expect(200);
    expect(afterCutoff.body.routes).toEqual([]);
    expect(afterCutoff.body.next_service_at).toBe('07:30');
  });

  it('isolates KEPRI-ASDP-BATAM-BINTAN Rp27.000 adult fare without leaking into Sorong/Maluku/Cenderawasih ferries', async () => {
    const { rows: ferryFares } = await pool.query("SELECT * FROM fares WHERE mode = 'kapal_feri' AND is_active = TRUE");
    const kepriRes = computeFare('kapal_feri', 10.38, ferryFares, {
      regionCode: 'kepri',
      routeCode: 'FERI-BATAM-BINTAN',
      fareCode: 'KEPRI-ASDP-BATAM-BINTAN',
    });
    expect(kepriRes).toMatchObject({
      fareIdr: 27000,
      estimated: true,
      unavailable: false,
      ruleCode: 'KEPRI-ASDP-BATAM-BINTAN',
    });

    // Historical ferry fares remain intact
    expect(
      computeFare('kapal_feri', 72.37, ferryFares, {
        regionCode: 'sorong',
        routeCode: 'BELIBIS-WAI-SOQ',
        fareCode: 'SORONG-BELIBIS-DOMESTIC',
      })
    ).toMatchObject({ fareIdr: 175000, ruleCode: 'SORONG-BELIBIS-DOMESTIC' });

    expect(
      computeFare('kapal_feri', 39.79, ferryFares, {
        regionCode: 'cenderawasih',
        routeCode: 'ASDP-MASIREI',
        fareCode: null,
      })
    ).toEqual({ fareIdr: null, estimated: true, unavailable: true, ruleCode: null });
  });

  it('keeps migration 087 idempotent with zero artificial transfers and real data_sources records', async () => {
    const snapshot = async () => {
      const { rows } = await pool.query(`
        SELECT
          (SELECT count(*)::int FROM stops WHERE region_code = 'kepri' AND is_active = TRUE) AS stops,
          (SELECT count(*)::int FROM routes WHERE region_code = 'kepri' AND is_active = TRUE) AS routes,
          (SELECT count(*)::int FROM route_stops rs JOIN routes r ON r.id = rs.route_id WHERE r.external_id = 'kepri:feri:asdp-batam-bintan') AS route_stops,
          (SELECT count(*)::int FROM route_service_windows w JOIN routes r ON r.id = w.route_id WHERE r.external_id = 'kepri:feri:asdp-batam-bintan') AS windows,
          (SELECT count(*)::int FROM data_sources WHERE region_code = 'kepri') AS sources,
          (SELECT count(*)::int FROM transfers t JOIN stops s ON s.id IN (t.from_stop_id, t.to_stop_id) WHERE s.region_code = 'kepri') AS transfers
      `);
      return rows[0];
    };

    const before = await snapshot();
    expect(before).toEqual({
      stops: 2,
      routes: 1,
      route_stops: 4,
      windows: 1,
      sources: 2,
      transfers: 0,
    });

    await pool.query(await readFile(MIGRATION_087, 'utf8'));
    expect(await snapshot()).toEqual(before);
  });
});
