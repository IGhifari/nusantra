import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

describe('Phase 15.1C — South Sulawesi DAMRI Airport & Regional Bus Network', () => {
  beforeAll(async () => {
    await pool.query('SELECT 1');
  });

  it('adds 2 DAMRI routes and 4 stops in sulsel while preserving 29 modes, rail, and Trans Sulsel', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sulsel = regions.find((r: { code: string }) => r.code === 'sulsel');
    expect(sulsel).toBeDefined();
    expect(sulsel.timezone).toBe('Asia/Makassar');
    expect(sulsel.active_routes_count).toBe(8);
    expect(sulsel.active_stops_count).toBe(26);
    expect(sulsel.available_modes).toEqual(expect.arrayContaining(['ka_lokal', 'trans_sulsel', 'damri']));
  });

  it('plans DAMRI Bandara -> Pantai Losari (Rp40,000 estimated) and Daya -> Parepare (Rp70,000 estimated)', async () => {
    const stopsRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id IN (
        'sulsel:damri:bandara-hasanuddin', 'sulsel:damri:pantai-losari',
        'sulsel:damri:daya', 'sulsel:damri:parepare'
      )`
    );
    const byExt = new Map(stopsRes.rows.map((r: { external_id: string; id: number }) => [r.external_id, r.id]));

    const bshRes = await request(app)
      .get(`/api/routes/plan?from=${byExt.get('sulsel:damri:bandara-hasanuddin')}&to=${byExt.get('sulsel:damri:pantai-losari')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const bshRoutes = bshRes.body.routes ?? bshRes.body.data ?? [];
    expect(bshRoutes.length).toBeGreaterThan(0);
    expect(bshRoutes[0].total_est_fare_idr).toBe(40000);
    expect(bshRoutes[0].fare_estimated).toBe(true);

    const preRes = await request(app)
      .get(`/api/routes/plan?from=${byExt.get('sulsel:damri:daya')}&to=${byExt.get('sulsel:damri:parepare')}&depart_at=2026-12-16T09:00:00%2B08:00`)
      .expect(200);
    const preRoutes = preRes.body.routes ?? preRes.body.data ?? [];
    expect(preRoutes.length).toBeGreaterThan(0);
    expect(preRoutes[0].total_est_fare_idr).toBe(70000);
    expect(preRoutes[0].fare_estimated).toBe(true);
  });

  it('connects DAMRI Bandara with Trans Sulsel K2 via verified 60m transfer', async () => {
    const transferRes = await pool.query(
      `SELECT t.walk_distance_m, t.walk_minutes::int AS walk_min
       FROM transfers t
       JOIN stops a ON a.id = t.from_stop_id
       JOIN stops b ON b.id = t.to_stop_id
       WHERE a.external_id = 'sulsel:damri:bandara-hasanuddin' AND b.external_id = 'sulsel:ts:bandara-hasanuddin'`
    );
    expect(transferRes.rows).toEqual([{ walk_distance_m: 60, walk_min: 2 }]);
  });
});
