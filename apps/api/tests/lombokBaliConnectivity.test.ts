import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();

interface StopRow {
  id: number;
  external_id: string;
}

const stopsByExt = new Map<string, number>();

beforeAll(async () => {
  const { rows } = await pool.query<StopRow>(
    `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
    [[
      'bali:feri:padangbai',
      'lombok:feri:lembar',
      'lombok:damri:bizam',
      'lombok:damri:pool-mataram',
      'lombok:damri:epicentrum',
    ]]
  );
  for (const row of rows) {
    stopsByExt.set(row.external_id, Number(row.id));
  }
});

describe('Phase 15.3 — Lombok & Bali Connectivity', () => {
  it('defers DM-BIZAM routing while preserving searchable stops and honest notice at 09:00 and 23:00 WITA', async () => {
    const fromId = stopsByExt.get('lombok:damri:bizam');
    const toId = stopsByExt.get('lombok:damri:epicentrum');
    expect(fromId).toBeDefined();
    expect(toId).toBeDefined();

    for (const time of ['09:00', '23:00']) {
      const res = await request(app)
        .get('/api/routes/plan')
        .query({
          from: fromId,
          to: toId,
          region: 'lombok',
          depart_at: `2026-12-16T${time}:00+08:00`,
        })
        .expect(200);

      expect(res.body.depart_zone_label).toBe('WITA');
      expect(res.body.routes).toHaveLength(0);
      expect(res.body.next_service_at).toBeNull();
      expect(res.body.service_notice).toMatch(/DAMRI Bandara Lombok/);
    }
  });

  it('routes 24h Bali-Lombok ASDP ferry (Padangbai -> Lembar) overnight in WITA with Rp65.000 fare', async () => {
    const fromId = stopsByExt.get('bali:feri:padangbai');
    const toId = stopsByExt.get('lombok:feri:lembar');
    expect(fromId).toBeDefined();
    expect(toId).toBeDefined();

    const res = await request(app)
      .get('/api/routes/plan')
      .query({
        from: fromId,
        to: toId,
        region: 'bali',
        depart_at: '2026-12-16T23:30:00+08:00',
      })
      .expect(200);

    expect(res.body.depart_zone_label).toBe('WITA');
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);
    const best = res.body.routes[0];
    expect(best.total_est_fare_idr).toBe(65000);
    expect(best.fare_estimated).toBe(true);
    expect(best.legs).toHaveLength(1);
    expect(best.legs[0].mode).toBe('kapal_feri');
    expect(best.legs[0].route_code).toBe('FERI-PL');
  });

  it('returns honest unavailable result for unlinked Lembar -> BIZAM journey without fabricated transfers', async () => {
    const fromId = stopsByExt.get('lombok:feri:lembar');
    const toId = stopsByExt.get('lombok:damri:bizam');

    const res = await request(app)
      .get('/api/routes/plan')
      .query({
        from: fromId,
        to: toId,
        region: 'lombok',
        depart_at: '2026-12-16T10:00:00+08:00',
      })
      .expect(200);

    expect(res.body.routes).toHaveLength(0);
  });
});
