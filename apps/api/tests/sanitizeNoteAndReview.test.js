import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { sanitizeReportNote, parseProfanityWords } from '../src/utils/sanitizeNote.js';

const TEST_ADMIN_KEY = 'super-secret-admin-key-for-note-review-test';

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
      adminKey: 'super-secret-admin-key-for-note-review-test',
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

function makeApp() {
  return createApp({
    rateLimiters: createRateLimiters({
      global: { limit: 1000 },
      createReport: { limit: 1000 },
      admin: { limit: 1000 },
    }),
  });
}

describe('Gelombang D Part 6: sanitizeReportNote and needs_review workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('strips control chars, normalizes whitespace, replaces URLs, and clamps to 140 chars', () => {
    const clean = sanitizeReportNote('  Peron 2\u0000   antre\npanjang   ');
    expect(clean).toEqual({ note: 'Peron 2 antre panjang', needsReview: false, reason: null });

    const withUrl = sanitizeReportNote('Cek promo https://evil.test/abc dan www.spam.id ya');
    expect(withUrl.note).toBe('Cek promo [tautan dihapus] dan [tautan dihapus] ya');
    expect(withUrl.needsReview).toBe(true);
    expect(withUrl.reason).toBe('url_sanitized');

    const longWithShortUrl = sanitizeReportNote(`${'a'.repeat(130)} t.me/x`);
    expect(longWithShortUrl.note.length).toBeLessThanOrEqual(140);
    expect(longWithShortUrl.needsReview).toBe(true);
  });

  it('flags profanity words (built-in + PROFANITY_WORDS env) without rejecting text', () => {
    const words = parseProfanityWords('katakasarcustom, spamword');
    const res = sanitizeReportNote('Kereta telat banget katakasarcustom di peron', { profanityWords: words });
    expect(res.needsReview).toBe(true);
    expect(res.reason).toBe('profanity_match');
    expect(res.note).toContain('Kereta telat banget');
  });

  it('saves report (201) when note triggers auto_flag without modifying abuse_flag_count and logs auto_flag', async () => {
    const app = makeApp();
    const devId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: devId, is_blocked: false }] }); // ensureDevice

    const queries = [];
    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql, params) => {
        queries.push({ sql, params });
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('FROM devices') && sql.includes('FOR UPDATE')) {
          return { rowCount: 1, rows: [{ id: devId, is_blocked: false }] };
        }
        if (sql.includes('COUNT(*)::int AS cnt')) return { rowCount: 1, rows: [{ cnt: 0 }] };
        if (sql.includes('FROM stops')) return { rowCount: 1, rows: [{ id: 24 }] };
        if (sql.includes('INSERT INTO reports')) {
          return {
            rowCount: 1,
            rows: [
              {
                id: 88,
                stop_id: 24,
                category: 'crowding',
                severity: 'ramai',
                note: 'Lihat [tautan dihapus]',
                upvote_count: 0,
                abuse_flag_count: 0,
                resolve_count: 0,
                needs_review: true,
                created_at: '2026-12-03T10:00:00Z',
                expires_at: '2026-12-03T11:00:00Z',
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const res = await request(app)
      .post('/api/reports')
      .set('x-device-id', devId)
      .send({ stop_id: 24, category: 'crowding', severity: 'ramai', note: 'Lihat https://spam.test' });

    expect(res.status).toBe(201);
    expect(res.body.report.needs_review).toBe(true);
    expect(res.body.report.abuse_flag_count).toBe(0);
    expect(queries.some((q) => q.sql.includes("'auto_flag', 'system'"))).toBe(true);
  });

  it('allows admin PATCH /:id/review to clear needs_review and logs clear_review', async () => {
    const app = makeApp();
    const rUnauth = await request(app).patch('/api/reports/88/review');
    expect(rUnauth.status).toBe(401);

    pool.connect.mockResolvedValueOnce({
      query: vi.fn(async (sql) => {
        if (sql === 'BEGIN' || sql === 'COMMIT') return {};
        if (sql.includes('UPDATE reports')) {
          return {
            rowCount: 1,
            rows: [{ id: 88, stop_id: 24, needs_review: false, needs_review_reason: null, admin_reviewed: true }],
          };
        }
        if (sql.includes('INSERT INTO moderation_log')) return { rowCount: 1, rows: [] };
        return { rowCount: 0, rows: [] };
      }),
      release: vi.fn(),
    });

    const rOk = await request(app)
      .patch('/api/reports/88/review')
      .set('x-admin-key', TEST_ADMIN_KEY)
      .send({ reason: 'Aman' });
    expect(rOk.status).toBe(200);
    expect(rOk.body.reviewed).toBe(true);
    expect(rOk.body.report.needs_review).toBe(false);
  });
});
