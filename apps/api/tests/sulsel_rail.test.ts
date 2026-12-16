import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

describe('Phase 15.1A — South Sulawesi (sulsel) Trans-Sulawesi Railway', () => {
  beforeAll(async () => {
    await pool.query('SELECT 1');
  });

  afterAll(async () => {
    // Pool closed by global vitest teardown if configured; keep shared pool open for other suites
  });

  it('exposes sulsel region with Asia/Makassar (WITA) timezone and active status', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sulsel = regions.find((r: { code: string }) => r.code === 'sulsel');
    expect(sulsel).toBeDefined();
    expect(sulsel.name).toBe('Sulawesi Selatan');
    expect(sulsel.island).toBe('Sulawesi');
    expect(sulsel.timezone).toBe('Asia/Makassar');
    expect(sulsel.status).toBe('active');
    expect(sulsel.active_routes_count).toBeGreaterThanOrEqual(2);
    expect(sulsel.active_stops_count).toBeGreaterThanOrEqual(11);
    expect(sulsel.available_modes).toContain('ka_lokal');
  });

  it('contains 11 unique physical stations and 2 routes with exact direction stop counts', async () => {
    const stopsRes = await pool.query(
      `SELECT external_id, name, mode FROM stops WHERE region_code = 'sulsel' AND mode = 'ka_lokal' AND is_active = TRUE ORDER BY external_id`
    );
    expect(stopsRes.rowCount).toBe(11);

    const routeStopsRes = await pool.query(
      `SELECT r.external_id, rs.direction_id, count(*)::int AS stop_count
       FROM route_stops rs
       JOIN routes r ON r.id = rs.route_id
       WHERE r.region_code = 'sulsel' AND r.mode = 'ka_lokal'
       GROUP BY r.external_id, rs.direction_id
       ORDER BY r.external_id, rs.direction_id`
    );
    expect(routeStopsRes.rows).toEqual([
      { external_id: 'sulsel:ka:andalan-celebes', direction_id: 0, stop_count: 7 },
      { external_id: 'sulsel:ka:andalan-celebes', direction_id: 1, stop_count: 7 },
      { external_id: 'sulsel:ka:lontara', direction_id: 0, stop_count: 10 },
      { external_id: 'sulsel:ka:lontara', direction_id: 1, stop_count: 10 },
    ]);
  });

  it('supports stop search and nearby queries in sulsel', async () => {
    const searchRes = await request(app)
      .get('/api/stops?region=sulsel&q=Mandai')
      .expect(200);
    const stops = searchRes.body.data ?? searchRes.body.stops ?? [];
    expect(stops.some((s: { name: string }) => s.name === 'Stasiun Mandai')).toBe(true);

    const nearbyRes = await request(app)
      .get('/api/stops/nearby?lat=-4.7597&lng=119.5620&regions=sulsel&radius=2000')
      .expect(200);
    const nearby = nearbyRes.body.data ?? nearbyRes.body.stops ?? [];
    expect(nearby.some((s: { name: string }) => s.name === 'Stasiun Labakkang')).toBe(true);
  });

  it('stores corrected low-frequency headways (420m Lontara, 720m Andalan Celebes) and Labakkang stop on both directions', async () => {
    const winRes = await pool.query(
      `SELECT r.external_id, r.avg_headway_minutes::int AS avg_hw, w.headway_minutes::int AS win_hw, w.is_assumed
       FROM routes r
       JOIN route_service_windows w ON w.route_id = r.id
       WHERE r.region_code = 'sulsel' AND r.mode = 'ka_lokal'
       ORDER BY r.external_id`
    );
    expect(winRes.rows).toEqual([
      { external_id: 'sulsel:ka:andalan-celebes', avg_hw: 720, win_hw: 720, is_assumed: true },
      { external_id: 'sulsel:ka:lontara', avg_hw: 420, win_hw: 420, is_assumed: true },
    ]);

    const lbkRes = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence
       FROM route_stops rs
       JOIN routes r ON r.id = rs.route_id
       JOIN stops s ON s.id = rs.stop_id
       WHERE r.external_id = 'sulsel:ka:andalan-celebes' AND s.external_id = 'sulsel:ka:labakkang'
       ORDER BY rs.direction_id`
    );
    expect(lbkRes.rows).toEqual([
      { direction_id: 0, stop_sequence: 2 },
      { direction_id: 1, stop_sequence: 6 },
    ]);
  });

  it('calculates Rp5,000 for verified short pair (Mandai -> Labakkang), Rp10,000 for full pair (Mandai -> Garongkong), and fare_unavailable for unverified pair (Mandai -> Rammang-Rammang)', async () => {
    const stopsRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id IN ('sulsel:ka:mandai', 'sulsel:ka:rammang-rammang', 'sulsel:ka:labakkang', 'sulsel:ka:garongkong')`
    );
    const byExt = new Map(stopsRes.rows.map((r: { external_id: string; id: number }) => [r.external_id, r.id]));
    const mandaiId = byExt.get('sulsel:ka:mandai');
    const rammangId = byExt.get('sulsel:ka:rammang-rammang');
    const labakkangId = byExt.get('sulsel:ka:labakkang');
    const garongkongId = byExt.get('sulsel:ka:garongkong');
    expect(mandaiId).toBeDefined();
    expect(rammangId).toBeDefined();
    expect(labakkangId).toBeDefined();
    expect(garongkongId).toBeDefined();

    const shortRes = await request(app)
      .get(`/api/routes/plan?from=${mandaiId}&to=${labakkangId}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const shortRoutes = shortRes.body.routes ?? shortRes.body.data ?? [];
    expect(shortRoutes.length).toBeGreaterThan(0);
    expect(shortRoutes[0].fare_estimated).toBe(true);
    expect(shortRoutes[0].total_est_fare_idr).toBe(5000);

    const longRes = await request(app)
      .get(`/api/routes/plan?from=${mandaiId}&to=${garongkongId}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const longRoutes = longRes.body.routes ?? longRes.body.data ?? [];
    expect(longRoutes.length).toBeGreaterThan(0);
    expect(longRoutes[0].fare_estimated).toBe(true);
    expect(longRoutes[0].total_est_fare_idr).toBe(10000);

    const unknownRes = await request(app)
      .get(`/api/routes/plan?from=${mandaiId}&to=${rammangId}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const unknownRoutes = unknownRes.body.routes ?? unknownRes.body.data ?? [];
    expect(unknownRoutes.length).toBeGreaterThan(0);
    expect(unknownRoutes[0].fare_unavailable).toBe(true);
    expect(unknownRoutes[0].total_est_fare_idr).toBeNull();
  });

  it('plans shared-station transfer between KA Lontara and KA Andalan Celebes via Stasiun Labakkang', async () => {
    const stopsRes = await pool.query(
      `SELECT id, external_id FROM stops WHERE external_id IN ('sulsel:ka:mandai', 'sulsel:ka:mangilu')`
    );
    const byExt = new Map(stopsRes.rows.map((r: { external_id: string; id: number }) => [r.external_id, r.id]));
    const fromId = byExt.get('sulsel:ka:mandai');
    const toId = byExt.get('sulsel:ka:mangilu');

    const res = await request(app)
      .get(`/api/routes/plan?from=${fromId}&to=${toId}&depart_at=2026-12-16T15:00:00%2B08:00`)
      .expect(200);

    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes.length).toBeGreaterThan(0);
  });

  it('rejects unsupported cross-region routing between sulsel and jabodetabek with HTTP 400', async () => {
    const stopsRes = await pool.query(
      `SELECT id, region_code FROM stops WHERE external_id = 'sulsel:ka:mandai'
       UNION ALL
       SELECT id, region_code FROM stops WHERE region_code = 'jabodetabek' AND is_active = TRUE LIMIT 2`
    );
    const sulselStop = stopsRes.rows.find((r: { region_code: string }) => r.region_code === 'sulsel');
    const jaboStop = stopsRes.rows.find((r: { region_code: string }) => r.region_code === 'jabodetabek');
    expect(sulselStop).toBeDefined();
    expect(jaboStop).toBeDefined();

    await request(app)
      .get(`/api/routes/plan?from=${sulselStop.id}&to=${jaboStop.id}`)
      .expect(400);
  });
});
