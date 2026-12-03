import { pool } from '../config/db.js';
import { DEFAULT_CLEANUP, env } from '../config/env.js';

export const CLEANUP_ADVISORY_LOCK_KEY = 741852963;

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
} = {}) {
  const client = await dbPool.connect();
  let lockAcquired = false;
  try {
    const lockRes = await client.query('SELECT pg_try_advisory_lock($1) AS locked', [
      CLEANUP_ADVISORY_LOCK_KEY,
    ]);
    lockAcquired = Boolean(lockRes.rows?.[0]?.locked);
    if (!lockAcquired) {
      return { skipped: true, deletedReports: 0, deletedDevices: 0 };
    }

    // 1. Delete reports expired more than N days ago (report_votes has ON DELETE CASCADE)
    const repRes = await client.query(
      `DELETE FROM reports
       WHERE expires_at < NOW() - make_interval(days => $1::int)`,
      [reportRetentionDays]
    );
    const deletedReports = repRes.rowCount || 0;

    // 2. Delete inactive non-blocked devices with no remaining reports (reports.device_id is ON DELETE RESTRICT)
    const devRes = await client.query(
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
      await client.query('SELECT pg_advisory_unlock($1)', [CLEANUP_ADVISORY_LOCK_KEY]).catch(() => {});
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
} = {}) {
  const intervalMs = intervalMin * 60 * 1000;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runCleanupOnce({ reportRetentionDays, deviceRetentionDays, dbPool, logger });
    } catch (err) {
      logger.error?.('[cleanup] Periodic housekeeping failed:', err?.message || err);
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
    stop() {
      clearInterval(timer);
    },
  };
}
