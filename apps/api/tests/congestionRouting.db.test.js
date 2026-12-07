import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = rawTestDbUrl ? describe : describe.skip;
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

describeWithDb('Congestion-Aware Routing real PostgreSQL DB integration tests', () => {
  let pool;
  let app;
  let tanahAbangId;
  let jatinegaraId;
  let manggaraiId;
  let tempDeviceId = null;
  const createdReportIds = [];

  beforeAll(async () => {
    assertTestDatabaseUrl(rawTestDbUrl);
    process.env.DATABASE_URL = rawTestDbUrl;

    vi.resetModules();

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const rateMod = await import('../src/middleware/rateLimiters.js');
    const appMod = await import('../src/app.js');

    app = appMod.createApp({
      trustProxy: 1,
      rateLimiters: rateMod.createRateLimiters({
        global: { limit: 10_000 },
        createReport: { limit: 10_000 },
        vote: { limit: 10_000 },
        resolve: { limit: 10_000 },
        routePlan: { limit: 10_000 },
        admin: { limit: 10_000 },
      }),
    });

    // Tanah Abang (C10) -> Jatinegara (C15) sits on the Cikarang Loop ring:
    // South arc goes via Manggarai (B09), north arc goes via Duri -> Kampung Bandan -> Pasar Senen.
    const [thb, jng, mgr] = await Promise.all([
      pool.query("SELECT id FROM stops WHERE code = 'C10' AND mode = 'krl' LIMIT 1"),
      pool.query("SELECT id FROM stops WHERE code = 'C15' AND mode = 'krl' LIMIT 1"),
      pool.query("SELECT id FROM stops WHERE code = 'B09' AND mode = 'krl' LIMIT 1"),
    ]);

    tanahAbangId = Number(thb.rows[0].id);
    jatinegaraId = Number(jng.rows[0].id);
    manggaraiId = Number(mgr.rows[0].id);

    // Insert temporary device & active jalur_terganggu report on Manggarai
    const devRes = await pool.query(
      'INSERT INTO devices (fingerprint_hash) VALUES ($1) RETURNING id',
      [`congestion-test-${crypto.randomUUID()}`]
    );
    tempDeviceId = devRes.rows[0].id;

    const repRes = await pool.query(
      `INSERT INTO reports (stop_id, device_id, category, severity, note, expires_at)
       VALUES ($1, $2, 'disruption', 'jalur_terganggu', 'Uji integrasi congestion-aware routing', NOW() + INTERVAL '2 hours')
       RETURNING id`,
      [manggaraiId, tempDeviceId]
    );
    createdReportIds.push(Number(repRes.rows[0].id));
  });

  afterAll(async () => {
    if (pool) {
      if (createdReportIds.length > 0) {
        await pool.query('DELETE FROM reports WHERE id = ANY($1::bigint[])', [createdReportIds]);
      }
      if (tempDeviceId) {
        await pool.query('DELETE FROM devices WHERE id = $1', [tempDeviceId]);
      }
      await pool.end();
    }
  });

  it('keeps baseline route through Manggarai when avoid_disruptions=false and switches to an alternative when avoid_disruptions=true', async () => {
    const baseRes = await request(app)
      .get(`/api/routes/plan?from=${tanahAbangId}&to=${jatinegaraId}&modes=krl&depart_at=${DAYTIME_DEPART}&avoid_disruptions=false`)
      .expect(200);

    expect(baseRes.body.disruption_avoidance).toEqual({
      enabled: false,
      active_disrupted_stops_count: 0,
      avoided_stops: [],
      affected_stops_on_route: [],
    });
    expect(baseRes.body.routes.length).toBeGreaterThan(0);

    const basePrimaryStopIds = baseRes.body.routes[0].legs.flatMap((leg) =>
      (leg.stops || []).map((s) => Number(s.id))
    );
    expect(basePrimaryStopIds).toContain(manggaraiId);

    const avoidRes = await request(app)
      .get(`/api/routes/plan?from=${tanahAbangId}&to=${jatinegaraId}&modes=krl&depart_at=${DAYTIME_DEPART}&avoid_disruptions=true`)
      .expect(200);

    expect(avoidRes.body.disruption_avoidance.enabled).toBe(true);
    expect(avoidRes.body.disruption_avoidance.active_disrupted_stops_count).toBeGreaterThanOrEqual(1);
    expect(
      avoidRes.body.disruption_avoidance.avoided_stops.some((s) => s.stop_id === manggaraiId)
    ).toBe(true);
    expect(
      avoidRes.body.disruption_avoidance.affected_stops_on_route.some((s) => s.stop_id === manggaraiId)
    ).toBe(false);

    const avoidPrimary = avoidRes.body.routes[0];
    const avoidPrimaryStopIds = avoidPrimary.legs.flatMap((leg) =>
      (leg.stops || []).map((s) => Number(s.id))
    );
    expect(avoidPrimaryStopIds).not.toContain(manggaraiId);

    // Ensure total_est_minutes reflects actual leg durations and is not inflated by virtual penalty
    const sumActualMinutes = Math.round(
      avoidPrimary.legs.reduce((sum, leg) => {
        if (leg.type === 'transfer') return sum + (Number(leg.est_minutes) || 0);
        return sum + (Number(leg.est_wait_minutes) || 0) + (Number(leg.est_ride_minutes) || 0);
      }, 0)
    );
    expect(avoidPrimary.total_est_minutes).toBe(sumActualMinutes);
  });

  it('accepts avoid_disruptions=1 as true and rejects invalid boolean values with 400', async () => {
    const resOne = await request(app)
      .get(`/api/routes/plan?from=${tanahAbangId}&to=${jatinegaraId}&modes=krl&depart_at=${DAYTIME_DEPART}&avoid_disruptions=1`)
      .expect(200);

    expect(resOne.body.disruption_avoidance.enabled).toBe(true);
    expect(
      resOne.body.disruption_avoidance.avoided_stops.some((s) => s.stop_id === manggaraiId)
    ).toBe(true);

    const badRes = await request(app)
      .get(`/api/routes/plan?from=${tanahAbangId}&to=${jatinegaraId}&avoid_disruptions=maybe`)
      .expect(400);
    expect(badRes.body.error).toMatch(/avoid_disruptions/i);
  });
});
