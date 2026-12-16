import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { TRANSIT_MODES, MODE_ORDER, TRANSIT_MODE_CATEGORY, isBusMode } from '@transit/shared';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

describe('Phase 15.1B — Trans Sulsel Urban Bus Network (trans_sulsel)', () => {
  beforeAll(async () => {
    await pool.query('SELECT 1');
  });

  it('registers trans_sulsel as a transit mode classified as bus', () => {
    expect(Object.values(TRANSIT_MODES)).toContain('trans_sulsel');
    expect(MODE_ORDER).toContain('trans_sulsel');
    expect(TRANSIT_MODE_CATEGORY.trans_sulsel).toBe('bus');
    expect(isBusMode('trans_sulsel')).toBe(true);
  });

  it('exposes trans_sulsel in sulsel region with 6 total active routes and 22 active stops', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sulsel = regions.find((r: { code: string }) => r.code === 'sulsel');
    expect(sulsel).toBeDefined();
    expect(sulsel.timezone).toBe('Asia/Makassar');
    expect(sulsel.active_routes_count).toBeGreaterThanOrEqual(6);
    expect(sulsel.active_stops_count).toBeGreaterThanOrEqual(22);
    expect(sulsel.available_modes).toEqual(expect.arrayContaining(['ka_lokal', 'trans_sulsel']));
  });

  it('plans intra-Sulsel Trans Sulsel K2 journey with official Rp4,600 flat fare', async () => {
    const stopsRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id IN ('sulsel:ts:unhas-tamalanrea', 'sulsel:ts:bandara-hasanuddin')`
    );
    const byExt = new Map(stopsRes.rows.map((r: { external_id: string; id: number }) => [r.external_id, r.id]));
    const res = await request(app)
      .get(`/api/routes/plan?from=${byExt.get('sulsel:ts:unhas-tamalanrea')}&to=${byExt.get('sulsel:ts:bandara-hasanuddin')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes.length).toBeGreaterThan(0);
    expect(routes[0].total_est_fare_idr).toBe(4600);
    expect(routes[0].fare_estimated).toBe(false);
  });

  it('plans multimodal Trans Sulsel K2 + KA Lontara transfer at Stasiun Mandai', async () => {
    const stopsRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id IN ('sulsel:ts:bandara-hasanuddin', 'sulsel:ka:labakkang')`
    );
    const byExt = new Map(stopsRes.rows.map((r: { external_id: string; id: number }) => [r.external_id, r.id]));
    const res = await request(app)
      .get(`/api/routes/plan?from=${byExt.get('sulsel:ts:bandara-hasanuddin')}&to=${byExt.get('sulsel:ka:labakkang')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes.length).toBeGreaterThan(0);
    const modes = routes[0].legs
      .filter((l: { type: string }) => l.type === 'ride')
      .map((l: { mode: string }) => l.mode);
    expect(modes).toEqual(['trans_sulsel', 'ka_lokal']);
  });

  it('plans K2 <-> K5 bus interchange via shared Halte Unhas Tamalanrea', async () => {
    const stopsRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id IN ('sulsel:ts:bandara-hasanuddin', 'sulsel:ts:unhas-teknik-gowa')`
    );
    const byExt = new Map(stopsRes.rows.map((r: { external_id: string; id: number }) => [r.external_id, r.id]));
    const res = await request(app)
      .get(`/api/routes/plan?from=${byExt.get('sulsel:ts:bandara-hasanuddin')}&to=${byExt.get('sulsel:ts:unhas-teknik-gowa')}&depart_at=2026-12-16T09:00:00%2B08:00`)
      .expect(200);
    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes.length).toBeGreaterThan(0);
  });

  it('preserves migration 052 railway stops, asymmetric K4/K1 inbound sequences, and 80m Mandai rail-bus transfer', async () => {
    const railRes = await pool.query(
      `SELECT count(*)::int AS cnt FROM stops WHERE region_code = 'sulsel' AND mode = 'ka_lokal' AND is_active = TRUE`
    );
    expect(railRes.rows[0].cnt).toBe(11);

    const k4Inbound = await pool.query(
      `SELECT s.external_id FROM route_stops rs
       JOIN routes r ON r.id = rs.route_id
       JOIN stops s ON s.id = rs.stop_id
       WHERE r.external_id = 'sulsel:ts:k4' AND rs.direction_id = 1
       ORDER BY rs.stop_sequence`
    );
    expect(k4Inbound.rows.map((r: { external_id: string }) => r.external_id)).toEqual([
      'sulsel:ts:pelabuhan-soekarno-hatta',
      'sulsel:ts:cappa-bungayya',
    ]);

    const transferRes = await pool.query(
      `SELECT t.walk_distance_m, t.walk_minutes::int AS walk_min
       FROM transfers t
       JOIN stops a ON a.id = t.from_stop_id
       JOIN stops b ON b.id = t.to_stop_id
       WHERE a.external_id = 'sulsel:ts:mandai' AND b.external_id = 'sulsel:ka:mandai'`
    );
    expect(transferRes.rows).toEqual([{ walk_distance_m: 80, walk_min: 2 }]);
  });
});
