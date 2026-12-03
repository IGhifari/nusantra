import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { createDeviceCreationLimiter } from '../src/utils/deviceCreationLimiter.js';
import { parseTrustProxy } from '../src/config/env.js';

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

  it('returns 429 JSON when admin endpoint limit is exceeded', async () => {
    const rateLimiters = createRateLimiters({
      global: { limit: 100 },
      admin: { limit: 2, windowMs: 60_000 },
    });
    const app = createApp({ rateLimiters });

    await request(app).get('/api/reports/admin');
    await request(app).get('/api/reports/admin');
    const r3 = await request(app).get('/api/reports/admin');

    expect(r3.status).toBe(429);
    expect(r3.body).toEqual({
      error: expect.stringMatching(/Terlalu banyak permintaan admin/i),
    });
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
