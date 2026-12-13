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
      adminKey: 'super-secret-admin-key-for-flag-abuse-tests',
      trustProxy: 1,
      rateLimits: DEFAULT_RATE_LIMITS,
      moderation: DEFAULT_MODERATION,
    },
    parseTrustProxy: () => 1,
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
import {
  createResolveIpDeduper,
  defaultFlagIpDeduper,
  defaultResolveIpDeduper,
} from '../src/utils/resolveIpDeduper.js';

function makeApp(broadcastReportRemoved = vi.fn()) {
  return createApp({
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

function makeFlagClient({ flagCount, failOnCommit = false, delayBeforeCommitMs = 0, rolledBackRef = null } = {}) {
  return {
    query: vi.fn(async (sql) => {
      if (sql === 'BEGIN') return {};
      if (sql === 'ROLLBACK') {
        if (rolledBackRef) rolledBackRef.rolledBack = true;
        return {};
      }
      if (sql === 'COMMIT') {
        if (delayBeforeCommitMs > 0) {
          await new Promise((r) => setTimeout(r, delayBeforeCommitMs));
        }
        if (failOnCommit) throw new Error('Simulated DB commit failure');
        return {};
      }
      if (sql.includes('FOR UPDATE')) {
        return {
          rowCount: 1,
          rows: [{ id: 42, stop_id: 24, is_hidden: false, admin_reviewed: false, resolved_at: null, is_expired: false }],
        };
      }
      if (sql.includes('INSERT INTO report_votes')) return { rowCount: 1, rows: [{ report_id: 42 }] };
      if (sql.includes('SELECT COUNT(*)')) return { rowCount: 1, rows: [{ cnt: flagCount }] };
      if (sql.includes('UPDATE reports')) return { rowCount: 1, rows: [{ id: 42, abuse_flag_count: flagCount }] };
      if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
      return { rowCount: 0, rows: [] };
    }),
    release: vi.fn(),
  };
}

describe('Phase 13.2: Community abuse-flag Sybil protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultDeviceCreationLimiter.reset();
    defaultFlagIpDeduper.reset();
    defaultResolveIpDeduper.reset();
  });

  it('blocks duplicate flag attempts from the same IP with spoofed UUIDs (429) while allowing distinct IPs to reach auto-hide', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = makeApp(broadcastReportRemoved);
    const dev1 = '11111111-1111-4111-8111-111111111111';
    const spoofedDev = '22222222-2222-4222-8222-222222222222';
    const dev2 = '33333333-3333-4333-8333-333333333333';
    const dev3 = '44444444-4444-4444-8444-444444444444';

    // 1st flag from 198.51.100.1 -> 200 (count 1/3)
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: dev1, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce(makeFlagClient({ flagCount: 1 }));
    const r1 = await request(app)
      .post('/api/reports/42/flag')
      .set('x-forwarded-for', '198.51.100.1')
      .set('x-device-id', dev1);
    expect(r1.status).toBe(200);
    expect(r1.body.auto_hidden).toBe(false);

    // 2nd flag from SAME IP 198.51.100.1 with DIFFERENT spoofed UUID -> 429 + ROLLBACK
    const rollbackState = { rolledBack: false };
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: spoofedDev, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce(makeFlagClient({ flagCount: 2, rolledBackRef: rollbackState }));
    const rSpoof = await request(app)
      .post('/api/reports/42/flag')
      .set('x-forwarded-for', '198.51.100.1')
      .set('x-device-id', spoofedDev);
    expect(rSpoof.status).toBe(429);
    expect(rollbackState.rolledBack).toBe(true);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();

    // Legitimate independent clients from distinct IPs reach threshold 3 -> auto_hidden=true + WS broadcast
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: dev2, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce(makeFlagClient({ flagCount: 2 }));
    const r2 = await request(app)
      .post('/api/reports/42/flag')
      .set('x-forwarded-for', '198.51.100.2')
      .set('x-device-id', dev2);
    expect(r2.status).toBe(200);
    expect(r2.body.auto_hidden).toBe(false);

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: dev3, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce(makeFlagClient({ flagCount: 3 }));
    const r3 = await request(app)
      .post('/api/reports/42/flag')
      .set('x-forwarded-for', '198.51.100.3')
      .set('x-device-id', dev3);
    expect(r3.status).toBe(200);
    expect(r3.body.auto_hidden).toBe(true);
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 42);
  });

  it('prevents concurrent same-IP spoofed flag requests from bypassing IP deduplication', async () => {
    const app = makeApp();
    const devA = '55555555-5555-4555-8555-555555555555';
    const devB = '66666666-6666-4666-8666-666666666666';

    pool.query
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devA, is_blocked: false }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devB, is_blocked: false }] });
    pool.connect
      .mockResolvedValueOnce(makeFlagClient({ flagCount: 1, delayBeforeCommitMs: 40 }))
      .mockResolvedValueOnce(makeFlagClient({ flagCount: 2, delayBeforeCommitMs: 40 }));

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/reports/42/flag')
        .set('x-forwarded-for', '198.51.100.77')
        .set('x-device-id', devA),
      request(app)
        .post('/api/reports/42/flag')
        .set('x-forwarded-for', '198.51.100.77')
        .set('x-device-id', devB),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 429]);
  });

  it('releases IP deduplication claim when a DB transaction fails before commit', async () => {
    const app = makeApp();
    const dev1 = '77777777-7777-4777-8777-777777777777';

    // First attempt fails on COMMIT -> 500, must NOT consume IP dedup slot
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: dev1, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce(makeFlagClient({ flagCount: 1, failOnCommit: true }));
    const rFail = await request(app)
      .post('/api/reports/42/flag')
      .set('x-forwarded-for', '198.51.100.88')
      .set('x-device-id', dev1);
    expect(rFail.status).toBe(500);

    // Retry from the same IP must still be allowed (200)
    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: dev1, is_blocked: false }] });
    pool.connect.mockResolvedValueOnce(makeFlagClient({ flagCount: 1 }));
    const rRetry = await request(app)
      .post('/api/reports/42/flag')
      .set('x-forwarded-for', '198.51.100.88')
      .set('x-device-id', dev1);
    expect(rRetry.status).toBe(200);
  });

  it('expires deduplication entries after TTL and strictly bounds storage to maxEntries', () => {
    const deduper = createResolveIpDeduper({ windowMs: 1_000, maxEntries: 3 });

    expect(deduper.tryClaim(1, '10.0.0.1', { now: 100 })).toBe(true);
    // In-flight blocks concurrent claim
    expect(deduper.tryClaim(1, '10.0.0.1', { now: 100 })).toBe(false);
    deduper.commitClaim(1, '10.0.0.1', { now: 100 });
    expect(deduper.isDuplicate(1, '10.0.0.1', { now: 500 })).toBe(true);

    // After TTL expiration, entry is cleared and new claim succeeds
    expect(deduper.isDuplicate(1, '10.0.0.1', { now: 1_101 })).toBe(false);
    expect(deduper.tryClaim(1, '10.0.0.1', { now: 1_101 })).toBe(true);
    deduper.releaseClaim(1, '10.0.0.1');
    expect(deduper.isDuplicate(1, '10.0.0.1', { now: 1_101 })).toBe(false);

    // Strict maxEntries bound fails closed without evicting active unexpired state
    expect(deduper.tryClaim(10, '10.0.0.1', { now: 2_000 })).toBe(true);
    deduper.commitClaim(10, '10.0.0.1', { now: 2_000 });
    expect(deduper.tryClaim(11, '10.0.0.2', { now: 2_000 })).toBe(true);
    deduper.commitClaim(11, '10.0.0.2', { now: 2_000 });
    expect(deduper.tryClaim(12, '10.0.0.3', { now: 2_000 })).toBe(true); // in-flight counts toward bound
    expect(deduper.size()).toBe(3);

    // 4th claim when full with unexpired committed + in-flight entries must fail closed
    expect(deduper.tryClaim(13, '10.0.0.4', { now: 2_000 })).toBe(false);
    expect(deduper.size()).toBe(3);
    // Active entry 10 was NOT evicted
    expect(deduper.isDuplicate(10, '10.0.0.1', { now: 2_000 })).toBe(true);
    deduper.releaseClaim(12, '10.0.0.3');
  });
});
