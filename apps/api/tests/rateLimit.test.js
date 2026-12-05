import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { createRequireAdmin } from '../src/middleware/requireAdmin.js';
import { createDeviceCreationLimiter } from '../src/utils/deviceCreationLimiter.js';
import { buildEnv, DEFAULT_RATE_LIMITS, parseTrustProxy } from '../src/config/env.js';

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    connect: vi.fn(),
    on: vi.fn(),
  },
  checkDbHealth: vi.fn().mockResolvedValue(true),
}));

import { pool } from '../src/config/db.js';
import { ensureDevice } from '../src/services/report.service.js';

describe('Group A: Rate limiting & trust proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('parses TRUST_PROXY values properly', () => {
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('0')).toBe(false);
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('loopback')).toBe('loopback');
  });

  it('sets Express trust proxy from option', () => {
    const appOff = createApp({ trustProxy: false });
    expect(appOff.get('trust proxy')).toBe(false);

    const appOn = createApp({ trustProxy: 1 });
    expect(appOn.get('trust proxy')).toBe(1);
  });

  it('returns 429 JSON in Indonesian when POST /api/reports limit is exceeded', async () => {
    const rateLimiters = createRateLimiters({
      global: { limit: 100 },
      createReport: { limit: 2, windowMs: 60_000 },
    });
    const app = createApp({ rateLimiters });

    // Send invalid payload (400) so it hits limiter without needing DB
    const r1 = await request(app).post('/api/reports').send({});
    expect(r1.status).toBe(400);
    const r2 = await request(app).post('/api/reports').send({});
    expect(r2.status).toBe(400);

    const r3 = await request(app).post('/api/reports').send({});
    expect(r3.status).toBe(429);
    expect(r3.body).toEqual({
      error: expect.stringMatching(/Terlalu banyak laporan/i),
    });
  });

  it('returns 429 JSON when admin endpoint failed attempts exceed limit', async () => {
    const rateLimiters = createRateLimiters({
      global: { limit: 100 },
      admin: { limit: 2, windowMs: 60_000 },
    });
    const app = createApp({ rateLimiters });

    const r1 = await request(app).get('/api/reports/admin');
    expect(r1.status).toBe(401);
    const r2 = await request(app).get('/api/reports/admin');
    expect(r2.status).toBe(401);
    const r3 = await request(app).get('/api/reports/admin');

    expect(r3.status).toBe(429);
    expect(r3.body).toEqual({
      error: expect.stringMatching(/Terlalu banyak percobaan admin gagal/i),
    });
  });

  it('does not count successful admin requests toward admin rate limit', async () => {
    const secret = 'valid-admin-secret-for-skip-success-test';
    const { adminLimiter } = createRateLimiters({
      admin: { limit: 2, windowMs: 60_000 },
    });
    const app = express();
    app.get('/admin-test', adminLimiter, createRequireAdmin(() => secret), (_req, res) => {
      res.json({ ok: true });
    });

    // 5 consecutive successful requests must all pass despite limit=2
    for (let i = 0; i < 5; i++) {
      const ok = await request(app).get('/admin-test').set('x-admin-key', secret);
      expect(ok.status).toBe(200);
    }

    // 2 failed attempts consume the quota, 3rd returns 429
    expect((await request(app).get('/admin-test').set('x-admin-key', 'wrong')).status).toBe(401);
    expect((await request(app).get('/admin-test').set('x-admin-key', 'wrong')).status).toBe(401);
    expect((await request(app).get('/admin-test').set('x-admin-key', 'wrong')).status).toBe(429);
  });

  it('reads rate limit env vars and falls back to defaults with warning on invalid values', () => {
    const warn = vi.fn();
    const parsedDefault = buildEnv({
      NODE_ENV: 'development',
      ADMIN_KEY: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
    }, { warn });
    expect(parsedDefault.rateLimits).toEqual(DEFAULT_RATE_LIMITS);
    expect(warn).not.toHaveBeenCalled();

    const parsedValid = buildEnv({
      NODE_ENV: 'development',
      ADMIN_KEY: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
      RATE_LIMIT_GLOBAL_PER_MIN: '500',
      RATE_LIMIT_REPORTS_PER_IP_HOUR: '45',
      RATE_LIMIT_VOTES_PER_IP_HOUR: '200',
      RATE_LIMIT_RESOLVE_PER_IP_HOUR: '35',
      RATE_LIMIT_PLAN_PER_MIN: '90',
      RATE_LIMIT_ADMIN_FAILED_PER_15MIN: '10',
      RATE_LIMIT_NEW_DEVICES_PER_IP_HOUR: '80',
    }, { warn });
    expect(parsedValid.rateLimits).toEqual({
      globalPerMin: 500,
      reportsPerIpHour: 45,
      votesPerIpHour: 200,
      resolvePerIpHour: 35,
      planPerMin: 90,
      adminFailedPer15Min: 10,
      newDevicesPerIpHour: 80,
    });

    const parsedInvalid = buildEnv({
      NODE_ENV: 'development',
      ADMIN_KEY: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
      RATE_LIMIT_GLOBAL_PER_MIN: '0',
      RATE_LIMIT_REPORTS_PER_IP_HOUR: '-10',
      RATE_LIMIT_VOTES_PER_IP_HOUR: 'abc',
      RATE_LIMIT_PLAN_PER_MIN: '12.5',
    }, { warn });
    expect(parsedInvalid.rateLimits.globalPerMin).toBe(DEFAULT_RATE_LIMITS.globalPerMin);
    expect(parsedInvalid.rateLimits.reportsPerIpHour).toBe(DEFAULT_RATE_LIMITS.reportsPerIpHour);
    expect(parsedInvalid.rateLimits.votesPerIpHour).toBe(DEFAULT_RATE_LIMITS.votesPerIpHour);
    expect(parsedInvalid.rateLimits.planPerMin).toBe(DEFAULT_RATE_LIMITS.planPerMin);
    expect(warn).toHaveBeenCalledTimes(4);
  });

  it('returns 429 JSON when GET /api/routes/plan limit is exceeded', async () => {
    const rateLimiters = createRateLimiters({
      global: { limit: 100 },
      routePlan: { limit: 2, windowMs: 60_000 },
    });
    const app = createApp({ rateLimiters });

    await request(app).get('/api/routes/plan');
    await request(app).get('/api/routes/plan');
    const r3 = await request(app).get('/api/routes/plan');

    expect(r3.status).toBe(429);
    expect(r3.body).toEqual({
      error: expect.stringMatching(/Terlalu banyak pencarian rute/i),
    });
  });

  it('returns 429 JSON when global limit is exceeded', async () => {
    const rateLimiters = createRateLimiters({
      global: { limit: 2, windowMs: 60_000 },
    });
    const app = createApp({ rateLimiters });

    const r1 = await request(app).get('/api/health');
    expect(r1.status).toBe(200);
    const r2 = await request(app).get('/api/health');
    expect(r2.status).toBe(200);
    const r3 = await request(app).get('/api/health');

    expect(r3.status).toBe(429);
    expect(r3.body).toEqual({
      error: expect.stringMatching(/Terlalu banyak permintaan/i),
    });
  });

  it('limits new device creation per IP while allowing existing devices', async () => {
    const limiter = createDeviceCreationLimiter({ maxDevices: 2, windowMs: 60_000 });

    // 2 new devices succeed
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-1', is_blocked: false }] });
    const d1 = await ensureDevice(undefined, '10.0.0.1', limiter);
    expect(d1.device.id).toBe('dev-1');

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-2', is_blocked: false }] });
    const d2 = await ensureDevice(undefined, '10.0.0.1', limiter);
    expect(d2.device.id).toBe('dev-2');

    // 3rd new device from same IP is rejected with 429
    const d3 = await ensureDevice(undefined, '10.0.0.1', limiter);
    expect(d3.status).toBe(429);
    expect(d3.error).toMatch(/Terlalu banyak perangkat baru/i);

    // Existing valid UUID device from same IP still works (UPDATE matches)
    const existingUuid = '11111111-1111-4111-8111-111111111111';
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: existingUuid, is_blocked: false }] });
    const d4 = await ensureDevice(existingUuid, '10.0.0.1', limiter);
    expect(d4.device.id).toBe(existingUuid);

    // Different IP can still create new devices
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-3', is_blocked: false }] });
    const d5 = await ensureDevice(undefined, '10.0.0.2', limiter);
    expect(d5.device.id).toBe('dev-3');
  });
});
