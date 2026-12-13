import type { Pool, PoolClient } from 'pg';
import { pool } from '../config/db.js';
import { DEFAULT_CLEANUP, env } from '../config/env.js';

export const CLEANUP_ADVISORY_LOCK_KEY = 741852963;

export interface CleanupLogger {
  log?: (message: string) => void;
  error?: (...args: unknown[]) => void;
}

export interface CleanupResult {
  skipped: boolean;
  deletedReports: number;
  deletedDevices: number;
}

export interface RunCleanupOptions {
  reportRetentionDays?: number;
  deviceRetentionDays?: number;
  dbPool?: Pick<Pool, 'connect'>;
  logger?: CleanupLogger;
}

export interface StartCleanupJobOptions extends RunCleanupOptions {
  intervalMin?: number;
}

export interface CleanupJob {
  tick: () => Promise<void>;
  stop: () => void;
}

/**
 * Deletes expired reports older than reportRetentionDays (report_votes cascades via FK)
 * and inactive non-blocked devices with no remaining reports older than deviceRetentionDays.
 * Guarded by pg_try_advisory_lock so multi-instance deployments do not overlap.
 */
export async function runCleanupOnce({
  reportRetentionDays = env.cleanup?.reportRetentionDays ?? DEFAULT_CLEANUP.reportRetentionDays,
  deviceRetentionDays = env.cleanup?.deviceRetentionDays ?? DEFAULT_CLEANUP.deviceRetentionDays,
  dbPool = pool,
  logger = console,
}: RunCleanupOptions = {}): Promise<CleanupResult> {
  const client: PoolClient = await dbPool.connect();
  let lockAcquired = false;
  try {
    const lockRes = await client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [CLEANUP_ADVISORY_LOCK_KEY]
    );
    lockAcquired = Boolean(lockRes.rows?.[0]?.locked);
    if (!lockAcquired) {
      return { skipped: true, deletedReports: 0, deletedDevices: 0 };
    }

    // 1. Delete reports expired more than N days ago (report_votes has ON DELETE CASCADE)
    const repRes = await client.query<Record<string, unknown>>(
      `DELETE FROM reports
       WHERE expires_at < NOW() - make_interval(days => $1::int)`,
      [reportRetentionDays]
    );
    const deletedReports = repRes.rowCount || 0;

    // 2. Delete inactive non-blocked devices with no remaining reports (reports.device_id is ON DELETE RESTRICT)
    const devRes = await client.query<Record<string, unknown>>(
      `DELETE FROM devices d
       WHERE d.is_blocked = FALSE
         AND d.last_seen_at < NOW() - make_interval(days => $1::int)
         AND NOT EXISTS (
           SELECT 1 FROM reports r WHERE r.device_id = d.id
         )`,
      [deviceRetentionDays]
    );
    const deletedDevices = devRes.rowCount || 0;

    if (deletedReports > 0 || deletedDevices > 0) {
      logger.log?.(
        `[cleanup] Removed ${deletedReports} expired report(s) and ${deletedDevices} inactive device(s).`
      );
    }

    return { skipped: false, deletedReports, deletedDevices };
  } finally {
    if (lockAcquired) {
      await client.query<Record<string, unknown>>('SELECT pg_advisory_unlock($1)', [CLEANUP_ADVISORY_LOCK_KEY]).catch(() => {});
    }
    client.release();
  }
}

export function startCleanupJob({
  intervalMin = env.cleanup?.intervalMin ?? DEFAULT_CLEANUP.intervalMin,
  reportRetentionDays = env.cleanup?.reportRetentionDays ?? DEFAULT_CLEANUP.reportRetentionDays,
  deviceRetentionDays = env.cleanup?.deviceRetentionDays ?? DEFAULT_CLEANUP.deviceRetentionDays,
  dbPool = pool,
  logger = console,
}: StartCleanupJobOptions = {}): CleanupJob {
  const intervalMs = intervalMin * 60 * 1000;
  let running = false;

  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      await runCleanupOnce({ reportRetentionDays, deviceRetentionDays, dbPool, logger });
    } catch (err) {
      logger.error?.('[cleanup] Periodic housekeeping failed:', err instanceof Error ? err.message : err);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(tick, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return {
    tick,
    stop(): void {
      clearInterval(timer);
    },
  };
}
