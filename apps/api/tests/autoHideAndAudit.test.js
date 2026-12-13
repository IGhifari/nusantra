import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const TEST_ADMIN_KEY = 'super-secret-admin-key-for-audit-tests-99';

vi.mock('../src/config/env.js', () => {
  const DEFAULT_RATE_LIMITS = Object.freeze({
    globalPerMin: 300,
    reportsPerIpHour: 30,
    votesPerIpHour: 120,
    planPerMin: 60,
    adminFailedPer15Min: 20,
    newDevicesPerIpHour: 60,
  });
  const DEFAULT_MODERATION = Object.freeze({
    autoHideFlagThreshold: 3,
  });
  return {
    DEFAULT_RATE_LIMITS,
    DEFAULT_MODERATION,
    env: {
      nodeEnv: 'test',
      port: 4000,
      databaseUrl: 'postgres://localhost/test',
      corsOrigin: 'http://localhost:3000',
      adminKey: 'super-secret-admin-key-for-audit-tests-99',
      trustProxy: false,
      rateLimits: DEFAULT_RATE_LIMITS,
      moderation: DEFAULT_MODERATION,
    },
    parseTrustProxy: () => false,
  };
});

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    connect: vi.fn(),
    on: vi.fn(),
  },
  checkDbHealth: vi.fn().mockResolvedValue(true),
}));

import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { defaultDeviceCreationLimiter } from '../src/utils/deviceCreationLimiter.js';
import { defaultFlagIpDeduper } from '../src/utils/resolveIpDeduper.js';

function makeApp(broadcastReportRemoved = vi.fn()) {
  return createApp({
    broadcastReportRemoved,
    rateLimiters: createRateLimiters({
      global: { limit: 1000 },
      vote: { limit: 1000 },
      admin: { limit: 1000 },
    }),
  });
}

describe('Part 4: Auto-hide & moderation audit log', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultDeviceCreationLimiter.reset();
    defaultFlagIpDeduper.reset();
  });

  it('rejects duplicate flag from the same device (409) without incrementing count', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp(broadcastReportRemoved);
    const devId = '11111111-1111-4111-8111-111111111111';

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] });
    const mockClient = {
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 10, stop_id: 24, is_hidden: false, admin_reviewed: false, is_expired: false }],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // ON CONFLICT DO NOTHING
        .mockResolvedValueOnce({}), // ROLLBACK
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports/10/flag')
      .set('x-device-id', devId);

    expect(res.status).toBe(409);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();
  });

  it('auto-hides report, logs moderation_log, and broadcasts report_removed when unique flags reach threshold', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp(broadcastReportRemoved);
    const devId = '22222222-2222-4222-8222-222222222222';

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] });
    const queries = [];
    const mockClient = {
      query: vi.fn(async (sql, params) => {
        queries.push({ sql, params });
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 10, stop_id: 24, is_hidden: false, admin_reviewed: false, is_expired: false }],
          };
        }
        if (sql.includes('INSERT INTO report_votes')) return { rowCount: 1, rows: [{ report_id: 10 }] };
        if (sql.includes('SELECT COUNT(*)')) return { rowCount: 1, rows: [{ cnt: 3 }] };
        if (sql.includes('UPDATE reports')) return { rowCount: 1, rows: [{ id: 10, abuse_flag_count: 3 }] };
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports/10/flag')
      .set('x-device-id', devId);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      device_id: devId,
      report: { id: 10, abuse_flag_count: 3 },
      auto_hidden: true,
    });
    expect(queries.some((q) => q.sql.includes("hidden_reason = 'auto_flags'"))).toBe(true);
    expect(queries.some((q) => q.sql.includes("VALUES ($1, 'auto_hide', 'system', 'auto_flags')"))).toBe(true);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 10);
  });

  it('does NOT auto-hide again if report was already unhidden (admin_reviewed=true)', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp(broadcastReportRemoved);
    const devId = '33333333-3333-4333-8333-333333333333';

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] });
    const queries = [];
    const mockClient = {
      query: vi.fn(async (sql) => {
        queries.push(sql);
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 10, stop_id: 24, is_hidden: false, admin_reviewed: true, is_expired: false }],
          };
        }
        if (sql.includes('INSERT INTO report_votes')) return { rowCount: 1, rows: [{ report_id: 10 }] };
        if (sql.includes('SELECT COUNT(*)')) return { rowCount: 1, rows: [{ cnt: 4 }] };
        if (sql.includes('UPDATE reports')) return { rowCount: 1, rows: [{ id: 10, abuse_flag_count: 4 }] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports/10/flag')
      .set('x-device-id', devId);

    expect(res.status).toBe(200);
    expect(res.body.auto_hidden).toBe(false);
    expect(queries.some((s) => s.includes('INSERT INTO moderation_log'))).toBe(false);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();
  });

  it('serves paginated moderation logs at GET /api/reports/admin/log with admin auth', async () => {
    const app = makeApp();

    const rUnauth = await request(app).get('/api/reports/admin/log');
    expect(rUnauth.status).toBe(401);

    pool.query
      .mockResolvedValueOnce({ rows: [{ total: 2 }] })
      .mockResolvedValueOnce({
        rows: [
          { id: 2, report_id: 10, action: 'unhide', actor: 'admin', reason: 'valid', created_at: '2026-12-03T04:00:00Z' },
          { id: 1, report_id: 10, action: 'auto_hide', actor: 'system', reason: 'auto_flags', created_at: '2026-12-03T03:00:00Z' },
        ],
      });

    const rOk = await request(app)
      .get('/api/reports/admin/log?limit=10&offset=0')
      .set('x-admin-key', TEST_ADMIN_KEY);

    expect(rOk.status).toBe(200);
    expect(rOk.body.total).toBe(2);
    expect(rOk.body.limit).toBe(10);
    expect(rOk.body.offset).toBe(0);
    expect(rOk.body.logs).toHaveLength(2);
    expect(rOk.body.logs[0].action).toBe('unhide');
  });
});
