import crypto from 'node:crypto';
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const testDatabaseUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = testDatabaseUrl ? describe : describe.skip;

describeWithDb('Phase 14.1B: Real PostgreSQL createReport concurrency & quota enforcement', () => {
  let pool;
  let createApp;
  let createRateLimiters;
  let defaultDeviceCreationLimiter;
  let app;
  let broadcastStopReport;
  let testStopId;
  const createdDeviceIds = [];

  beforeAll(async () => {
    assertTestDatabaseUrl(testDatabaseUrl);
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.NODE_ENV = 'test';
    process.env.ADMIN_KEY = 'concurrency-test-admin-key-24-chars-min';
    vi.resetModules();
    const dbMod = await import('../src/config/db.js');
    const appMod = await import('../src/app.js');
    const rlMod = await import('../src/middleware/rateLimiters.js');
    const devLimMod = await import('../src/utils/deviceCreationLimiter.js');
    pool = dbMod.pool;
    createApp = appMod.createApp;
    createRateLimiters = rlMod.createRateLimiters;
    defaultDeviceCreationLimiter = devLimMod.defaultDeviceCreationLimiter;

    const stopRes = await pool.query('SELECT id FROM stops WHERE is_active = TRUE ORDER BY id LIMIT 1');
    testStopId = Number(stopRes.rows[0].id);

    broadcastStopReport = vi.fn();
    app = createApp({
      broadcastStopReport,
      trustProxy: 1,
      rateLimiters: createRateLimiters({
        global: { limit: 1000 },
        createReport: { limit: 1000 },
      }),
    });
  });

  beforeEach(() => {
    broadcastStopReport.mockClear();
    defaultDeviceCreationLimiter.reset();
  });

  afterAll(async () => {
    if (pool && createdDeviceIds.length > 0) {
      await pool.query('DELETE FROM reports WHERE device_id = ANY($1::uuid[])', [createdDeviceIds]);
      await pool.query('DELETE FROM devices WHERE id = ANY($1::uuid[])', [createdDeviceIds]);
    }
    if (pool) await pool.end();
  });

  it('prevents 10 concurrent POST /api/reports from one device from exceeding 5 reports/hour', async () => {
    const devId = crypto.randomUUID();
    createdDeviceIds.push(devId);
    // Pre-register device so all 10 requests race directly on the same locked device row
    await pool.query('INSERT INTO devices (id, last_seen_at) VALUES ($1::uuid, NOW())', [devId]);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post('/api/reports')
          .set('x-forwarded-for', '198.51.100.11')
          .set('x-device-id', devId)
          .send({ stop_id: testStopId, category: 'crowding', severity: 'ramai' })
      )
    );

    const createdCount = responses.filter((r) => r.status === 201).length;
    const rateLimitedCount = responses.filter((r) => r.status === 429).length;
    expect(createdCount).toBe(5);
    expect(rateLimitedCount).toBe(5);
    expect(broadcastStopReport).toHaveBeenCalledTimes(5);

    const dbCount = await pool.query('SELECT COUNT(*)::int AS cnt FROM reports WHERE device_id = $1::uuid', [devId]);
    expect(dbCount.rows[0].cnt).toBe(5);
  });

  it('enforces remaining quota (4 existing + 5 concurrent -> exactly 1 created, 4 rejected) while keeping other devices independent', async () => {
    const devA = crypto.randomUUID();
    const devB = crypto.randomUUID();
    createdDeviceIds.push(devA, devB);
    await pool.query('INSERT INTO devices (id, last_seen_at) VALUES ($1::uuid, NOW()), ($2::uuid, NOW())', [devA, devB]);

    // Seed 4 sequential reports for devA
    for (let i = 0; i < 4; i++) {
      const res = await request(app)
        .post('/api/reports')
        .set('x-forwarded-for', '198.51.100.12')
        .set('x-device-id', devA)
        .send({ stop_id: testStopId, category: 'crowding', severity: 'lengang' });
      expect(res.status).toBe(201);
    }
    broadcastStopReport.mockClear();

    // 5 concurrent requests for devA + 2 concurrent requests for independent devB
    const [resA, resB] = await Promise.all([
      Promise.all(
        Array.from({ length: 5 }, () =>
          request(app)
            .post('/api/reports')
            .set('x-forwarded-for', '198.51.100.12')
            .set('x-device-id', devA)
            .send({ stop_id: testStopId, category: 'crowding', severity: 'penuh_sesak' })
        )
      ),
      Promise.all(
        Array.from({ length: 2 }, () =>
          request(app)
            .post('/api/reports')
            .set('x-forwarded-for', '198.51.100.13')
            .set('x-device-id', devB)
            .send({ stop_id: testStopId, category: 'disruption', severity: 'keterlambatan' })
        )
      ),
    ]);

    expect(resA.filter((r) => r.status === 201)).toHaveLength(1);
    expect(resA.filter((r) => r.status === 429)).toHaveLength(4);
    expect(resB.filter((r) => r.status === 201)).toHaveLength(2);
    expect(broadcastStopReport).toHaveBeenCalledTimes(3);

    const dbA = await pool.query('SELECT COUNT(*)::int AS cnt FROM reports WHERE device_id = $1::uuid', [devA]);
    const dbB = await pool.query('SELECT COUNT(*)::int AS cnt FROM reports WHERE device_id = $1::uuid', [devB]);
    expect(dbA.rows[0].cnt).toBe(5);
    expect(dbB.rows[0].cnt).toBe(2);
  });

  it('excludes reports older than 1 hour from the hourly quota window', async () => {
    const devOld = crypto.randomUUID();
    createdDeviceIds.push(devOld);
    await pool.query('INSERT INTO devices (id, last_seen_at) VALUES ($1::uuid, NOW())', [devOld]);

    // Insert 5 reports dated 2 hours ago
    for (let i = 0; i < 5; i++) {
      await pool.query(
        `INSERT INTO reports (stop_id, device_id, category, severity, created_at, expires_at)
         VALUES ($1, $2::uuid, 'crowding', 'ramai', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour')`,
        [testStopId, devOld]
      );
    }

    const res = await request(app)
      .post('/api/reports')
      .set('x-forwarded-for', '198.51.100.14')
      .set('x-device-id', devOld)
      .send({ stop_id: testStopId, category: 'crowding', severity: 'ramai' });
    expect(res.status).toBe(201);
  });
});
