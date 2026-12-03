import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

describe('Part 5: testDbGuard safety check', () => {
  it('rejects non-test database names and accepts names containing "test"', () => {
    expect(() =>
      assertTestDatabaseUrl('postgres://postgres:postgres@localhost:5432/transit_companion')
    ).toThrow(/must contain "test"/i);
    expect(() =>
      assertTestDatabaseUrl('postgres://postgres:postgres@localhost:5432/production_db')
    ).toThrow(/must contain "test"/i);
    expect(
      assertTestDatabaseUrl('postgres://postgres:postgres@localhost:5432/transit_companion_test')
    ).toBe('transit_companion_test');
  });
});

const rawTestDbUrl = process.env.DATABASE_URL_TEST?.trim();

if (!rawTestDbUrl) {
  console.info(
    '[integration] Skipping PostgreSQL integration tests: DATABASE_URL_TEST is not set.'
  );
}

const describeWithDb = rawTestDbUrl ? describe : describe.skip;

describeWithDb('Part 5: Real PostgreSQL + PostGIS integration tests', () => {
  const TEST_ADMIN_KEY = 'integration-test-admin-key-at-least-24-chars';
  let pool;
  let app;
  let broadcastReportRemoved;
  let defaultDeviceCreationLimiter;
  let bogorStopId;
  let manggaraiStopId;
  let bundaranHiStopId;

  beforeAll(async () => {
    assertTestDatabaseUrl(rawTestDbUrl);
    process.env.DATABASE_URL = rawTestDbUrl;
    process.env.ADMIN_KEY = TEST_ADMIN_KEY;
    process.env.AUTO_HIDE_FLAG_THRESHOLD = '3';

    vi.resetModules();

    const dbMod = await import('../src/config/db.js');
    pool = dbMod.pool;

    const limiterMod = await import('../src/utils/deviceCreationLimiter.js');
    defaultDeviceCreationLimiter = limiterMod.defaultDeviceCreationLimiter;

    const rateMod = await import('../src/middleware/rateLimiters.js');
    const appMod = await import('../src/app.js');

    broadcastReportRemoved = vi.fn();
    app = appMod.createApp({
      broadcastReportRemoved,
      rateLimiters: rateMod.createRateLimiters({
        global: { limit: 10_000 },
        createReport: { limit: 10_000 },
        vote: { limit: 10_000 },
        routePlan: { limit: 10_000 },
        admin: { limit: 10_000 },
      }),
    });

    // Resolve known seeded stop IDs
    const [bgr, mgr, bhi] = await Promise.all([
      pool.query("SELECT id FROM stops WHERE code = 'B26' LIMIT 1"),
      pool.query("SELECT id FROM stops WHERE code = 'B09' LIMIT 1"),
      pool.query(
        "SELECT id FROM stops WHERE mode = 'transjakarta' AND LOWER(name) LIKE '%bundaran hi%' LIMIT 1"
      ),
    ]);
    bogorStopId = Number(bgr.rows[0].id);
    manggaraiStopId = Number(mgr.rows[0].id);
    bundaranHiStopId = Number(bhi.rows[0].id);
  });

  beforeEach(async () => {
    broadcastReportRemoved.mockClear();
    defaultDeviceCreationLimiter.reset();
    await pool.query('DELETE FROM moderation_log');
    await pool.query('DELETE FROM report_votes');
    await pool.query('DELETE FROM reports');
    await pool.query('DELETE FROM devices');
  });

  afterAll(async () => {
    if (pool) {
      await pool.query('DELETE FROM moderation_log');
      await pool.query('DELETE FROM report_votes');
      await pool.query('DELETE FROM reports');
      await pool.query('DELETE FROM devices');
      await pool.end();
    }
  });

  it('creates a report and computes expires_at with make_interval (~60m crowding, ~180m disruption)', async () => {
    const devId = crypto.randomUUID();
    const resCrowd = await request(app)
      .post('/api/reports')
      .set('x-device-id', devId)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai', note: 'antre gerbang' });

    expect(resCrowd.status).toBe(201);
    const createdAt = new Date(resCrowd.body.report.created_at).getTime();
    const expiresAt = new Date(resCrowd.body.report.expires_at).getTime();
    const diffMinutes = (expiresAt - createdAt) / 60_000;
    expect(diffMinutes).toBeGreaterThanOrEqual(59.5);
    expect(diffMinutes).toBeLessThanOrEqual(60.5);

    const resDisrupt = await request(app)
      .post('/api/reports')
      .set('x-device-id', devId)
      .send({ stop_id: bogorStopId, category: 'disruption', severity: 'keterlambatan' });

    expect(resDisrupt.status).toBe(201);
    const dMin =
      (new Date(resDisrupt.body.report.expires_at).getTime() -
        new Date(resDisrupt.body.report.created_at).getTime()) /
      60_000;
    expect(dMin).toBeGreaterThanOrEqual(179.5);
    expect(dMin).toBeLessThanOrEqual(180.5);
  });

  it('enforces one upvote and one flag per device (second attempt returns 409)', async () => {
    const devA = crypto.randomUUID();
    const created = await request(app)
      .post('/api/reports')
      .set('x-device-id', devA)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'lengang' });
    const reportId = created.body.report.id;

    const up1 = await request(app).post(`/api/reports/${reportId}/upvote`).set('x-device-id', devA);
    expect(up1.status).toBe(200);
    expect(up1.body.report.upvote_count).toBe(1);

    const up2 = await request(app).post(`/api/reports/${reportId}/upvote`).set('x-device-id', devA);
    expect(up2.status).toBe(409);

    const fl1 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-device-id', devA);
    expect(fl1.status).toBe(200);
    expect(fl1.body.report.abuse_flag_count).toBe(1);

    const fl2 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-device-id', devA);
    expect(fl2.status).toBe(409);
  });

  it('handles two parallel upvotes from the same device safely (only one succeeds)', async () => {
    const devA = crypto.randomUUID();
    const created = await request(app)
      .post('/api/reports')
      .set('x-device-id', devA)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
    const reportId = created.body.report.id;

    const [r1, r2] = await Promise.all([
      request(app).post(`/api/reports/${reportId}/upvote`).set('x-device-id', devA),
      request(app).post(`/api/reports/${reportId}/upvote`).set('x-device-id', devA),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const dbRow = await pool.query('SELECT upvote_count FROM reports WHERE id = $1', [reportId]);
    expect(dbRow.rows[0].upvote_count).toBe(1);
  });

  it('returns 410 Gone when upvoting or flagging a hidden or expired report', async () => {
    const devA = crypto.randomUUID();
    const created = await request(app)
      .post('/api/reports')
      .set('x-device-id', devA)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
    const reportId = created.body.report.id;

    // Hide via admin -> 410
    await request(app)
      .patch(`/api/reports/${reportId}/hide`)
      .set('x-admin-key', TEST_ADMIN_KEY)
      .send({ is_hidden: true, reason: 'test hide' });

    const upHidden = await request(app)
      .post(`/api/reports/${reportId}/upvote`)
      .set('x-device-id', crypto.randomUUID());
    expect(upHidden.status).toBe(410);

    // Create another report and force it to be expired in DB -> 410
    const created2 = await request(app)
      .post('/api/reports')
      .set('x-device-id', devA)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'penuh_sesak' });
    const expiredId = created2.body.report.id;
    await pool.query(
      "UPDATE reports SET created_at = NOW() - INTERVAL '2 hours', expires_at = NOW() - INTERVAL '1 hour' WHERE id = $1",
      [expiredId]
    );

    const flagExpired = await request(app)
      .post(`/api/reports/${expiredId}/flag`)
      .set('x-device-id', crypto.randomUUID());
    expect(flagExpired.status).toBe(410);
  });

  it('auto-hides on 3 unique flags, writes moderation_log, broadcasts, and does not re-auto-hide after admin unhide', async () => {
    const author = crypto.randomUUID();
    const created = await request(app)
      .post('/api/reports')
      .set('x-device-id', author)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
    const reportId = created.body.report.id;

    // 3 unique devices flag the report
    const f1 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-device-id', crypto.randomUUID());
    expect(f1.status).toBe(200);
    expect(f1.body.auto_hidden).toBe(false);

    const f2 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-device-id', crypto.randomUUID());
    expect(f2.status).toBe(200);
    expect(f2.body.auto_hidden).toBe(false);

    const f3 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-device-id', crypto.randomUUID());
    expect(f3.status).toBe(200);
    expect(f3.body.auto_hidden).toBe(true);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(String(bogorStopId), reportId);

    const dbRep = await pool.query(
      'SELECT is_hidden, hidden_reason, abuse_flag_count FROM reports WHERE id = $1',
      [reportId]
    );
    expect(dbRep.rows[0]).toEqual({
      is_hidden: true,
      hidden_reason: 'auto_flags',
      abuse_flag_count: 3,
    });

    // Admin unhides -> sets admin_reviewed=true and logs unhide
    const unhideRes = await request(app)
      .patch(`/api/reports/${reportId}/hide`)
      .set('x-admin-key', TEST_ADMIN_KEY)
      .send({ is_hidden: false, reason: 'Verified valid report' });
    expect(unhideRes.status).toBe(200);

    // 4th unique device flags -> should NOT re-auto-hide
    broadcastReportRemoved.mockClear();
    const f4 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-device-id', crypto.randomUUID());
    expect(f4.status).toBe(200);
    expect(f4.body.auto_hidden).toBe(false);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();

    // Audit log has auto_hide and unhide
    const logsRes = await request(app)
      .get('/api/reports/admin/log?limit=10')
      .set('x-admin-key', TEST_ADMIN_KEY);
    expect(logsRes.status).toBe(200);
    const actions = logsRes.body.logs.map((l) => `${l.action}:${l.actor}`);
    expect(actions).toContain('auto_hide:system');
    expect(actions).toContain('unhide:admin');
  });

  it('returns PostGIS nearby stops ordered by ascending distance_m', async () => {
    const res = await request(app).get('/api/stops/nearby?lat=-6.175392&lng=106.827153&radius=2000&limit=5');
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThan(1);

    const distances = res.body.stops.map((s) => s.distance_m);
    for (let i = 1; i < distances.length; i++) {
      expect(distances[i]).toBeGreaterThanOrEqual(distances[i - 1]);
    }
  });

  it('plans a KRL-only route and an intermodal KRL+TransJakarta route using seeded data', async () => {
    // 1. KRL-only: Bogor -> Manggarai
    const krlRes = await request(app).get(`/api/routes/plan?from=${bogorStopId}&to=${manggaraiStopId}`);
    expect(krlRes.status).toBe(200);
    expect(krlRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const krlRoute = krlRes.body.routes[0];
    expect(krlRoute.legs.some((l) => l.mode === 'krl')).toBe(true);
    expect(krlRoute.total_est_fare_idr).toBeGreaterThan(0);
    expect(krlRoute.fare_estimated).toBe(false);

    // 2. Intermodal: Bogor -> Bundaran HI
    const multiRes = await request(app).get(`/api/routes/plan?from=${bogorStopId}&to=${bundaranHiStopId}`);
    expect(multiRes.status).toBe(200);
    expect(multiRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const multiRoute = multiRes.body.routes[0];
    expect(multiRoute.legs.some((l) => l.mode === 'krl')).toBe(true);
    expect(multiRoute.legs.some((l) => l.mode === 'transjakarta')).toBe(true);
    expect(multiRoute.legs.some((l) => l.type === 'transfer')).toBe(true);
    expect(multiRoute.total_est_fare_idr).toBeGreaterThan(0);
    expect(multiRoute.fare_estimated).toBe(false);
  });
});
