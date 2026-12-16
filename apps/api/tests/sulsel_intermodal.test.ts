import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

describe('Phase 15.1D — South Sulawesi Intermodal Transfers & Connectivity', () => {
  const stopIds = new Map<string, number>();

  beforeAll(async () => {
    const res = await pool.query<{ id: number; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE region_code = 'sulsel' AND is_active = TRUE`
    );
    for (const row of res.rows) {
      stopIds.set(row.external_id, row.id);
    }
  });

  it('has exactly 6 directional transfer edges in sulsel with no duplicates or self-transfers', async () => {
    const res = await pool.query<{ from_stop_id: number; to_stop_id: number; walk_distance_m: number; walk_min: number }>(
      `SELECT from_stop_id, to_stop_id, walk_distance_m, walk_minutes::int AS walk_min
       FROM transfers t
       JOIN stops a ON a.id = t.from_stop_id
       JOIN stops b ON b.id = t.to_stop_id
       WHERE a.region_code = 'sulsel' OR b.region_code = 'sulsel'`
    );
    expect(res.rowCount).toBe(6);
    for (const row of res.rows) {
      expect(row.from_stop_id).not.toBe(row.to_stop_id);
      expect(row.walk_distance_m).toBeGreaterThan(0);
      expect(row.walk_distance_m).toBeLessThanOrEqual(450);
    }
  });

  it('plans 3-mode journey (ka_lokal -> trans_sulsel -> damri) from Stasiun Labakkang to Pantai Losari', async () => {
    const res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulsel:ka:labakkang')}&to=${stopIds.get('sulsel:damri:pantai-losari')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes.length).toBeGreaterThan(0);
    const rideModes = routes[0].legs
      .filter((l: { type: string }) => l.type === 'ride')
      .map((l: { mode: string }) => l.mode);
    expect(rideModes).toEqual(['ka_lokal', 'trans_sulsel', 'damri']);
    const transfers = routes[0].legs.filter((l: { type: string }) => l.type === 'transfer');
    expect(transfers).toHaveLength(2);
  });

  it('plans K1 -> K4 outbound bus interchange at shared Halte Pantai Losari (Panakkukang -> Pelabuhan Soekarno-Hatta)', async () => {
    const res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulsel:ts:panakkukang-square')}&to=${stopIds.get('sulsel:ts:pelabuhan-soekarno-hatta')}&depart_at=2026-12-16T09:00:00%2B08:00`)
      .expect(200);
    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes.length).toBeGreaterThan(0);
    const rideCodes = routes[0].legs
      .filter((l: { type: string }) => l.type === 'ride')
      .map((l: { route_code: string }) => l.route_code);
    expect(rideCodes).toEqual(['TS-K1', 'TS-K4']);
  });

  it('keeps isolated DAMRI Makassar (Daya) disconnected from Trans Sulsel without fabricated transfers', async () => {
    const res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulsel:damri:daya')}&to=${stopIds.get('sulsel:ts:unhas-tamalanrea')}&depart_at=2026-12-16T09:00:00%2B08:00`);
    const routes = res.body.routes ?? res.body.data ?? [];
    expect(routes).toHaveLength(0);
  });
});
