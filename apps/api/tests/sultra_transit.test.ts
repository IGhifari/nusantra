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

  it('exposes sultra region with Asia/Makassar (WITA) timezone, 2 ferry routes, and 4 active ports', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sultra = regions.find((r: { code: string }) => r.code === 'sultra');
    expect(sultra).toBeDefined();
    expect(sultra.name).toBe('Sulawesi Tenggara');
    expect(sultra.island).toBe('Sulawesi');
    expect(sultra.timezone).toBe('Asia/Makassar');
    expect(sultra.status).toBe('active');
    expect(sultra.active_routes_count).toBe(2);
    expect(sultra.active_stops_count).toBe(4);
    expect(sultra.available_modes).toEqual(['kapal_feri']);
  });

  it('plans Torobulu -> Tampo with estimated Rp31,000 foot-passenger fare and Amolengo -> Labuan with fare_unavailable', async () => {
    const trbRes = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sultra:feri:torobulu')}&to=${stopIds.get('sultra:feri:tampo')}&departureTime=08:00`)
      .expect(200);
    const trb = (trbRes.body.routes ?? [])[0];
    expect(trb.total_est_fare_idr).toBe(31000);
    expect(trb.fare_estimated).toBe(true);
    expect(trb.fare_unavailable).toBeFalsy();

    const amlRes = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sultra:feri:amolengo')}&to=${stopIds.get('sultra:feri:labuan')}&departureTime=09:00`)
      .expect(200);
    const aml = (amlRes.body.routes ?? [])[0];
    expect(aml.total_est_fare_idr).toBeNull();
    expect(aml.fare_unavailable).toBe(true);
  });

  it('keeps Torobulu-Tampo and Amolengo-Labuan disconnected and rejects cross-region routing to sulsel with HTTP 400', async () => {
    const discRes = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sultra:feri:torobulu')}&to=${stopIds.get('sultra:feri:labuan')}&departureTime=09:00`);
    expect(discRes.body.routes ?? []).toHaveLength(0);

    const sulselRes = await pool.query<{ id: number }>(
      `SELECT id FROM stops WHERE external_id = 'sulsel:ka:mandai'`
    );
    await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sultra:feri:torobulu')}&to=${sulselRes.rows[0].id}`)
      .expect(400);
  });
});
