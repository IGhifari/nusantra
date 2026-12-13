import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { parsePositiveIntId } from '../src/utils/validators.js';
import { defaultDeviceCreationLimiter } from '../src/utils/deviceCreationLimiter.js';

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    connect: vi.fn(),
    on: vi.fn(),
  },
  checkDbHealth: vi.fn(),
}));

import { pool, checkDbHealth } from '../src/config/db.js';

function makeApp() {
  return createApp({
    rateLimiters: createRateLimiters({
      global: { limit: 1000 },
      createReport: { limit: 1000 },
      vote: { limit: 1000 },
      routePlan: { limit: 1000 },
      admin: { limit: 1000 },
    }),
  });
}

describe('Group C: Reports bugfixes, strict ID validation, health & error handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultDeviceCreationLimiter.reset();
  });

  it('strictly validates positive integer IDs', () => {
    expect(parsePositiveIntId(1)).toBe(1);
    expect(parsePositiveIntId('42')).toBe(42);
    expect(parsePositiveIntId('12abc')).toBeNull();
    expect(parsePositiveIntId('0')).toBeNull();
    expect(parsePositiveIntId('-5')).toBeNull();
    expect(parsePositiveIntId('1.5')).toBeNull();
    expect(parsePositiveIntId('99999999999999999999')).toBeNull();
    expect(parsePositiveIntId(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
  });

  it('rejects "12abc" and oversized integer IDs with 400 across endpoints', async () => {
    const app = makeApp();

    const r1 = await request(app).post('/api/reports/12abc/upvote');
    expect(r1.status).toBe(400);

    const r2 = await request(app).post('/api/reports/99999999999999999999/flag');
    expect(r2.status).toBe(400);

    const r3 = await request(app)
      .post('/api/reports')
      .send({ stop_id: '12abc', category: 'crowding', severity: 'ramai' });
    expect(r3.status).toBe(400);

    const r4 = await request(app).get('/api/stops/12abc');
    expect(r4.status).toBe(400);

    const r5 = await request(app).get('/api/routes/plan?from=12abc&to=2');
    expect(r5.status).toBe(400);
  });

  it('returns 404 (not 500) when upvoting a non-existent report', async () => {
    const app = makeApp();
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-1', is_blocked: false }] });
    const mockClient = {
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // SELECT report FOR UPDATE
        .mockResolvedValueOnce({}), // ROLLBACK
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app).post('/api/reports/99999/upvote');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Laporan tidak ditemukan' });
  });

  it('returns 404 if Postgres throws FK violation 23503 on vote insert', async () => {
    const app = makeApp();
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-1', is_blocked: false }] });
    const fkErr = Object.assign(new Error('FK violation'), { code: '23503' });
    const mockClient = {
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 10, is_hidden: false, is_expired: false }] })
        .mockRejectedValueOnce(fkErr) // INSERT report_votes
        .mockResolvedValueOnce({}), // ROLLBACK
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app).post('/api/reports/10/flag');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Laporan tidak ditemukan' });
  });

  it('rejects blocked device on upvote and flag with 403', async () => {
    const app = makeApp();
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-blocked', is_blocked: true }] });

    const rUp = await request(app).post('/api/reports/10/upvote');
    expect(rUp.status).toBe(403);
    expect(rUp.body).toEqual({ error: 'Perangkat ini diblokir' });

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-blocked', is_blocked: true }] });
    const rFlag = await request(app).post('/api/reports/10/flag');
    expect(rFlag.status).toBe(403);
    expect(rFlag.body).toEqual({ error: 'Perangkat ini diblokir' });
  });

  it('rejects hidden or expired reports on upvote/flag with 410', async () => {
    const app = makeApp();

    // Hidden report
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-1', is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 10, is_hidden: true, is_expired: false }] })
        .mockResolvedValueOnce({}), // ROLLBACK
      release: vi.fn(),
    });
    const rHidden = await request(app).post('/api/reports/10/upvote');
    expect(rHidden.status).toBe(410);
    expect(rHidden.body).toEqual({ error: 'Laporan sudah tidak aktif atau kedaluwarsa' });

    // Expired report
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-2', is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 11, is_hidden: false, is_expired: true }] })
        .mockResolvedValueOnce({}), // ROLLBACK
      release: vi.fn(),
    });
    const rExpired = await request(app).post('/api/reports/11/flag');
    expect(rExpired.status).toBe(410);
  });

  it('uses make_interval(mins => $6::int) when creating a report', async () => {
    const app = makeApp();
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-1', is_blocked: false }] }); // INSERT device
    const mockClient = {
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 'dev-1', is_blocked: false }] }) // SELECT device FOR UPDATE
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ cnt: 0 }] }) // rate check
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 24 }] }) // stop check
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 100, stop_id: 24, category: 'crowding', severity: 'ramai', note: null, upvote_count: 0, abuse_flag_count: 0 }],
        }) // INSERT report
        .mockResolvedValueOnce({}), // COMMIT
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports')
      .send({ stop_id: 24, category: 'crowding', severity: 'ramai' });

    expect(res.status).toBe(201);
    const insertCall = mockClient.query.mock.calls[4];
    expect(insertCall[0]).toContain('make_interval(mins => $6::int)');
    expect(insertCall[1][5]).toBe(60);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('does not leak internal database error details on /api/health failure', async () => {
    const app = makeApp();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    checkDbHealth.mockRejectedValueOnce(new Error('password authentication failed for user "postgres"'));

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', database: 'disconnected' });
    expect(JSON.stringify(res.body)).not.toContain('password');
    errSpy.mockRestore();
  });
});
