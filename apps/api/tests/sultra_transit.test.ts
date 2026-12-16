import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

describe('Phase 15.2D — Southeast Sulawesi (sultra) ASDP Ferry Network', () => {
  const stopIds = new Map<string, number>();

  beforeAll(async () => {
    const res = await pool.query<{ id: number; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE region_code = 'sultra' AND is_active = TRUE`
    );
    for (const row of res.rows) {
      stopIds.set(row.external_id, row.id);
    }
  });

  it('exposes sultra region with Asia/Makassar (WITA) timezone, 0 routable ferry routes, and 4 retained ports', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sultra = regions.find((r: { code: string }) => r.code === 'sultra');
    expect(sultra).toBeDefined();
    expect(sultra.name).toBe('Sulawesi Tenggara');
    expect(sultra.island).toBe('Sulawesi');
    expect(sultra.timezone).toBe('Asia/Makassar');
    expect(sultra.status).toBe('active');
    expect(sultra.active_routes_count).toBe(0);
    expect(sultra.active_stops_count).toBe(4);
    expect(sultra.available_modes).toEqual(['kapal_feri']);
  });

  it('retains the historic estimated fare without promising a departure', async () => {
    const fares = await pool.query<{ base_fare_idr: number; pricing_details: { estimated?: boolean } }>("SELECT base_fare_idr, pricing_details FROM fares WHERE code='SULTRA-ASDP-TOROBULU-TAMPO'");
    expect(fares.rows[0].base_fare_idr).toBe(31000);
    expect(fares.rows[0].pricing_details.estimated).toBe(true);
    const routes = await pool.query("SELECT is_active FROM routes WHERE region_code='sultra'");
    expect(routes.rows).toEqual([{ is_active: false }, { is_active: false }]);
    const windows = await pool.query("SELECT count(*)::int n FROM route_service_windows w JOIN routes r ON r.id=w.route_id WHERE r.region_code='sultra'");
    expect(windows.rows[0].n).toBe(0);
  });

  for (const [a, b] of [['torobulu','tampo'], ['tampo','torobulu'], ['amolengo','labuan'], ['labuan','amolengo']]) {
    it.each(['2026-12-16T06:59:00+08:00', '2026-12-16T07:00:00+08:00', '2026-12-16T08:00:00+08:00', '2026-12-16T17:00:00+08:00', '2026-12-16T19:00:00+08:00', '2026-12-16T22:00:00+08:00', '2026-12-17T00:00:00+08:00'])('keeps '+a+' -> '+b+' unavailable at %s without inventing a next departure', async (depart_at) => {
      const res = await request(app).get('/api/routes/plan').query({ from: stopIds.get('sultra:feri:'+a), to: stopIds.get('sultra:feri:'+b), depart_at }).expect(200);
      expect(res.body.depart_at).toBe(depart_at);
      expect(res.body.routes).toEqual([]);
      expect(res.body.service_notice).toMatch(/Jadwal feri belum terverifikasi/);
      expect(res.body.next_service_at).toBeNull();
    });
  }

  it('keeps Torobulu-Tampo and Amolengo-Labuan disconnected and rejects cross-region routing to sulsel with HTTP 400', async () => {
    const discRes = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sultra:feri:torobulu')}&to=${stopIds.get('sultra:feri:labuan')}&depart_at=2026-12-16T09:00:00%2B08:00`);
    expect(discRes.body.routes ?? []).toHaveLength(0);

    const sulselRes = await pool.query<{ id: number }>(
      `SELECT id FROM stops WHERE external_id = 'sulsel:ka:mandai'`
    );
    await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sultra:feri:torobulu')}&to=${sulselRes.rows[0].id}`)
      .expect(400);
  });
});
