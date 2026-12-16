import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { TRANSIT_MODES, MODE_ORDER, TRANSIT_MODE_CATEGORY, isBusMode } from '@transit/shared';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

describe('Phase 15.2C — Central Sulawesi (sulteng) Trans Palu Transit Network', () => {
  const stopIds = new Map<string, number>();

  beforeAll(async () => {
    const res = await pool.query<{ id: number; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE region_code = 'sulteng' AND is_active = TRUE`
    );
    for (const row of res.rows) {
      stopIds.set(row.external_id, row.id);
    }
  });

  it('registers trans_palu as the 31st transit mode classified as bus', () => {
    expect(Object.values(TRANSIT_MODES)).toHaveLength(31);
    expect(MODE_ORDER).toHaveLength(31);
    expect(MODE_ORDER[30]).toBe('trans_palu');
    expect(TRANSIT_MODE_CATEGORY.trans_palu).toBe('bus');
    expect(isBusMode('trans_palu')).toBe(true);
  });

  it('exposes sulteng region with Asia/Makassar (WITA) timezone, 2 routes, and 4 active stops', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sulteng = regions.find((r: { code: string }) => r.code === 'sulteng');
    expect(sulteng).toBeDefined();
    expect(sulteng.name).toBe('Sulawesi Tengah');
    expect(sulteng.island).toBe('Sulawesi');
    expect(sulteng.timezone).toBe('Asia/Makassar');
    expect(sulteng.status).toBe('active');
    expect(sulteng.active_routes_count).toBe(2);
    expect(sulteng.active_stops_count).toBe(4);
    expect(sulteng.available_modes).toEqual(['trans_palu']);
  });

  it('plans direct K4B (Tipo -> Bandara, Rp5,000) and K4A -> K4B interchange (Taman GOR -> Bandara, Rp10,000 non-integrated)', async () => {
    const directRes = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulteng:tp:tipo')}&to=${stopIds.get('sulteng:tp:bandara')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const direct = (directRes.body.routes ?? [])[0];
    expect(direct.total_est_fare_idr).toBe(5000);
    expect(direct.fare_estimated).toBe(false);

    const xferRes = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulteng:tp:taman-gor')}&to=${stopIds.get('sulteng:tp:bandara')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const xfer = (xferRes.body.routes ?? [])[0];
    expect(xfer.legs.filter((l: { type: string }) => l.type === 'ride').map((l: { route_code: string }) => l.route_code)).toEqual(['TP-K4A', 'TP-K4B']);
    expect(xfer.total_est_fare_idr).toBe(10000);
    expect(xfer.fare_estimated).toBe(true);
  });

  it('rejects cross-region routing between sulteng and sulut with HTTP 400', async () => {
    const sulutRes = await pool.query<{ id: number }>(
      `SELECT id FROM stops WHERE external_id = 'sulut:tm:malalayang'`
    );
    await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulteng:tp:tipo')}&to=${sulutRes.rows[0].id}`)
      .expect(400);
  });
});
