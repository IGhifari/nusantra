import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  CLEANUP_ADVISORY_LOCK_KEY,
  runCleanupOnce,
  startCleanupJob,
} from '../src/jobs/cleanup.job.js';
import { buildEnv, DEFAULT_CLEANUP } from '../src/config/env.js';

describe('Part 3: Periodic housekeeping cleanup job', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('acquires advisory lock, deletes only old expired reports and inactive devices without reports, and unlocks', async () => {
    const queries = [];
    const client = {
      query: vi.fn(async (sql, params) => {
        queries.push({ sql, params });
        if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked: true }] };
        if (sql.includes('DELETE FROM reports')) return { rowCount: 4 };
        if (sql.includes('DELETE FROM devices')) return { rowCount: 2 };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const dbPool = { connect: vi.fn().mockResolvedValue(client) };
    const logger = { log: vi.fn(), error: vi.fn() };

    const res = await runCleanupOnce({
      reportRetentionDays: 7,
      deviceRetentionDays: 90,
      dbPool,
      logger,
    });

    expect(res).toEqual({ skipped: false, deletedReports: 4, deletedDevices: 2 });
    expect(queries[0].params).toEqual([CLEANUP_ADVISORY_LOCK_KEY]);
    expect(queries[1].sql).toContain('expires_at < NOW() - make_interval(days => $1::int)');
    expect(queries[1].params).toEqual([7]);
    expect(queries[2].sql).toContain('d.last_seen_at < NOW() - make_interval(days => $1::int)');
    expect(queries[2].sql).toContain('NOT EXISTS');
    expect(queries[2].params).toEqual([90]);
    expect(queries[3].sql).toContain('pg_advisory_unlock');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('skips cleanup when advisory lock is held by another instance', async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({ rows: [{ locked: false }] }),
      release: vi.fn(),
    };
    const dbPool = { connect: vi.fn().mockResolvedValue(client) };

    const res = await runCleanupOnce({ dbPool, logger: { log: vi.fn(), error: vi.fn() } });
    expect(res).toEqual({ skipped: true, deletedReports: 0, deletedDevices: 0 });
    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('catches errors inside scheduled job without crashing and stops cleanly', async () => {
    vi.useFakeTimers();
    const dbPool = { connect: vi.fn().mockRejectedValue(new Error('DB connection lost')) };
    const logger = { log: vi.fn(), error: vi.fn() };

    const job = startCleanupJob({ intervalMin: 1, dbPool, logger });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(logger.error).toHaveBeenCalledTimes(1);

    job.stop();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('parses cleanup env defaults and falls back on invalid values', () => {
    const warn = vi.fn();
    const def = buildEnv(
      { NODE_ENV: 'development', ADMIN_KEY: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6' },
      { warn }
    );
    expect(def.cleanup).toEqual(DEFAULT_CLEANUP);

    const invalid = buildEnv(
      {
        NODE_ENV: 'development',
        ADMIN_KEY: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
        CLEANUP_INTERVAL_MIN: '0',
        REPORT_RETENTION_DAYS: 'abc',
      },
      { warn }
    );
    expect(invalid.cleanup).toEqual(DEFAULT_CLEANUP);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
