import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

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
      adminKey: 'super-secret-admin-key-for-create-tx-tests',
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

function makeApp(broadcastStopReport = vi.fn()) {
  return createApp({
    broadcastStopReport,
    rateLimiters: createRateLimiters({
      global: { limit: 1000 },
      createReport: { limit: 1000 },
    }),
  });
}

describe('Phase 14.1B: createReport transaction, rollback, broadcast, and client release', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultDeviceCreationLimiter.reset();
  });

  it('locks device row, checks quota, inserts on one transaction client, releases client, and broadcasts after COMMIT', async () => {
    const broadcastStopReport = vi.fn();
    const app = makeApp(broadcastStopReport);
    const devId = '11111111-1111-4111-8111-111111111111';
    const sqlLog = [];

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] });
    const mockClient = {
      query: vi.fn(async (sql) => {
        sqlLog.push(sql);
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FROM devices') && sql.includes('FOR UPDATE')) {
          return { rowCount: 1, rows: [{ id: devId, is_blocked: false }] };
        }
        if (sql.includes('COUNT(*)::int AS cnt')) return { rowCount: 1, rows: [{ cnt: 2 }] };
        if (sql.includes('FROM stops')) return { rowCount: 1, rows: [{ id: 24 }] };
        if (sql.includes('INSERT INTO reports')) {
          // Must not broadcast before COMMIT
          expect(broadcastStopReport).not.toHaveBeenCalled();
          return {
            rowCount: 1,
            rows: [{ id: 77, stop_id: 24, category: 'crowding', severity: 'ramai', note: null, upvote_count: 0, abuse_flag_count: 0 }],
          };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports')
      .set('x-device-id', devId)
      .send({ stop_id: 24, category: 'crowding', severity: 'ramai' });

    expect(res.status).toBe(201);
    expect(sqlLog[0]).toBe('BEGIN');
    expect(sqlLog[1]).toContain('FOR UPDATE');
    expect(sqlLog[sqlLog.length - 1]).toBe('COMMIT');
    expect(mockClient.release).toHaveBeenCalledTimes(1);
    expect(broadcastStopReport).toHaveBeenCalledTimes(1);
    expect(broadcastStopReport).toHaveBeenCalledWith(24, expect.objectContaining({ id: 77 }));
  });

  it('rolls back, releases client, and does not broadcast when quota is reached (429)', async () => {
    const broadcastStopReport = vi.fn();
    const app = makeApp(broadcastStopReport);
    const devId = '22222222-2222-4222-8222-222222222222';
    const sqlLog = [];

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] });
    const mockClient = {
      query: vi.fn(async (sql) => {
        sqlLog.push(sql);
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql.includes('FROM devices') && sql.includes('FOR UPDATE')) {
          return { rowCount: 1, rows: [{ id: devId, is_blocked: false }] };
        }
        if (sql.includes('COUNT(*)::int AS cnt')) return { rowCount: 1, rows: [{ cnt: 5 }] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports')
      .set('x-device-id', devId)
      .send({ stop_id: 24, category: 'crowding', severity: 'ramai' });

    expect(res.status).toBe(429);
    expect(sqlLog).toContain('ROLLBACK');
    expect(sqlLog).not.toContain('COMMIT');
    expect(mockClient.release).toHaveBeenCalledTimes(1);
    expect(broadcastStopReport).not.toHaveBeenCalled();
  });

  it('rolls back, releases client, and does not broadcast when COMMIT fails', async () => {
    const broadcastStopReport = vi.fn();
    const app = makeApp(broadcastStopReport);
    const devId = '33333333-3333-4333-8333-333333333333';
    const sqlLog = [];

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] });
    const mockClient = {
      query: vi.fn(async (sql) => {
        sqlLog.push(sql);
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return {};
        if (sql === 'COMMIT') throw new Error('Simulated commit failure');
        if (sql.includes('FROM devices') && sql.includes('FOR UPDATE')) {
          return { rowCount: 1, rows: [{ id: devId, is_blocked: false }] };
        }
        if (sql.includes('COUNT(*)::int AS cnt')) return { rowCount: 1, rows: [{ cnt: 0 }] };
        if (sql.includes('FROM stops')) return { rowCount: 1, rows: [{ id: 24 }] };
        if (sql.includes('INSERT INTO reports')) {
          return {
            rowCount: 1,
            rows: [{ id: 88, stop_id: 24, category: 'crowding', severity: 'ramai', note: null, upvote_count: 0, abuse_flag_count: 0 }],
          };
        }
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    };
    pool.connect.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/reports')
      .set('x-device-id', devId)
      .send({ stop_id: 24, category: 'crowding', severity: 'ramai' });

    expect(res.status).toBe(500);
    expect(sqlLog).toContain('ROLLBACK');
    expect(mockClient.release).toHaveBeenCalledTimes(1);
    expect(broadcastStopReport).not.toHaveBeenCalled();
  });
});
