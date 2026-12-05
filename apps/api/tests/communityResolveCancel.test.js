import http from 'node:http';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';

const TEST_ADMIN_KEY = 'super-secret-admin-key-for-community-tests';

vi.mock('../src/config/env.js', () => {
  const DEFAULT_RATE_LIMITS = Object.freeze({
    globalPerMin: 300,
    reportsPerIpHour: 30,
    votesPerIpHour: 120,
    resolvePerIpHour: 20,
    planPerMin: 60,
    adminFailedPer15Min: 20,
    newDevicesPerIpHour: 60,
  });
  const DEFAULT_MODERATION = Object.freeze({
    autoHideFlagThreshold: 3,
    resolveThreshold: 2,
    resolveIpDedupMin: 10,
    reportCancelWindowSec: 30,
  });
  return {
    DEFAULT_RATE_LIMITS,
    DEFAULT_MODERATION,
    env: {
      nodeEnv: 'test',
      port: 4000,
      databaseUrl: 'postgres://localhost/test',
      corsOrigin: 'http://localhost:3000',
      adminKey: 'super-secret-admin-key-for-community-tests',
      trustProxy: true,
      rateLimits: DEFAULT_RATE_LIMITS,
      moderation: DEFAULT_MODERATION,
    },
    parseTrustProxy: () => true,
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
import { defaultResolveIpDeduper } from '../src/utils/resolveIpDeduper.js';
import { createWebSocketHub } from '../src/ws/index.js';

function makeApp({ broadcastStopReport = vi.fn(), broadcastReportRemoved = vi.fn() } = {}) {
  return createApp({
    broadcastStopReport,
    broadcastReportRemoved,
    trustProxy: 1,
    rateLimiters: createRateLimiters({
      global: { limit: 1000 },
      vote: { limit: 1000 },
      resolve: { limit: 1000 },
      admin: { limit: 1000 },
    }),
  });
}

function waitForMessage(ws) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS timeout')), 2000);
    ws.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString()));
    });
  });
}

describe('Gelombang C: Community resolve, owner self-cancel, and admin reopen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultDeviceCreationLimiter.reset();
    defaultResolveIpDeduper.reset();
  });

  it('allows report owner to resolve immediately, writes moderation_log, and broadcasts report_removed', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp({ broadcastReportRemoved });
    const ownerId = '11111111-1111-4111-8111-111111111111';

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: ownerId, is_blocked: false }] });
    const queries = [];
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql, params) => {
        queries.push({ sql, params });
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 15, stop_id: 24, device_id: ownerId, is_hidden: false, resolved_at: null, is_expired: false }],
          };
        }
        if (sql.includes('INSERT INTO report_votes')) return { rowCount: 1, rows: [{ report_id: 15 }] };
        if (sql.includes('SELECT COUNT(*)')) return { rowCount: 1, rows: [{ cnt: 1 }] };
        if (sql.includes('UPDATE reports')) {
          return {
            rowCount: 1,
            rows: [{ id: 15, stop_id: 24, resolve_count: 1, resolved_at: '2026-12-03T10:00:00Z' }],
          };
        }
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const res = await request(app)
      .post('/api/reports/15/resolve')
      .set('x-device-id', ownerId);

    expect(res.status).toBe(200);
    expect(res.body.resolved).toBe(true);
    expect(res.body.report.resolve_count).toBe(1);
    expect(
      queries.some(
        (q) => q.sql.includes("INSERT INTO moderation_log") && q.params?.[1] === 'resolved_by_reporter'
      )
    ).toBe(true);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 15, 'resolved');
  });

  it('requires 2 unique devices from distinct IPs for non-owner resolve and blocks same-IP spoofing with 429', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp({ broadcastReportRemoved });
    const ownerId = '11111111-1111-4111-8111-111111111111';
    const voterA = '22222222-2222-4222-8222-222222222222';
    const spoofedVoter = '33333333-3333-4333-8333-333333333333';
    const voterB = '44444444-4444-4444-8444-444444444444';

    // 1st non-owner vote from IP 10.0.0.1 -> count 1/2 (not resolved yet)
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: voterA, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 20, stop_id: 24, device_id: ownerId, is_hidden: false, resolved_at: null, is_expired: false }],
          };
        }
        if (sql.includes('INSERT INTO report_votes')) return { rowCount: 1, rows: [{ report_id: 20 }] };
        if (sql.includes('SELECT COUNT(*)')) return { rowCount: 1, rows: [{ cnt: 1 }] };
        if (sql.includes('UPDATE reports')) {
          return { rowCount: 1, rows: [{ id: 20, stop_id: 24, resolve_count: 1, resolved_at: null }] };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const r1 = await request(app)
      .post('/api/reports/20/resolve')
      .set('x-forwarded-for', '10.0.0.1')
      .set('x-device-id', voterA);
    expect(r1.status).toBe(200);
    expect(r1.body.resolved).toBe(false);
    expect(r1.body.report.resolve_count).toBe(1);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();

    // 2nd spoofed UUID from SAME IP 10.0.0.1 -> rejected by IP dedup (429)
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: spoofedVoter, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 20, stop_id: 24, device_id: ownerId, is_hidden: false, resolved_at: null, is_expired: false }],
          };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const rSpoof = await request(app)
      .post('/api/reports/20/resolve')
      .set('x-forwarded-for', '10.0.0.1')
      .set('x-device-id', spoofedVoter);
    expect(rSpoof.status).toBe(429);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();

    // 2nd legitimate voter from DIFFERENT IP 10.0.0.2 -> count 2/2 -> resolved!
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: voterB, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 20, stop_id: 24, device_id: ownerId, is_hidden: false, resolved_at: null, is_expired: false }],
          };
        }
        if (sql.includes('INSERT INTO report_votes')) return { rowCount: 1, rows: [{ report_id: 20 }] };
        if (sql.includes('SELECT COUNT(*)')) return { rowCount: 1, rows: [{ cnt: 2 }] };
        if (sql.includes('UPDATE reports')) {
          return {
            rowCount: 1,
            rows: [{ id: 20, stop_id: 24, resolve_count: 2, resolved_at: '2026-12-03T10:05:00Z' }],
          };
        }
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const r2 = await request(app)
      .post('/api/reports/20/resolve')
      .set('x-forwarded-for', '10.0.0.2')
      .set('x-device-id', voterB);
    expect(r2.status).toBe(200);
    expect(r2.body.resolved).toBe(true);
    expect(r2.body.report.resolve_count).toBe(2);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 20, 'resolved');
  });

  it('rejects duplicate resolve (409) and already-resolved/expired resolve (410)', async () => {
    const app = makeApp();
    const voter = '55555555-5555-4555-8555-555555555555';
    const owner = '11111111-1111-4111-8111-111111111111';

    // Duplicate vote -> 409
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: voter, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 21, stop_id: 24, device_id: owner, is_hidden: false, resolved_at: null, is_expired: false }],
          };
        }
        if (sql.includes('INSERT INTO report_votes')) return { rowCount: 0, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });
    const r409 = await request(app).post('/api/reports/21/resolve').set('x-device-id', voter);
    expect(r409.status).toBe(409);

    // Already resolved -> 410
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: voter, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 21, stop_id: 24, device_id: owner, is_hidden: false, resolved_at: '2026-12-03T10:00:00Z', is_expired: false }],
          };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });
    const r410 = await request(app).post('/api/reports/21/resolve').set('x-device-id', voter);
    expect(r410.status).toBe(410);
  });

  it('handles owner self-cancel within 30s, rejects non-owner (403) and expired cancel window (410)', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp({ broadcastReportRemoved });
    const owner = '66666666-6666-4666-8666-666666666666';
    const stranger = '77777777-7777-4777-8777-777777777777';

    // Non-owner -> 403
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: stranger, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 30, stop_id: 24, device_id: owner, is_hidden: false, resolved_at: null, is_expired: false, within_window: true }],
          };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });
    const r403 = await request(app).delete('/api/reports/30/own').set('x-device-id', stranger);
    expect(r403.status).toBe(403);

    // Owner outside 30s window -> 410
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: owner, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 30, stop_id: 24, device_id: owner, is_hidden: false, resolved_at: null, is_expired: false, within_window: false }],
          };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });
    const rExpired = await request(app).delete('/api/reports/30/own').set('x-device-id', owner);
    expect(rExpired.status).toBe(410);

    // Owner inside 30s window -> 200 soft-hide + audit log + WS broadcast
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: owner, is_blocked: false }] });
    const queries = [];
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        queries.push(sql);
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 30, stop_id: 24, device_id: owner, is_hidden: false, resolved_at: null, is_expired: false, within_window: true }],
          };
        }
        if (sql.includes('UPDATE reports')) {
          return { rowCount: 1, rows: [{ id: 30, stop_id: 24, is_hidden: true, hidden_reason: 'cancelled_by_reporter' }] };
        }
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });
    const rOk = await request(app).delete('/api/reports/30/own').set('x-device-id', owner);
    expect(rOk.status).toBe(200);
    expect(rOk.body.cancelled).toBe(true);
    expect(queries.some((s) => s.includes("hidden_reason = 'cancelled_by_reporter'"))).toBe(true);
    expect(queries.some((s) => s.includes("'cancel_own', 'reporter'"))).toBe(true);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 30, 'cancelled');
  });

  it('allows admin PATCH /:id/reopen to reopen resolved report, write audit log, and broadcast new_report', async () => {
    const broadcastStopReport = vi.fn();
    const app = makeApp({ broadcastStopReport });

    const rUnauth = await request(app).patch('/api/reports/40/reopen');
    expect(rUnauth.status).toBe(401);

    const reopenedRow = {
      id: 40,
      stop_id: 24,
      category: 'disruption',
      severity: 'keterlambatan',
      note: 'Gangguan sinyal',
      upvote_count: 2,
      abuse_flag_count: 0,
      resolve_count: 2,
      is_hidden: false,
      resolved_at: null,
      created_at: '2026-12-03T10:00:00Z',
      expires_at: '2026-12-03T13:00:00Z',
    };
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FOR UPDATE')) {
          return {
            rowCount: 1,
            rows: [{ id: 40, stop_id: 24, is_hidden: false, resolved_at: '2026-12-03T10:15:00Z', not_expired: true }],
          };
        }
        if (sql.includes('UPDATE reports')) return { rowCount: 1, rows: [reopenedRow] };
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const rOk = await request(app)
      .patch('/api/reports/40/reopen')
      .set('x-admin-key', TEST_ADMIN_KEY)
      .send({ reason: 'Masih ada antrean' });

    expect(rOk.status).toBe(200);
    expect(rOk.body.reopened).toBe(true);
    expect(rOk.body.broadcasted).toBe(true);
    expect(broadcastStopReport).toHaveBeenCalledWith(24, reopenedRow);
  });

  it('broadcasts report_removed with reason and reopened new_report over WebSocket hub', async () => {
    const wsHub = createWebSocketHub();
    const server = http.createServer();
    wsHub.attach(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    const client = new WebSocket(wsUrl);
    await new Promise((r) => client.once('open', r));
    const subAck = waitForMessage(client);
    client.send(JSON.stringify({ type: 'subscribe', stopId: 24 }));
    await subAck;

    const pRemoved = waitForMessage(client);
    wsHub.broadcastReportRemoved(24, 901, 'resolved');
    expect(await pRemoved).toEqual({
      type: 'report_removed',
      report_id: 901,
      stop_id: 24,
      reason: 'resolved',
    });

    const pReopened = waitForMessage(client);
    wsHub.broadcastStopReport(24, { id: 901, stop_id: 24, severity: 'ramai' });
    expect(await pReopened).toEqual({
      type: 'new_report',
      stopId: '24',
      data: { id: 901, stop_id: 24, severity: 'ramai' },
    });

    client.close();
    await new Promise((resolve) => server.close(resolve));
  });
});
