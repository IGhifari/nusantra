import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
// Deterministic weekday daytime WIB timestamp so existing daytime route assertions never depend on wall-clock time
const DAYTIME_DEPART = '2026-12-07T08:00:00%2B07:00';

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
  let broadcastStopReport;
  let broadcastReportRemoved;
  let defaultDeviceCreationLimiter;
  let defaultResolveIpDeduper;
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

    const deduperMod = await import('../src/utils/resolveIpDeduper.js');
    defaultResolveIpDeduper = deduperMod.defaultResolveIpDeduper;

    const rateMod = await import('../src/middleware/rateLimiters.js');
    const appMod = await import('../src/app.js');

    broadcastStopReport = vi.fn();
    broadcastReportRemoved = vi.fn();
    app = appMod.createApp({
      broadcastStopReport,
      broadcastReportRemoved,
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
    broadcastStopReport.mockClear();
    broadcastReportRemoved.mockClear();
    defaultDeviceCreationLimiter.reset();
    defaultResolveIpDeduper.reset();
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

    // 3 unique devices from distinct IPs flag the report
    const f1 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-forwarded-for', '10.0.0.1').set('x-device-id', crypto.randomUUID());
    expect(f1.status).toBe(200);
    expect(f1.body.auto_hidden).toBe(false);

    const f2 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-forwarded-for', '10.0.0.2').set('x-device-id', crypto.randomUUID());
    expect(f2.status).toBe(200);
    expect(f2.body.auto_hidden).toBe(false);

    const f3 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-forwarded-for', '10.0.0.3').set('x-device-id', crypto.randomUUID());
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

    // 4th unique device from distinct IP flags -> should NOT re-auto-hide
    broadcastReportRemoved.mockClear();
    const f4 = await request(app).post(`/api/reports/${reportId}/flag`).set('x-forwarded-for', '10.0.0.4').set('x-device-id', crypto.randomUUID());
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
    const krlRes = await request(app).get(`/api/routes/plan?from=${bogorStopId}&to=${manggaraiStopId}&depart_at=${DAYTIME_DEPART}`);
    expect(krlRes.status).toBe(200);
    expect(krlRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const krlRoute = krlRes.body.routes[0];
    expect(krlRoute.legs.some((l) => l.mode === 'krl')).toBe(true);
    expect(krlRoute.total_est_fare_idr).toBeGreaterThan(0);
    expect(krlRoute.fare_estimated).toBe(false);

    // 2. Intermodal: Bogor -> Bundaran HI (with MRT & LRT in scope, fastest uses KRL+MRT and TJ alternative remains available)
    const multiRes = await request(app).get(`/api/routes/plan?from=${bogorStopId}&to=${bundaranHiStopId}&depart_at=${DAYTIME_DEPART}`);
    expect(multiRes.status).toBe(200);
    expect(multiRes.body.routes.length).toBeGreaterThanOrEqual(1);
    const multiRoute = multiRes.body.routes[0];
    expect(multiRoute.legs.some((l) => l.mode === 'krl')).toBe(true);
    expect(multiRoute.legs.some((l) => l.mode !== 'krl' && l.type === 'ride')).toBe(true);
    expect(multiRoute.legs.some((l) => l.type === 'transfer')).toBe(true);
    expect(multiRoute.total_est_fare_idr).toBeGreaterThan(0);
    expect(
      multiRes.body.routes.some((r) => r.legs.some((l) => l.mode === 'transjakarta'))
    ).toBe(true);
  });

  it('validates TransJabodetabek P11 route, unique contiguous sequences, valid Jabodetabek coordinates, routing options, and TJ-REG/TJ-PAGI fares', async () => {
    // 1. Route P11 exists with >= 2 stops per direction and contiguous unique stop_sequence 1..N
    const routeRes = await pool.query(
      "SELECT id, code, name, mode, avg_headway_minutes FROM routes WHERE external_id = 'tj:P11' AND is_active = TRUE"
    );
    expect(routeRes.rowCount).toBe(1);
    expect(routeRes.rows[0].code).toBe('P11');
    expect(routeRes.rows[0].mode).toBe('transjakarta');

    const seqRes = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence, s.id AS stop_id, s.external_id, s.name, s.latitude, s.longitude
       FROM route_stops rs
       JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1
       ORDER BY rs.direction_id, rs.stop_sequence`,
      [routeRes.rows[0].id]
    );

    const byDir = new Map();
    for (const row of seqRes.rows) {
      if (!byDir.has(row.direction_id)) byDir.set(row.direction_id, []);
      byDir.get(row.direction_id).push(row);
    }

    expect(byDir.has(0)).toBe(true);
    expect(byDir.has(1)).toBe(true);
    for (const list of byDir.values()) {
      expect(list.length).toBeGreaterThanOrEqual(2);
      const stopIds = new Set();
      list.forEach((row, idx) => {
        expect(row.stop_sequence).toBe(idx + 1);
        expect(stopIds.has(row.stop_id)).toBe(false);
        stopIds.add(row.stop_id);
        expect(Number.isFinite(Number(row.latitude))).toBe(true);
        expect(Number.isFinite(Number(row.longitude))).toBe(true);
        // Reasonable Jabodetabek bounding box
        expect(Number(row.latitude)).toBeGreaterThanOrEqual(-6.75);
        expect(Number(row.latitude)).toBeLessThanOrEqual(-6.05);
        expect(Number(row.longitude)).toBeGreaterThanOrEqual(106.5);
        expect(Number(row.longitude)).toBeLessThanOrEqual(107.15);
      });
    }

    // 2. Bogor (Stasiun Bogor KRL) -> Blok M returns BOTH a KRL option and a P11 option
    const blokMRes = await pool.query("SELECT id FROM stops WHERE external_id = 'tj:P00017' LIMIT 1");
    const botaniRes = await pool.query("SELECT id FROM stops WHERE external_id = 'tj:B08181P' LIMIT 1");
    const blokMStopId = Number(blokMRes.rows[0].id);
    const botaniStopId = Number(botaniRes.rows[0].id);

    const bogorToBlokM = await request(app).get(`/api/routes/plan?from=${bogorStopId}&to=${blokMStopId}&depart_at=${DAYTIME_DEPART}`);
    expect(bogorToBlokM.status).toBe(200);
    const hasKrlOption = bogorToBlokM.body.routes.some((r) =>
      r.legs.some((l) => l.type === 'ride' && l.mode === 'krl')
    );
    const hasP11Option = bogorToBlokM.body.routes.some((r) =>
      r.legs.some((l) => l.type === 'ride' && l.route_code === 'P11')
    );
    expect(hasKrlOption).toBe(true);
    expect(hasP11Option).toBe(true);

    // Direct Botani Square -> Blok M uses P11 with 0 transfers
    const directP11 = await request(app).get(`/api/routes/plan?from=${botaniStopId}&to=${blokMStopId}&depart_at=${DAYTIME_DEPART}`);
    expect(directP11.status).toBe(200);
    expect(directP11.body.routes[0].legs).toHaveLength(1);
    expect(directP11.body.routes[0].legs[0].route_code).toBe('P11');

    // 3. P11 fare matches TJ-REG (Rp3.500) at 08:00 WIB and TJ-PAGI (Rp2.000) at 06:00 WIB
    const { computeFare } = await import('../src/services/fare.service.js');
    const faresRes = await pool.query('SELECT * FROM fares WHERE is_active = TRUE');
    // 08:00 WIB = 01:00 UTC
    const fare08 = computeFare('transjakarta', 48.8, faresRes.rows, {
      now: new Date('2026-12-03T01:00:00Z'),
    });
    expect(fare08).toEqual({ fareIdr: 3500, estimated: false, ruleCode: 'TJ-REG' });

    // 06:00 WIB = 23:00 UTC previous day
    const fare06 = computeFare('transjakarta', 48.8, faresRes.rows, {
      now: new Date('2026-12-02T23:00:00Z'),
    });
    expect(fare06).toEqual({ fareIdr: 2000, estimated: false, ruleCode: 'TJ-PAGI' });
  });

  it('validates KRL Cikarang Line (Blue Line) routes, sequences, Jabodetabek coords, transfers, integrated KRL fares, and Bogor Line non-regression', async () => {
    // 1. Both Cikarang Line corridors exist with blue color #0084D6
    const routesRes = await pool.query(
      `SELECT id, external_id, code, name, mode, color_hex
       FROM routes
       WHERE external_id IN ('krl:cikarang-line', 'krl:cikarang-line-senen') AND is_active = TRUE
       ORDER BY external_id`
    );
    expect(routesRes.rowCount).toBe(2);
    for (const r of routesRes.rows) {
      expect(r.code).toBe('C');
      expect(r.mode).toBe('krl');
      expect(r.color_hex).toBe('#0084D6');
    }

    // Verify contiguous unique stop_sequence 1..N per route & direction, valid Jabodetabek bbox, no duplicate Manggarai
    const manggaraiCount = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM stops WHERE mode = 'krl' AND LOWER(name) = 'manggarai'"
    );
    expect(manggaraiCount.rows[0].cnt).toBe(1);

    for (const route of routesRes.rows) {
      const seqRes = await pool.query(
        `SELECT rs.direction_id, rs.stop_sequence, rs.distance_from_prev_km,
                s.id AS stop_id, s.code, s.name, s.latitude, s.longitude
         FROM route_stops rs
         JOIN stops s ON s.id = rs.stop_id
         WHERE rs.route_id = $1
         ORDER BY rs.direction_id, rs.stop_sequence`,
        [route.id]
      );

      const byDir = new Map();
      for (const row of seqRes.rows) {
        if (!byDir.has(row.direction_id)) byDir.set(row.direction_id, []);
        byDir.get(row.direction_id).push(row);
      }

      expect(byDir.has(0)).toBe(true);
      expect(byDir.has(1)).toBe(true);

      for (const [, list] of byDir.entries()) {
        expect(list.length).toBeGreaterThanOrEqual(18);
        const seenStops = new Set();
        list.forEach((row, idx) => {
          expect(row.stop_sequence).toBe(idx + 1);
          expect(seenStops.has(row.stop_id)).toBe(false);
          seenStops.add(row.stop_id);
          expect(Number.isFinite(Number(row.latitude))).toBe(true);
          expect(Number.isFinite(Number(row.longitude))).toBe(true);
          expect(Number(row.latitude)).toBeGreaterThanOrEqual(-6.75);
          expect(Number(row.latitude)).toBeLessThanOrEqual(-6.05);
          expect(Number(row.longitude)).toBeGreaterThanOrEqual(106.5);
          expect(Number(row.longitude)).toBeLessThanOrEqual(107.2);
          if (idx === 0) {
            expect(Number(row.distance_from_prev_km)).toBe(0);
          } else {
            expect(Number(row.distance_from_prev_km)).toBeGreaterThan(0);
          }
        });
      }

      // Pasar Senen (C04) stops counterclockwise (dir 0) and is pass-through clockwise (dir 1)
      if (route.external_id === 'krl:cikarang-line-senen') {
        expect(byDir.get(0).some((s) => s.code === 'C04')).toBe(true);
        expect(byDir.get(1).some((s) => s.code === 'C04')).toBe(false);
      }
    }

    // Resolve station IDs for routing assertions
    const stopMap = new Map();
    const stopRows = await pool.query(
      "SELECT id, code FROM stops WHERE mode = 'krl' AND code IN ('B01','B05','B09','B11','B21','B26','C10','C21','C26')"
    );
    for (const s of stopRows.rows) stopMap.set(s.code, Number(s.id));

    // 2. Bekasi -> Manggarai: direct 1-leg KRL C (#0084D6), Rp3.000, fare_estimated=true
    const bksMgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('C21')}&to=${stopMap.get('B09')}&depart_at=${DAYTIME_DEPART}`);
    expect(bksMgr.status).toBe(200);
    const bksMgrBest = bksMgr.body.routes[0];
    expect(bksMgrBest.legs).toHaveLength(1);
    expect(bksMgrBest.legs[0].route_code).toBe('C');
    expect(bksMgrBest.legs[0].color_hex).toBe('#0084D6');
    expect(bksMgrBest.transfer_count).toBe(0);
    expect(bksMgrBest.total_est_fare_idr).toBe(3000);
    expect(bksMgrBest.fare_estimated).toBe(true);

    // 3. Cikarang -> Tanah Abang: direct 1-leg KRL C via Manggarai, Rp5.000, fare_estimated=true
    const ckrThb = await request(app).get(`/api/routes/plan?from=${stopMap.get('C26')}&to=${stopMap.get('C10')}&depart_at=${DAYTIME_DEPART}`);
    expect(ckrThb.status).toBe(200);
    const ckrThbBest = ckrThb.body.routes[0];
    expect(ckrThbBest.legs).toHaveLength(1);
    expect(ckrThbBest.legs[0].route_code).toBe('C');
    expect(ckrThbBest.transfer_count).toBe(0);
    expect(ckrThbBest.total_est_fare_idr).toBe(5000);
    expect(ckrThbBest.fare_estimated).toBe(true);

    // 4. Bogor -> Bekasi: 2-leg KRL (Bogor B -> Manggarai -> Cikarang C), transfer_count=1, integrated fare Rp7.000 (no double Rp3.000)
    const bgrBks = await request(app).get(`/api/routes/plan?from=${stopMap.get('B26')}&to=${stopMap.get('C21')}&depart_at=${DAYTIME_DEPART}`);
    expect(bgrBks.status).toBe(200);
    const bgrBksBest = bgrBks.body.routes[0];
    expect(bgrBksBest.legs).toHaveLength(2);
    expect(bgrBksBest.legs[0].route_code).toBe('B');
    expect(bgrBksBest.legs[0].to_stop.code).toBe('B09');
    expect(bgrBksBest.legs[1].route_code).toBe('C');
    expect(bgrBksBest.legs[1].from_stop.code).toBe('B09');
    expect(bgrBksBest.transfer_count).toBe(1);
    expect(bgrBksBest.total_est_fare_idr).toBe(7000);
    expect(bgrBksBest.fare_estimated).toBe(true);

    // 5. Existing Bogor Line routes are UNCHANGED (exact baseline comparison)
    const baselines = [
      { from: 'B01', to: 'B26', min: 74, fare: 6000, km: 54.1 },
      { from: 'B26', to: 'B09', min: 53, fare: 5000, km: 44.4 },
      { from: 'B21', to: 'B05', min: 50, fare: 4000, km: 27.9 },
      { from: 'B26', to: 'B11', min: 47, fare: 5000, km: 40.5 },
    ];
    for (const b of baselines) {
      const res = await request(app).get(`/api/routes/plan?from=${stopMap.get(b.from)}&to=${stopMap.get(b.to)}&depart_at=${DAYTIME_DEPART}`);
      expect(res.status).toBe(200);
      const best = res.body.routes[0];
      expect(best.legs).toHaveLength(1);
      expect(best.legs[0].route_code).toBe('B');
      expect(best.total_est_minutes).toBe(b.min);
      expect(best.total_est_fare_idr).toBe(b.fare);
      expect(best.total_distance_km).toBe(b.km);
      expect(best.transfer_count).toBe(0);
      expect(best.fare_estimated).toBe(false);
    }
  });

  it('validates KRL Rangkasbitung Line (Green Line) route, sequences, Jatake station, integrated multi-line KRL fares, and Bogor/Cikarang non-regression', async () => {
    // 1. Route exists with code R and green color #15803D
    const routeRes = await pool.query(
      "SELECT id, external_id, code, name, mode, color_hex FROM routes WHERE external_id = 'krl:rangkasbitung-line' AND is_active = TRUE"
    );
    expect(routeRes.rowCount).toBe(1);
    expect(routeRes.rows[0].code).toBe('R');
    expect(routeRes.rows[0].mode).toBe('krl');
    expect(routeRes.rows[0].color_hex).toBe('#15803D');

    // No duplicate Tanah Abang
    const thbCount = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM stops WHERE mode = 'krl' AND LOWER(name) = 'tanah abang'"
    );
    expect(thbCount.rows[0].cnt).toBe(1);

    // Contiguous unique sequences 1..20 per direction + Jabodetabek-Banten bbox + Jatake between Cicayur and Parung Panjang
    const seqRes = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence, rs.distance_from_prev_km,
              s.id AS stop_id, s.code, s.name, s.latitude, s.longitude
       FROM route_stops rs
       JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1
       ORDER BY rs.direction_id, rs.stop_sequence`,
      [routeRes.rows[0].id]
    );
    const byDir = new Map();
    for (const row of seqRes.rows) {
      if (!byDir.has(row.direction_id)) byDir.set(row.direction_id, []);
      byDir.get(row.direction_id).push(row);
    }
    expect(byDir.get(0)).toHaveLength(20);
    expect(byDir.get(1)).toHaveLength(20);

    for (const [, list] of byDir.entries()) {
      const seen = new Set();
      list.forEach((row, idx) => {
        expect(row.stop_sequence).toBe(idx + 1);
        expect(seen.has(row.stop_id)).toBe(false);
        seen.add(row.stop_id);
        expect(Number.isFinite(Number(row.latitude))).toBe(true);
        expect(Number.isFinite(Number(row.longitude))).toBe(true);
        expect(Number(row.latitude)).toBeGreaterThanOrEqual(-6.75);
        expect(Number(row.latitude)).toBeLessThanOrEqual(-6.05);
        expect(Number(row.longitude)).toBeGreaterThanOrEqual(106.2);
        expect(Number(row.longitude)).toBeLessThanOrEqual(107.2);
        if (idx === 0) expect(Number(row.distance_from_prev_km)).toBe(0);
        else expect(Number(row.distance_from_prev_km)).toBeGreaterThan(0);
      });
    }

    const dir0Codes = byDir.get(0).map((s) => s.code);
    expect(dir0Codes.indexOf('R11')).toBe(dir0Codes.indexOf('R10') + 1);
    expect(dir0Codes.indexOf('R12')).toBe(dir0Codes.indexOf('R11') + 1);

    // Resolve station IDs
    const stopMap = new Map();
    const stopRows = await pool.query(
      "SELECT id, code FROM stops WHERE mode = 'krl' AND code IN ('B01','B09','B26','C10','C21','R03','R08','R11','R22')"
    );
    for (const s of stopRows.rows) stopMap.set(s.code, Number(s.id));

    // 2. Serpong -> Tanah Abang: direct 1-leg KRL R (#15803D), Rp3.000, fare_estimated=true
    const srpThb = await request(app).get(`/api/routes/plan?from=${stopMap.get('R08')}&to=${stopMap.get('C10')}&depart_at=${DAYTIME_DEPART}`);
    expect(srpThb.status).toBe(200);
    const srpThbBest = srpThb.body.routes[0];
    expect(srpThbBest.legs).toHaveLength(1);
    expect(srpThbBest.legs[0].route_code).toBe('R');
    expect(srpThbBest.legs[0].color_hex).toBe('#15803D');
    expect(srpThbBest.transfer_count).toBe(0);
    expect(srpThbBest.total_est_fare_idr).toBe(3000);
    expect(srpThbBest.fare_estimated).toBe(true);

    // 3. Rangkasbitung -> Tanah Abang: direct 1-leg KRL R, Rp8.000, fare_estimated=true
    const rkThb = await request(app).get(`/api/routes/plan?from=${stopMap.get('R22')}&to=${stopMap.get('C10')}&depart_at=${DAYTIME_DEPART}`);
    expect(rkThb.status).toBe(200);
    const rkThbBest = rkThb.body.routes[0];
    expect(rkThbBest.legs).toHaveLength(1);
    expect(rkThbBest.legs[0].route_code).toBe('R');
    expect(rkThbBest.transfer_count).toBe(0);
    expect(rkThbBest.total_est_fare_idr).toBe(8000);
    expect(rkThbBest.fare_estimated).toBe(true);

    // 4. Serpong -> Manggarai: 2-leg KRL (R -> Tanah Abang -> C -> Manggarai), transfer_count=1, integrated Rp4.000
    const srpMgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('R08')}&to=${stopMap.get('B09')}&depart_at=${DAYTIME_DEPART}`);
    expect(srpMgr.status).toBe(200);
    const srpMgrBest = srpMgr.body.routes[0];
    expect(srpMgrBest.legs).toHaveLength(2);
    expect(srpMgrBest.legs[0].route_code).toBe('R');
    expect(srpMgrBest.legs[0].to_stop.code).toBe('C10');
    expect(srpMgrBest.legs[1].route_code).toBe('C');
    expect(srpMgrBest.legs[1].from_stop.code).toBe('C10');
    expect(srpMgrBest.transfer_count).toBe(1);
    expect(srpMgrBest.total_est_fare_idr).toBe(4000);
    expect(srpMgrBest.fare_estimated).toBe(true);

    // 5. Serpong -> Bogor: 3-leg KRL (R -> C -> B), transfer_count=2, integrated Rp8.000
    const srpBgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('R08')}&to=${stopMap.get('B26')}&depart_at=${DAYTIME_DEPART}`);
    expect(srpBgr.status).toBe(200);
    const srpBgrBest = srpBgr.body.routes[0];
    expect(srpBgrBest.legs.map((l) => l.route_code)).toEqual(['R', 'C', 'B']);
    expect(srpBgrBest.transfer_count).toBe(2);
    expect(srpBgrBest.total_est_fare_idr).toBe(8000);
    expect(srpBgrBest.fare_estimated).toBe(true);
  });

  it('validates KRL Tangerang Line (Brown Line) route, sequences, Duri reuse, integrated multi-line KRL fares, and non-regression', async () => {
    // 1. Route exists with code T and brown color #964B00
    const routeRes = await pool.query(
      "SELECT id, external_id, code, name, mode, color_hex FROM routes WHERE external_id = 'krl:tangerang-line' AND is_active = TRUE"
    );
    expect(routeRes.rowCount).toBe(1);
    expect(routeRes.rows[0].code).toBe('T');
    expect(routeRes.rows[0].mode).toBe('krl');
    expect(routeRes.rows[0].color_hex).toBe('#964B00');

    // No duplicate Duri
    const duriCount = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM stops WHERE mode = 'krl' AND LOWER(name) = 'duri'"
    );
    expect(duriCount.rows[0].cnt).toBe(1);

    // Contiguous unique sequences 1..11 per direction + Jabodetabek-Banten bbox
    const seqRes = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence, rs.distance_from_prev_km,
              s.id AS stop_id, s.code, s.name, s.latitude, s.longitude
       FROM route_stops rs
       JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1
       ORDER BY rs.direction_id, rs.stop_sequence`,
      [routeRes.rows[0].id]
    );
    const byDir = new Map();
    for (const row of seqRes.rows) {
      if (!byDir.has(row.direction_id)) byDir.set(row.direction_id, []);
      byDir.get(row.direction_id).push(row);
    }
    expect(byDir.get(0)).toHaveLength(11);
    expect(byDir.get(1)).toHaveLength(11);

    for (const [, list] of byDir.entries()) {
      const seen = new Set();
      list.forEach((row, idx) => {
        expect(row.stop_sequence).toBe(idx + 1);
        expect(seen.has(row.stop_id)).toBe(false);
        seen.add(row.stop_id);
        expect(Number.isFinite(Number(row.latitude))).toBe(true);
        expect(Number.isFinite(Number(row.longitude))).toBe(true);
        expect(Number(row.latitude)).toBeGreaterThanOrEqual(-6.35);
        expect(Number(row.latitude)).toBeLessThanOrEqual(-6.05);
        expect(Number(row.longitude)).toBeGreaterThanOrEqual(106.55);
        expect(Number(row.longitude)).toBeLessThanOrEqual(106.90);
        if (idx === 0) expect(Number(row.distance_from_prev_km)).toBe(0);
        else expect(Number(row.distance_from_prev_km)).toBeGreaterThan(0);
      });
    }

    const stopMap = new Map();
    const stopRows = await pool.query(
      "SELECT id, code FROM stops WHERE mode = 'krl' AND code IN ('B09','B26','C09','R08','T11')"
    );
    for (const s of stopRows.rows) stopMap.set(s.code, Number(s.id));

    // 2. Tangerang -> Duri: direct 1-leg KRL T (#964B00), Rp3.000, fare_estimated=true
    const tngDu = await request(app).get(`/api/routes/plan?from=${stopMap.get('T11')}&to=${stopMap.get('C09')}&depart_at=${DAYTIME_DEPART}`);
    expect(tngDu.status).toBe(200);
    const tngDuBest = tngDu.body.routes[0];
    expect(tngDuBest.legs).toHaveLength(1);
    expect(tngDuBest.legs[0].route_code).toBe('T');
    expect(tngDuBest.legs[0].color_hex).toBe('#964B00');
    expect(tngDuBest.transfer_count).toBe(0);
    expect(tngDuBest.total_est_fare_idr).toBe(3000);
    expect(tngDuBest.fare_estimated).toBe(true);

    // 3. Tangerang -> Manggarai: 2-leg KRL (T -> Duri -> C -> Manggarai), transfer_count=1, integrated Rp4.000
    const tngMgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('T11')}&to=${stopMap.get('B09')}&depart_at=${DAYTIME_DEPART}`);
    expect(tngMgr.status).toBe(200);
    const tngMgrBest = tngMgr.body.routes[0];
    expect(tngMgrBest.legs).toHaveLength(2);
    expect(tngMgrBest.legs[0].route_code).toBe('T');
    expect(tngMgrBest.legs[0].to_stop.code).toBe('C09');
    expect(tngMgrBest.legs[1].route_code).toBe('C');
    expect(tngMgrBest.legs[1].from_stop.code).toBe('C09');
    expect(tngMgrBest.transfer_count).toBe(1);
    expect(tngMgrBest.total_est_fare_idr).toBe(4000);
    expect(tngMgrBest.fare_estimated).toBe(true);

    // 4. Tangerang -> Serpong: 3-leg KRL (T -> C -> R via Duri & Tanah Abang), transfer_count=2, integrated Rp6.000
    const tngSrp = await request(app).get(`/api/routes/plan?from=${stopMap.get('T11')}&to=${stopMap.get('R08')}&depart_at=${DAYTIME_DEPART}`);
    expect(tngSrp.status).toBe(200);
    const tngSrpBest = tngSrp.body.routes[0];
    expect(tngSrpBest.legs.map((l) => l.route_code)).toEqual(['T', 'C', 'R']);
    expect(tngSrpBest.transfer_count).toBe(2);
    expect(tngSrpBest.total_est_fare_idr).toBe(6000);
    expect(tngSrpBest.fare_estimated).toBe(true);
  });

  it('validates KRL Bogor Line Nambo branch (Red Line), sequences, Pondok Rajeg/Cibinong/Nambo, integrated KRL fares, and non-regression', async () => {
    // 1. Route exists with code B, red color #D62828, and Gapeka 2026 headway 60 min
    const routeRes = await pool.query(
      "SELECT id, external_id, code, name, mode, color_hex, avg_headway_minutes FROM routes WHERE external_id = 'krl:bogor-line-nambo' AND is_active = TRUE"
    );
    expect(routeRes.rowCount).toBe(1);
    expect(routeRes.rows[0].code).toBe('B');
    expect(routeRes.rows[0].mode).toBe('krl');
    expect(routeRes.rows[0].color_hex).toBe('#D62828');
    expect(Number(routeRes.rows[0].avg_headway_minutes)).toBe(60);

    // No duplicate Citayam
    const citayamCount = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM stops WHERE mode = 'krl' AND LOWER(name) = 'citayam'"
    );
    expect(citayamCount.rows[0].cnt).toBe(1);

    // Contiguous unique sequences 1..24 per direction + Jabodetabek bbox + branch order B22 -> B23N -> B24N -> B26N
    const seqRes = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence, rs.distance_from_prev_km,
              s.id AS stop_id, s.code, s.name, s.latitude, s.longitude
       FROM route_stops rs
       JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1
       ORDER BY rs.direction_id, rs.stop_sequence`,
      [routeRes.rows[0].id]
    );
    const byDir = new Map();
    for (const row of seqRes.rows) {
      if (!byDir.has(row.direction_id)) byDir.set(row.direction_id, []);
      byDir.get(row.direction_id).push(row);
    }
    expect(byDir.get(0)).toHaveLength(24);
    expect(byDir.get(1)).toHaveLength(24);

    for (const [, list] of byDir.entries()) {
      const seen = new Set();
      list.forEach((row, idx) => {
        expect(row.stop_sequence).toBe(idx + 1);
        expect(seen.has(row.stop_id)).toBe(false);
        seen.add(row.stop_id);
        expect(Number.isFinite(Number(row.latitude))).toBe(true);
        expect(Number.isFinite(Number(row.longitude))).toBe(true);
        expect(Number(row.latitude)).toBeGreaterThanOrEqual(-6.75);
        expect(Number(row.latitude)).toBeLessThanOrEqual(-6.05);
        expect(Number(row.longitude)).toBeGreaterThanOrEqual(106.50);
        expect(Number(row.longitude)).toBeLessThanOrEqual(107.15);
        if (idx === 0) expect(Number(row.distance_from_prev_km)).toBe(0);
        else expect(Number(row.distance_from_prev_km)).toBeGreaterThan(0);
      });
    }

    const dir0Tail = byDir.get(0).slice(-4).map((s) => s.code);
    expect(dir0Tail).toEqual(['B22', 'B23N', 'B24N', 'B26N']);

    const stopMap = new Map();
    const stopRows = await pool.query(
      "SELECT id, code FROM stops WHERE mode = 'krl' AND code IN ('B01','B09','B22','B26','B23N','B24N','B26N','C21')"
    );
    for (const s of stopRows.rows) stopMap.set(s.code, Number(s.id));

    // 2. Nambo -> Jakarta Kota: direct 1-leg KRL B (#D62828), Rp6.000, fare_estimated=true
    const nmoJak = await request(app).get(`/api/routes/plan?from=${stopMap.get('B26N')}&to=${stopMap.get('B01')}&depart_at=${DAYTIME_DEPART}`);
    expect(nmoJak.status).toBe(200);
    const nmoJakBest = nmoJak.body.routes[0];
    expect(nmoJakBest.legs).toHaveLength(1);
    expect(nmoJakBest.legs[0].route_code).toBe('B');
    expect(nmoJakBest.legs[0].color_hex).toBe('#D62828');
    expect(nmoJakBest.transfer_count).toBe(0);
    expect(nmoJakBest.total_est_fare_idr).toBe(6000);
    expect(nmoJakBest.fare_estimated).toBe(true);

    // 3. Cibinong -> Manggarai: direct 1-leg KRL B, Rp4.000, fare_estimated=true
    const cbnMgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('B24N')}&to=${stopMap.get('B09')}&depart_at=${DAYTIME_DEPART}`);
    expect(cbnMgr.status).toBe(200);
    const cbnMgrBest = cbnMgr.body.routes[0];
    expect(cbnMgrBest.legs).toHaveLength(1);
    expect(cbnMgrBest.legs[0].route_code).toBe('B');
    expect(cbnMgrBest.transfer_count).toBe(0);
    expect(cbnMgrBest.total_est_fare_idr).toBe(4000);
    expect(cbnMgrBest.fare_estimated).toBe(true);

    // 4. Nambo -> Bogor: 2-leg KRL via Citayam, transfer_count=1, integrated Rp4.000
    const nmoBgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('B26N')}&to=${stopMap.get('B26')}&depart_at=${DAYTIME_DEPART}`);
    expect(nmoBgr.status).toBe(200);
    const nmoBgrBest = nmoBgr.body.routes[0];
    expect(nmoBgrBest.legs).toHaveLength(2);
    expect(nmoBgrBest.legs[0].to_stop.code).toBe('B22');
    expect(nmoBgrBest.legs[1].from_stop.code).toBe('B22');
    expect(nmoBgrBest.transfer_count).toBe(1);
    expect(nmoBgrBest.total_est_fare_idr).toBe(4000);
    expect(nmoBgrBest.fare_estimated).toBe(true);

    // 5. Nambo -> Bekasi: 2-leg KRL (B Nambo -> Manggarai -> C Bekasi), transfer_count=1, integrated Rp7.000
    const nmoBks = await request(app).get(`/api/routes/plan?from=${stopMap.get('B26N')}&to=${stopMap.get('C21')}&depart_at=${DAYTIME_DEPART}`);
    expect(nmoBks.status).toBe(200);
    const nmoBksBest = nmoBks.body.routes[0];
    expect(nmoBksBest.legs.map((l) => l.route_code)).toEqual(['B', 'C']);
    expect(nmoBksBest.transfer_count).toBe(1);
    expect(nmoBksBest.total_est_fare_idr).toBe(7000);
    expect(nmoBksBest.fare_estimated).toBe(true);
  });

  it('validates Pink Line (Tanjung Priok + one-way JIS) and KA Bandara Basoetta routes, separate airport fares, and city KRL non-regression', async () => {
    // 1. Both routes exist with expected codes and colors
    const routesRes = await pool.query(
      `SELECT id, external_id, code, name, mode, color_hex
       FROM routes
       WHERE external_id IN ('krl:tanjung-priok-line', 'krl:basoetta') AND is_active = TRUE
       ORDER BY external_id`
    );
    expect(routesRes.rowCount).toBe(2);
    const byExt = new Map(routesRes.rows.map((r) => [r.external_id, r]));
    expect(byExt.get('krl:tanjung-priok-line').code).toBe('TP');
    expect(byExt.get('krl:tanjung-priok-line').color_hex).toBe('#DB2777');
    expect(byExt.get('krl:basoetta').code).toBe('A');
    expect(byExt.get('krl:basoetta').color_hex).toBe('#2D2A70');

    // Verify Pink Line sequences (dir 0 = 4 stops passing JIS, dir 1 = 5 stops stopping at JIS)
    const pinkSeq = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence, s.code, s.latitude, s.longitude
       FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1
       ORDER BY rs.direction_id, rs.stop_sequence`,
      [byExt.get('krl:tanjung-priok-line').id]
    );
    const pink0 = pinkSeq.rows.filter((r) => r.direction_id === 0);
    const pink1 = pinkSeq.rows.filter((r) => r.direction_id === 1);
    expect(pink0.map((r) => r.code)).toEqual(['B01', 'C07', 'TP03', 'TP05']);
    expect(pink1.map((r) => r.code)).toEqual(['TP05', 'TP04', 'TP03', 'C07', 'B01']);

    // Verify KA Bandara sequences (6 stops each direction, 48 min total ride)
    const airSeq = await pool.query(
      `SELECT rs.direction_id, rs.stop_sequence, rs.est_minutes_from_prev, s.code, s.latitude, s.longitude
       FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
       WHERE rs.route_id = $1
       ORDER BY rs.direction_id, rs.stop_sequence`,
      [byExt.get('krl:basoetta').id]
    );
    const air0 = airSeq.rows.filter((r) => r.direction_id === 0);
    const air1 = airSeq.rows.filter((r) => r.direction_id === 1);
    expect(air0.map((r) => r.code)).toEqual(['B09', 'C11', 'C09', 'T06', 'T09', 'A05']);
    expect(air1.map((r) => r.code)).toEqual(['A05', 'T09', 'T06', 'C09', 'C11', 'B09']);
    expect(air0.reduce((sum, r) => sum + Number(r.est_minutes_from_prev), 0)).toBe(48);
    expect(air1.reduce((sum, r) => sum + Number(r.est_minutes_from_prev), 0)).toBe(48);

    // Resolve station IDs
    const stopMap = new Map();
    const stopRows = await pool.query(
      "SELECT id, code FROM stops WHERE mode = 'krl' AND code IN ('B01','B09','B26','C09','T09','TP04','TP05','A05')"
    );
    for (const s of stopRows.rows) stopMap.set(s.code, Number(s.id));

    // 2. Jakarta Kota -> Tanjung Priok: direct 1-leg Pink Line TP, Rp3.000
    const jakTpk = await request(app).get(`/api/routes/plan?from=${stopMap.get('B01')}&to=${stopMap.get('TP05')}&depart_at=${DAYTIME_DEPART}`);
    expect(jakTpk.status).toBe(200);
    const jakTpkBest = jakTpk.body.routes[0];
    expect(jakTpkBest.legs).toHaveLength(1);
    expect(jakTpkBest.legs[0].route_code).toBe('TP');
    expect(jakTpkBest.legs[0].color_hex).toBe('#DB2777');
    expect(jakTpkBest.total_est_fare_idr).toBe(3000);
    expect(jakTpkBest.fare_estimated).toBe(true);

    // 3. JIS (TP04) -> Jakarta Kota: direct 1-leg westbound Pink Line TP, Rp3.000
    const jisJak = await request(app).get(`/api/routes/plan?from=${stopMap.get('TP04')}&to=${stopMap.get('B01')}&depart_at=${DAYTIME_DEPART}`);
    expect(jisJak.status).toBe(200);
    expect(jisJak.body.routes[0].legs).toHaveLength(1);
    expect(jisJak.body.routes[0].legs[0].route_code).toBe('TP');
    expect(jisJak.body.routes[0].total_est_fare_idr).toBe(3000);

    // 4. Manggarai -> Bandara SHIA: direct 1-leg KA Bandara (A), 63 min, Rp70.000, fare_estimated=true
    const mgrAir = await request(app).get(`/api/routes/plan?from=${stopMap.get('B09')}&to=${stopMap.get('A05')}&depart_at=${DAYTIME_DEPART}`);
    expect(mgrAir.status).toBe(200);
    const mgrAirBest = mgrAir.body.routes[0];
    expect(mgrAirBest.legs).toHaveLength(1);
    expect(mgrAirBest.legs[0].route_code).toBe('A');
    expect(mgrAirBest.legs[0].color_hex).toBe('#2D2A70');
    expect(mgrAirBest.total_est_minutes).toBe(63);
    expect(mgrAirBest.total_est_fare_idr).toBe(70000);
    expect(mgrAirBest.fare_estimated).toBe(true);

    // 5. Batu Ceper -> Bandara SHIA: partial airport fare Rp35.000
    const bprAir = await request(app).get(`/api/routes/plan?from=${stopMap.get('T09')}&to=${stopMap.get('A05')}&depart_at=${DAYTIME_DEPART}`);
    expect(bprAir.status).toBe(200);
    expect(bprAir.body.routes[0].legs).toHaveLength(1);
    expect(bprAir.body.routes[0].total_est_fare_idr).toBe(35000);

    // 6. Bogor -> Bandara SHIA: KRL B (Rp5.000) + KA Bandara A (Rp70.000) = Rp75.000 (separate non-integrated fare)
    const bgrAir = await request(app).get(`/api/routes/plan?from=${stopMap.get('B26')}&to=${stopMap.get('A05')}&depart_at=${DAYTIME_DEPART}`);
    expect(bgrAir.status).toBe(200);
    const bgrAirBest = bgrAir.body.routes[0];
    expect(bgrAirBest.legs.map((l) => l.route_code)).toEqual(['B', 'A']);
    expect(bgrAirBest.transfer_count).toBe(1);
    expect(bgrAirBest.total_est_fare_idr).toBe(75000);

    // 7. Non-regression: Manggarai -> Duri still prefers Cikarang Line C (Rp3.000), not KA Bandara
    const mgrDu = await request(app).get(`/api/routes/plan?from=${stopMap.get('B09')}&to=${stopMap.get('C09')}&depart_at=${DAYTIME_DEPART}`);
    expect(mgrDu.status).toBe(200);
    expect(mgrDu.body.routes[0].legs[0].route_code).toBe('C');
    expect(mgrDu.body.routes[0].total_est_fare_idr).toBe(3000);
  });

  it('validates MRT Jakarta, LRT Jabodebek (Cibubur & Bekasi), and LRT Jakarta routes, mode filters, fares, and intermodal transfers', async () => {
    // 1. Mode filter API supports mrt (13) and lrt (27)
    const mrtStopsRes = await request(app).get('/api/stops?mode=mrt&limit=100');
    expect(mrtStopsRes.status).toBe(200);
    expect(mrtStopsRes.body.count).toBe(13);

    const lrtStopsRes = await request(app).get('/api/stops?mode=lrt&limit=100');
    expect(lrtStopsRes.status).toBe(200);
    expect(lrtStopsRes.body.count).toBe(27);

    // 2. All 4 routes exist with expected codes, colors, and station counts per direction
    const routesRes = await pool.query(
      `SELECT id, external_id, code, mode, color_hex
       FROM routes
       WHERE external_id IN ('mrt:north-south', 'lrt:jabodebek-cibubur', 'lrt:jabodebek-bekasi', 'lrt:jakarta-line')
         AND is_active = TRUE`
    );
    expect(routesRes.rowCount).toBe(4);
    const byExt = new Map(routesRes.rows.map((r) => [r.external_id, r]));
    expect(byExt.get('mrt:north-south').color_hex).toBe('#0D9488');
    expect(byExt.get('lrt:jabodebek-cibubur').color_hex).toBe('#EA580C');
    expect(byExt.get('lrt:jabodebek-bekasi').color_hex).toBe('#7C3AED');
    expect(byExt.get('lrt:jakarta-line').color_hex).toBe('#D97706');

    const expectedCounts = {
      'mrt:north-south': 13,
      'lrt:jabodebek-cibubur': 12,
      'lrt:jabodebek-bekasi': 14,
      'lrt:jakarta-line': 6,
    };
    for (const [extId, count] of Object.entries(expectedCounts)) {
      const seqRes = await pool.query(
        `SELECT rs.direction_id, rs.stop_sequence, s.id AS stop_id, s.latitude, s.longitude
         FROM route_stops rs JOIN stops s ON s.id = rs.stop_id
         WHERE rs.route_id = $1
         ORDER BY rs.direction_id, rs.stop_sequence`,
        [byExt.get(extId).id]
      );
      for (const dir of [0, 1]) {
        const list = seqRes.rows.filter((r) => r.direction_id === dir);
        expect(list).toHaveLength(count);
        const seen = new Set();
        list.forEach((row, idx) => {
          expect(row.stop_sequence).toBe(idx + 1);
          expect(seen.has(row.stop_id)).toBe(false);
          seen.add(row.stop_id);
          expect(Number(row.latitude)).toBeGreaterThanOrEqual(-6.50);
          expect(Number(row.latitude)).toBeLessThanOrEqual(-6.05);
          expect(Number(row.longitude)).toBeGreaterThanOrEqual(106.50);
          expect(Number(row.longitude)).toBeLessThanOrEqual(107.15);
        });
      }
    }

    const stopMap = new Map();
    const stopRows = await pool.query(
      "SELECT id, code FROM stops WHERE code IN ('M01','M06','M12','M13','JB01','JB08','CB12','BK14','LJ01','LJ06','LJ11','B09','B26')"
    );
    for (const s of stopRows.rows) stopMap.set(s.code, Number(s.id));

    // 3. MRT Lebak Bulus -> Bundaran HI: direct 1-leg MRT (#0D9488), exact Pergub fare Rp14.000, fare_estimated=false
    const mrtRes = await request(app).get(`/api/routes/plan?from=${stopMap.get('M01')}&to=${stopMap.get('M13')}&depart_at=${DAYTIME_DEPART}`);
    expect(mrtRes.status).toBe(200);
    const mrtBest = mrtRes.body.routes[0];
    expect(mrtBest.legs).toHaveLength(1);
    expect(mrtBest.legs[0].mode).toBe('mrt');
    expect(mrtBest.legs[0].route_code).toBe('M');
    expect(mrtBest.total_est_fare_idr).toBe(14000);
    expect(mrtBest.fare_estimated).toBe(false);

    // 4. Operational Phase 1A: Pegangsaan Dua -> Velodrome, flat Rp5.000.
    const ljRes = await request(app).get(`/api/routes/plan?from=${stopMap.get('LJ01')}&to=${stopMap.get('LJ06')}&depart_at=${DAYTIME_DEPART}`);
    expect(ljRes.status).toBe(200);
    const ljBest = ljRes.body.routes[0];
    expect(ljBest.legs).toHaveLength(1);
    expect(ljBest.legs[0].mode).toBe('lrt');
    expect(ljBest.legs[0].route_code).toBe('LJ');
    expect(ljBest.total_est_fare_idr).toBe(5000);

    // 5. LRT Jabodebek Harjamukti -> Jatimulya: 2-leg CB + BK via Cawang, integrated fare (Rp10.000 off-peak / Rp20.000 peak)
    const jbRes = await request(app).get(`/api/routes/plan?from=${stopMap.get('CB12')}&to=${stopMap.get('BK14')}&depart_at=${DAYTIME_DEPART}`);
    expect(jbRes.status).toBe(200);
    const jbBest = jbRes.body.routes[0];
    expect(jbBest.legs.map((l) => l.route_code)).toEqual(['CB', 'BK']);
    expect(jbBest.transfer_count).toBe(1);
    expect([10000, 20000]).toContain(jbBest.total_est_fare_idr);
    expect(jbBest.fare_estimated).toBe(true);

    // 6. Operational Phase 1A connects through verified bus transfers, not Phase 1B.
    const ljToBgr = await request(app).get(`/api/routes/plan?from=${stopMap.get('LJ01')}&to=${stopMap.get('B26')}&depart_at=${DAYTIME_DEPART}`);
    expect(ljToBgr.status).toBe(200);
    const ljToBgrModes = ljToBgr.body.routes[0].legs.filter((l) => l.type === 'ride').map((l) => l.route_code);
    expect(ljToBgrModes).toContain('LJ');
    expect(ljToBgrModes).toContain('B');
    for (const route of ljToBgr.body.routes) {
      expect(route.legs.flatMap((leg) => leg.stops).map((stop) => Number(stop.id)))
        .not.toEqual(expect.arrayContaining([stopMap.get('LJ11')]));
    }
  });

  it('supports community resolve (owner immediate, 2-device threshold, IP dedup), admin reopen, and owner 30s cancel keeping hourly quota', async () => {
    // 1. Owner resolves own report immediately -> disappears from active_reports & logged
    const owner1 = crypto.randomUUID();
    const created1 = await request(app)
      .post('/api/reports')
      .set('x-device-id', owner1)
      .send({ stop_id: bogorStopId, category: 'disruption', severity: 'keterlambatan', note: 'Telat 10 mnt' });
    expect(created1.status).toBe(201);
    const rep1Id = created1.body.report.id;

    const ownerResolve = await request(app)
      .post(`/api/reports/${rep1Id}/resolve`)
      .set('x-device-id', owner1);
    expect(ownerResolve.status).toBe(200);
    expect(ownerResolve.body.resolved).toBe(true);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(String(bogorStopId), rep1Id, 'resolved');

    const activeAfterResolve = await pool.query('SELECT id FROM active_reports WHERE id = $1', [rep1Id]);
    expect(activeAfterResolve.rowCount).toBe(0);

    // 2. Admin reopens resolved report -> back in active_reports + logged + broadcasts new_report
    broadcastStopReport.mockClear();
    const reopenRes = await request(app)
      .patch(`/api/reports/${rep1Id}/reopen`)
      .set('x-admin-key', TEST_ADMIN_KEY)
      .send({ reason: 'Masih tertahan' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.reopened).toBe(true);
    expect(broadcastStopReport).toHaveBeenCalled();

    const activeAfterReopen = await pool.query('SELECT id FROM active_reports WHERE id = $1', [rep1Id]);
    expect(activeAfterReopen.rowCount).toBe(1);

    // 3. Community 2-device resolve with IP dedup
    const owner2 = crypto.randomUUID();
    const created2 = await request(app)
      .post('/api/reports')
      .set('x-device-id', owner2)
      .send({ stop_id: manggaraiStopId, category: 'crowding', severity: 'penuh_sesak' });
    const rep2Id = created2.body.report.id;

    const rVote1 = await request(app)
      .post(`/api/reports/${rep2Id}/resolve`)
      .set('x-forwarded-for', '198.51.100.10')
      .set('x-device-id', crypto.randomUUID());
    expect(rVote1.status).toBe(200);
    expect(rVote1.body.resolved).toBe(false);

    // Same IP with a different spoofed device ID -> 429 IP dedup
    const rSameIp = await request(app)
      .post(`/api/reports/${rep2Id}/resolve`)
      .set('x-forwarded-for', '198.51.100.10')
      .set('x-device-id', crypto.randomUUID());
    expect(rSameIp.status).toBe(429);

    // Different IP -> reaches threshold 2 -> resolved!
    const rVote2 = await request(app)
      .post(`/api/reports/${rep2Id}/resolve`)
      .set('x-forwarded-for', '198.51.100.11')
      .set('x-device-id', crypto.randomUUID());
    expect(rVote2.status).toBe(200);
    expect(rVote2.body.resolved).toBe(true);

    // 4. Owner self-cancel within 30s, non-owner 403, outside window 410, and quota still counted
    const owner3 = crypto.randomUUID();
    const created3 = await request(app)
      .post('/api/reports')
      .set('x-device-id', owner3)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
    const rep3Id = created3.body.report.id;

    const nonOwnerCancel = await request(app)
      .delete(`/api/reports/${rep3Id}/own`)
      .set('x-device-id', crypto.randomUUID());
    expect(nonOwnerCancel.status).toBe(403);

    const ownerCancel = await request(app)
      .delete(`/api/reports/${rep3Id}/own`)
      .set('x-device-id', owner3);
    expect(ownerCancel.status).toBe(200);
    expect(ownerCancel.body.cancelled).toBe(true);

    // Verify cancelled report still counts toward 5 reports/hour quota
    for (let i = 0; i < 4; i++) {
      const r = await request(app)
        .post('/api/reports')
        .set('x-device-id', owner3)
        .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
      expect(r.status).toBe(201);
    }
    const sixthAttempt = await request(app)
      .post('/api/reports')
      .set('x-device-id', owner3)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
    expect(sixthAttempt.status).toBe(429);

    // Outside 30s window -> 410
    const oldOwner = crypto.randomUUID();
    const oldCreated = await request(app)
      .post('/api/reports')
      .set('x-device-id', oldOwner)
      .send({ stop_id: bogorStopId, category: 'crowding', severity: 'ramai' });
    const oldId = oldCreated.body.report.id;
    await pool.query(
      "UPDATE reports SET created_at = NOW() - INTERVAL '60 seconds' WHERE id = $1",
      [oldId]
    );
    const lateCancel = await request(app)
      .delete(`/api/reports/${oldId}/own`)
      .set('x-device-id', oldOwner);
    expect(lateCancel.status).toBe(410);

    // Verify moderation_log contains resolve, reopen, and cancel_own
    const logs = await pool.query('SELECT action, actor FROM moderation_log');
    const pairs = logs.rows.map((r) => `${r.action}:${r.actor}`);
    expect(pairs).toContain('resolve:system');
    expect(pairs).toContain('reopen:admin');
    expect(pairs).toContain('cancel_own:reporter');
  });

  it('sanitizes report URLs/control chars, flags needs_review without blocking commuters or altering abuse_flag_count, and lets admin clear review', async () => {
    const dev = crypto.randomUUID();
    const res = await request(app)
      .post('/api/reports')
      .set('x-device-id', dev)
      .send({
        stop_id: bogorStopId,
        category: 'disruption',
        severity: 'keterlambatan',
        note: 'Antre panjang \u0007 cek https://spam.example.com/promo   sekarang',
      });

    // Commuter is NOT blocked (201 Created), URL sanitized, abuse_flag_count stays 0
    expect(res.status).toBe(201);
    expect(res.body.report.note).toBe('Antre panjang cek [tautan dihapus] sekarang');
    expect(res.body.report.needs_review).toBe(true);
    expect(res.body.report.abuse_flag_count).toBe(0);

    const repId = res.body.report.id;

    // Admin list places needs_review report at top with reason
    const adminList = await request(app)
      .get('/api/reports/admin')
      .set('x-admin-key', TEST_ADMIN_KEY);
    expect(adminList.status).toBe(200);
    expect(adminList.body.reports[0].id).toBe(repId);
    expect(adminList.body.reports[0].needs_review).toBe(true);
    expect(adminList.body.reports[0].needs_review_reason).toBe('url_sanitized');

    // Admin clears review flag
    const cleared = await request(app)
      .patch(`/api/reports/${repId}/review`)
      .set('x-admin-key', TEST_ADMIN_KEY)
      .send({ reason: 'Konten aman' });
    expect(cleared.status).toBe(200);
    expect(cleared.body.report.needs_review).toBe(false);

    const logs = await pool.query('SELECT action, actor FROM moderation_log WHERE report_id = $1', [repId]);
    const pairs = logs.rows.map((r) => `${r.action}:${r.actor}`);
    expect(pairs).toContain('auto_flag:system');
    expect(pairs).toContain('clear_review:admin');
  });

  it('enforces WIB service hours (peak, midnight AMARI, pre-service, weekend, last-service warning, non-blocking assumed hours)', async () => {
    const codeStops = await pool.query(
      "SELECT code, id FROM stops WHERE code IN ('B26', 'B09', 'M01', 'M13', 'LJ01', 'LJ06', 'CB12', 'BK14', 'C21', 'C26') AND is_active = TRUE"
    );
    const byCode = new Map(codeStops.rows.map((r) => [r.code, Number(r.id)]));
    const tjStops = await pool.query(
      "SELECT external_id, id FROM stops WHERE external_id IN ('tj:P00017', 'tj:G00016', 'tj:B08181P') AND is_active = TRUE"
    );
    const byExt = new Map(tjStops.rows.map((r) => [r.external_id, Number(r.id)]));

    // 1. Invalid depart_at -> 400
    const badDepart = await request(app).get(
      `/api/routes/plan?from=${byCode.get('M01')}&to=${byCode.get('M13')}&depart_at=99:99`
    );
    expect(badDepart.status).toBe(400);

    // 2. MRT weekday peak (Mon 07:30 WIB) vs Saturday (Sat 08:00 WIB): wait 2.5 mnt vs 5 mnt
    const mrtPeak = await request(app).get(
      `/api/routes/plan?from=${byCode.get('M01')}&to=${byCode.get('M13')}&modes=mrt&depart_at=2026-12-07T07:30:00%2B07:00`
    );
    expect(mrtPeak.status).toBe(200);
    expect(mrtPeak.body.day_type).toBe('weekday');
    expect(mrtPeak.body.routes[0].legs[0].est_wait_minutes).toBe(2.5);

    const mrtWeekend = await request(app).get(
      `/api/routes/plan?from=${byCode.get('M01')}&to=${byCode.get('M13')}&modes=mrt&depart_at=2026-12-05T08:00:00%2B07:00`
    );
    expect(mrtWeekend.status).toBe(200);
    expect(mrtWeekend.body.day_type).toBe('weekend');
    expect(mrtWeekend.body.routes[0].legs[0].est_wait_minutes).toBe(5);

    // 3. LRT Jabodebek peak weekday (<=20k) vs weekend off-peak (<=10k)
    const lrtPeak = await request(app).get(
      `/api/routes/plan?from=${byCode.get('CB12')}&to=${byCode.get('BK14')}&modes=lrt&depart_at=2026-12-07T07:30:00%2B07:00`
    );
    expect(lrtPeak.status).toBe(200);
    expect(lrtPeak.body.routes[0].total_est_fare_idr).toBe(20000);

    const lrtWeekend = await request(app).get(
      `/api/routes/plan?from=${byCode.get('CB12')}&to=${byCode.get('BK14')}&modes=lrt&depart_at=2026-12-05T08:00:00%2B07:00`
    );
    expect(lrtWeekend.status).toBe(200);
    expect(lrtWeekend.body.routes[0].total_est_fare_idr).toBe(10000);

    // 4. Midnight (01:30 WIB): MRT closed with next_service_at 05:00; Bogor -> Bundaran HI closed with next_service_at;
    //    TransJakarta Koridor 1 (Blok M -> Kota) STILL operates via AMARI (headway 30m -> wait 15m)
    const mrtMidnight = await request(app).get(
      `/api/routes/plan?from=${byCode.get('M01')}&to=${byCode.get('M13')}&modes=mrt&depart_at=2026-12-07T01:30:00%2B07:00`
    );
    expect(mrtMidnight.status).toBe(200);
    expect(mrtMidnight.body.routes).toEqual([]);
    expect(mrtMidnight.body.next_service_at).toBe('05:00');
    expect(mrtMidnight.body.service_notice).toContain('05:00 WIB');

    // Pre-service KRL Bogor (window 04:00, KRL tolerance 30m):
    // 03:20 (> 30m before 04:00) -> blocked with next_service_at 04:00;
    // 03:45 (within 30m tolerance) -> allowed with "jam perkiraan" warning
    const bogorPreService = await request(app).get(
      `/api/routes/plan?from=${byCode.get('B26')}&to=${byCode.get('B09')}&depart_at=2026-12-07T03:20:00%2B07:00`
    );
    expect(bogorPreService.status).toBe(200);
    expect(bogorPreService.body.routes).toEqual([]);
    expect(bogorPreService.body.next_service_at).toBe('04:00');

    const bogorInTolerance = await request(app).get(
      `/api/routes/plan?from=${byCode.get('B26')}&to=${byCode.get('B09')}&depart_at=2026-12-07T03:45:00%2B07:00`
    );
    expect(bogorInTolerance.status).toBe(200);
    expect(bogorInTolerance.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(bogorInTolerance.body.routes[0].has_assumed_hours).toBe(true);
    expect(bogorInTolerance.body.routes[0].warnings.join(' ').toLowerCase()).toContain('jam perkiraan');

    const tjAmari = await request(app).get(
      `/api/routes/plan?from=${byExt.get('tj:P00017')}&to=${byExt.get('tj:G00016')}&modes=transjakarta&depart_at=2026-12-07T01:30:00%2B07:00`
    );
    expect(tjAmari.status).toBe(200);
    expect(tjAmari.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(tjAmari.body.routes[0].legs[0].est_wait_minutes).toBeGreaterThanOrEqual(10);

    // 5. Last-service warning (<= 45 min before closing): LRT Jakarta at 21:35 WIB & TJ P11 at 21:35 WIB
    const ljLate = await request(app).get(
      `/api/routes/plan?from=${byCode.get('LJ01')}&to=${byCode.get('LJ06')}&modes=lrt&depart_at=2026-12-07T21:35:00%2B07:00`
    );
    expect(ljLate.status).toBe(200);
    expect(ljLate.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(ljLate.body.routes[0].warnings.join(' ')).toContain('22:00 WIB');
    expect(ljLate.body.routes[0].warnings.join(' ')).toContain('perkiraan, cek aplikasi operator');

    const p11Late = await request(app).get(
      `/api/routes/plan?from=${byExt.get('tj:B08181P')}&to=${byExt.get('tj:P00017')}&modes=transjakarta&depart_at=2026-12-07T21:35:00%2B07:00`
    );
    expect(p11Late.status).toBe(200);
    expect(p11Late.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(p11Late.body.routes[0].warnings.join(' ')).toContain('22:00 WIB');

    // 6. Assumed-hours route (KRL Cikarang is_assumed=true): NEVER blocked even at 01:30 WIB, warns "jam perkiraan"
    const ckrAssumed = await request(app).get(
      `/api/routes/plan?from=${byCode.get('C26')}&to=${byCode.get('C21')}&modes=krl&depart_at=2026-12-07T01:30:00%2B07:00`
    );
    expect(ckrAssumed.status).toBe(200);
    expect(ckrAssumed.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(ckrAssumed.body.routes[0].has_assumed_hours).toBe(true);
    expect(ckrAssumed.body.routes[0].warnings.join(' ').toLowerCase()).toContain('jam perkiraan');
  });

  it('serves /api/meta/sources with live DB counts and keeps data_sources synced with data/*_sources.md (anti-drift)', async () => {
    const res = await request(app).get('/api/meta/sources');
    expect(res.status).toBe(200);
    expect(res.body.sources.length).toBeGreaterThanOrEqual(10);
    expect(res.body.coverage.total_routes).toBeGreaterThanOrEqual(44);
    expect(res.body.coverage.total_stops).toBeGreaterThanOrEqual(653);
    expect(res.body.coverage.total_transfers).toBeGreaterThan(0);
    expect(res.body.service_hours.routes_with_windows).toBeGreaterThanOrEqual(44);
    expect(res.body.last_verified_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // All 4 transit modes must be represented in data_sources
    const modesInMeta = new Set(res.body.sources.map((s) => s.mode));
    for (const m of ['krl', 'transjakarta', 'mrt', 'lrt']) {
      expect(modesInMeta.has(m)).toBe(true);
    }

    // Anti-drift 1: every data/*_sources.md file on disk must be referenced in data_sources.doc_path (across all regions)
    const dataDir = path.join(REPO_ROOT, 'data');
    const sourceDocsOnDisk = fs
      .readdirSync(dataDir)
      .filter((f) => f.endsWith('_sources.md'))
      .map((f) => `data/${f}`);
    const allDocsRes = await pool.query(
      'SELECT DISTINCT doc_path FROM data_sources WHERE doc_path IS NOT NULL'
    );
    const docPathsInDb = new Set(allDocsRes.rows.map((r) => r.doc_path));
    for (const docRel of sourceDocsOnDisk) {
      expect(docPathsInDb.has(docRel)).toBe(true);
    }

    // Anti-drift 2: every doc_path stored in DB must exist on disk
    for (const docRel of docPathsInDb) {
      const fullPath = path.join(REPO_ROOT, docRel);
      expect(fs.existsSync(fullPath)).toBe(true);
    }

    // Rule check: service-hours-all contains assumed KRL windows -> status must NOT be 'verified'
    const svcRow = res.body.sources.find((s) => s.code === 'service-hours-all');
    expect(svcRow).toBeTruthy();
    expect(svcRow.status).not.toBe('verified');
  });

  it('validates 10 representative real-DB origin-destination routing pairs for non-zero paid fares, transfers, and determinism', async () => {
    const stopsRes = await pool.query(
      "SELECT id, code, external_id FROM stops WHERE is_active = TRUE"
    );
    const byCode = new Map();
    const byExt = new Map();
    for (const r of stopsRes.rows) {
      if (r.code) byCode.set(r.code, Number(r.id));
      byExt.set(r.external_id, Number(r.id));
    }

    const pairs = [
      { label: 'KRL Bogor -> Manggarai', from: byCode.get('B26'), to: byCode.get('B09'), minFare: 4000, maxFare: 6000, maxTransfers: 1 },
      { label: 'MRT Lebak Bulus -> Bundaran HI', from: byCode.get('M01'), to: byCode.get('M13'), minFare: 14000, maxFare: 14000, maxTransfers: 0 },
      { label: 'LRT Jakarta Pegangsaan Dua -> Velodrome', from: byCode.get('LJ01'), to: byCode.get('LJ06'), minFare: 5000, maxFare: 5000, maxTransfers: 0 },
      { label: 'Cross-line KRL Bogor -> Bekasi', from: byCode.get('B26'), to: byCode.get('C21'), minFare: 6000, maxFare: 9000, maxTransfers: 2 },
      { label: 'Cross-line KRL Serpong -> Tangerang', from: byCode.get('R08'), to: byCode.get('T11'), minFare: 3000, maxFare: 7000, maxTransfers: 3 },
      { label: 'Multimodal Bogor -> Bundaran HI', from: byCode.get('B26'), to: byCode.get('M13'), minFare: 7000, maxFare: 15000, maxTransfers: 3 },
      { label: 'TransJabodetabek P11 Botani Square -> Blok M', from: byExt.get('tj:B08181P'), to: byExt.get('tj:P00017'), minFare: 2000, maxFare: 3500, maxTransfers: 1 },
      { label: 'LRT Jabodebek Harjamukti -> Jatimulya', from: byCode.get('CB12'), to: byCode.get('BK14'), minFare: 10000, maxFare: 20000, maxTransfers: 2 },
      { label: 'Multimodal LRT Jakarta -> KRL Bogor', from: byCode.get('LJ01'), to: byCode.get('B26'), minFare: 9000, maxFare: 12000, maxTransfers: 3 },
      { label: 'KRL Bogor -> KA Bandara SHIA', from: byCode.get('B26'), to: byCode.get('A05'), minFare: 70000, maxFare: 80000, maxTransfers: 2 },
    ];

    for (const p of pairs) {
      expect(p.from, `Missing origin for ${p.label}`).toBeTruthy();
      expect(p.to, `Missing destination for ${p.label}`).toBeTruthy();

      const res1 = await request(app).get(
        `/api/routes/plan?from=${p.from}&to=${p.to}&depart_at=${DAYTIME_DEPART}`
      );
      expect(res1.status, `${p.label} status`).toBe(200);
      expect(res1.body.routes.length, `${p.label} routes`).toBeGreaterThanOrEqual(1);

      const best = res1.body.routes[0];
      expect(best.total_est_fare_idr, `${p.label} non-zero paid fare`).toBeGreaterThan(0);
      expect(best.total_est_fare_idr, `${p.label} min fare`).toBeGreaterThanOrEqual(p.minFare);
      expect(best.total_est_fare_idr, `${p.label} max fare`).toBeLessThanOrEqual(p.maxFare);
      expect(best.transfer_count, `${p.label} transfers`).toBeLessThanOrEqual(p.maxTransfers);

      // Determinism check: identical call produces identical best route summary
      const res2 = await request(app).get(
        `/api/routes/plan?from=${p.from}&to=${p.to}&depart_at=${DAYTIME_DEPART}`
      );
      expect(res2.status).toBe(200);
      expect(res2.body.routes[0].total_est_fare_idr).toBe(best.total_est_fare_idr);
      expect(res2.body.routes[0].total_est_minutes).toBe(best.total_est_minutes);
      expect(res2.body.routes[0].legs.map((l) => l.route_code)).toEqual(
        best.legs.map((l) => l.route_code)
      );
    }
  });

  it('applies JakLingko integrated fare on real DB for TJ BRT + MRT and TJ BRT + LRT Jakarta, and excludes LRT Jabodebek & P11', async () => {
    const stopsRes = await pool.query(
      'SELECT id, code, name, mode, external_id FROM stops WHERE is_active = TRUE'
    );
    const byCode = new Map();
    const byExt = new Map();
    for (const s of stopsRes.rows) {
      if (s.code) byCode.set(s.code, Number(s.id));
      byExt.set(s.external_id, Number(s.id));
    }
    const findTj = (kw) =>
      Number(
        stopsRes.rows.find(
          (s) => s.mode === 'transjakarta' && s.name.toLowerCase().includes(kw.toLowerCase())
        )?.id
      );

    const tjBalaiKota = findTj('balai kota');
    const tjBlokM = byExt.get('tj:P00017') || findTj('blok m');
    const tjBotani = byExt.get('tj:B08181P') || findTj('botani');
    const mrtLebakBulus = byCode.get('M01');
    const lrtPegangsaan = byCode.get('LJ01');
    const lrtJatimulya = byCode.get('BK14');

    expect(tjBalaiKota).toBeTruthy();
    expect(tjBlokM).toBeTruthy();
    expect(tjBotani).toBeTruthy();
    expect(mrtLebakBulus).toBeTruthy();
    expect(lrtPegangsaan).toBeTruthy();
    expect(lrtJatimulya).toBeTruthy();

    // 1. TJ BRT + MRT -> JakLingko applied with significant savings
    const tjMrtRes = await request(app).get(
      `/api/routes/plan?from=${tjBalaiKota}&to=${mrtLebakBulus}&modes=transjakarta,mrt&depart_at=${DAYTIME_DEPART}`
    );
    expect(tjMrtRes.status).toBe(200);
    const tjMrtBest = tjMrtRes.body.routes[0];
    expect(tjMrtBest.jaklingko.applied).toBe(true);
    expect(tjMrtBest.jaklingko.modes).toEqual(expect.arrayContaining(['transjakarta_brt', 'mrt']));
    expect(tjMrtBest.total_est_fare_idr).toBeLessThan(tjMrtBest.normal_est_fare_idr);
    expect(tjMrtBest.jaklingko.savings_idr).toBe(
      tjMrtBest.normal_est_fare_idr - tjMrtBest.total_est_fare_idr
    );
    expect(tjMrtBest.jaklingko.fare_idr).toBeLessThanOrEqual(10000);
    expect(tjMrtBest.jaklingko.max_duration_minutes).toBe(180);

    // 2. TJ BRT + LRT Jakarta (LJ) -> JakLingko applied
    const tjLjRes = await request(app).get(
      `/api/routes/plan?from=${tjBlokM}&to=${lrtPegangsaan}&modes=transjakarta,lrt&depart_at=${DAYTIME_DEPART}`
    );
    expect(tjLjRes.status).toBe(200);
    const tjLjBest = tjLjRes.body.routes[0];
    expect(tjLjBest.jaklingko.applied).toBe(true);
    expect(tjLjBest.jaklingko.modes).toEqual(
      expect.arrayContaining(['transjakarta_brt', 'lrt_jakarta'])
    );
    expect(tjLjBest.total_est_fare_idr).toBeLessThan(tjLjBest.normal_est_fare_idr);

    // 3. MRT + LRT Jabodebek (BK) -> NOT eligible
    const mrtJbRes = await request(app).get(
      `/api/routes/plan?from=${mrtLebakBulus}&to=${lrtJatimulya}&modes=mrt,lrt&depart_at=${DAYTIME_DEPART}`
    );
    expect(mrtJbRes.status).toBe(200);
    const mrtJbBest = mrtJbRes.body.routes[0];
    expect(mrtJbBest.jaklingko.applied).toBe(false);
    expect(mrtJbBest.jaklingko.savings_idr).toBe(0);
    expect(mrtJbBest.total_est_fare_idr).toBe(mrtJbBest.normal_est_fare_idr);

    // 4. TransJabodetabek P11 + MRT (Botani Square -> Lebak Bulus Grab via Blok M, no BRT leg) -> NOT eligible
    const p11MrtRes = await request(app).get(
      `/api/routes/plan?from=${tjBotani}&to=${mrtLebakBulus}&modes=transjakarta,mrt&sort=fewest_transfers&depart_at=${DAYTIME_DEPART}`
    );
    expect(p11MrtRes.status).toBe(200);
    const p11DirectMrt = p11MrtRes.body.routes.find((r) => {
      const codes = r.legs.filter((l) => l.type === 'ride').map((l) => l.route_code);
      return codes.includes('P11') && codes.includes('M') && codes.length === 2;
    });
    expect(p11DirectMrt).toBeTruthy();
    expect(p11DirectMrt.jaklingko.applied).toBe(false);
    expect(p11DirectMrt.jaklingko.savings_idr).toBe(0);
    expect(p11DirectMrt.total_est_fare_idr).toBe(p11DirectMrt.normal_est_fare_idr);
  });
});
