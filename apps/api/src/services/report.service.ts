import type { QueryResult } from 'pg';
import crypto from 'node:crypto';
import { EXPIRY_MINUTES } from '@transit/shared';
import type { ReportCategory } from '@transit/shared';
import { pool } from '../config/db.js';
import { DEFAULT_MODERATION, env } from '../config/env.js';
import { defaultDeviceCreationLimiter } from '../utils/deviceCreationLimiter.js';
import type { DeviceCreationLimiter } from '../utils/deviceCreationLimiter.js';
import { defaultFlagIpDeduper, defaultResolveIpDeduper } from '../utils/resolveIpDeduper.js';
import type { ResolveIpDeduper } from '../utils/resolveIpDeduper.js';
import { sanitizeReportNote } from '../utils/sanitizeNote.js';
import type {
  AdminReportRow,
  DeviceBasicRow,
  ModerationLogRow,
  ReportCancelStateRow,
  ReportCreateRow,
  ReportDeleteRow,
  ReportFlagStateRow,
  ReportFlagUpdateRow,
  ReportHideRow,
  ReportRateRow,
  ReportReopenRow,
  ReportResolveStateRow,
  ReportResolveUpdateRow,
  ReportReviewUpdateRow,
  ReportUpvoteRow,
  StopIdRow,
  ReportVoteStateRow,
  ReportVoteCreateRow,
  ReportCountRow,
  ReportReopenStateRow,
  ModerationLogCountRow,
} from '../types/db.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isForeignKeyViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    err.code === '23503'
  );
}

export interface ReportServiceError {
  status: number;
  error: string;
}

interface EnsureDeviceSuccess {
  device: DeviceBasicRow;
}

type EnsureDeviceResult = EnsureDeviceSuccess | ReportServiceError;

export interface CreateReportInput {
  stopId: number;
  category: ReportCategory;
  severity: string;
  note?: unknown;
  rawDeviceId?: unknown;
  clientIp?: unknown;
}

interface CreateReportSuccess {
  device_id: string;
  report: ReportCreateRow;
}

type CreateReportResult = CreateReportSuccess | ReportServiceError;

export interface FlagReportOptions {
  autoHideThreshold?: number;
  ipDedupMin?: number;
  ipDeduper?: ResolveIpDeduper;
}

export interface ResolveReportOptions {
  resolveThreshold?: number;
  ipDedupMin?: number;
  ipDeduper?: ResolveIpDeduper;
}

export interface CancelOwnReportOptions {
  cancelWindowSec?: number;
}

export interface ReopenReportOptions {
  reason?: string;
}

export interface ClearReportReviewOptions {
  reason?: string;
}

export interface HideReportOptions {
  isHidden: boolean;
  reason?: string;
}

export interface ListModerationLogsOptions {
  limit?: number;
  offset?: number;
}

export async function ensureDevice(
  rawDeviceId: unknown,
  clientIp: unknown,
  deviceLimiter: DeviceCreationLimiter = defaultDeviceCreationLimiter
): Promise<EnsureDeviceResult> {
  const hasValidUuid = typeof rawDeviceId === 'string' && UUID_RE.test(rawDeviceId.trim());
  const deviceId =
    hasValidUuid && typeof rawDeviceId === 'string' ? rawDeviceId.trim() : crypto.randomUUID();

  if (hasValidUuid) {
    const existing = await pool.query<DeviceBasicRow>(
      `UPDATE devices
       SET last_seen_at = NOW()
       WHERE id = $1::uuid
       RETURNING id, is_blocked`,
      [deviceId]
    );
    if ((existing.rowCount ?? 0) > 0) {
      return { device: existing.rows[0] };
    }
  }

  const limiterIp = typeof clientIp === 'string' ? clientIp : undefined;
  if (deviceLimiter && !deviceLimiter.consume(limiterIp)) {
    return {
      status: 429,
      error: 'Terlalu banyak perangkat baru dari IP ini. Coba lagi nanti.',
    };
  }

  const { rows } = await pool.query<DeviceBasicRow>(
    `INSERT INTO devices (id, last_seen_at)
     VALUES ($1::uuid, NOW())
     ON CONFLICT (id) DO UPDATE SET last_seen_at = NOW()
     RETURNING id, is_blocked`,
    [deviceId]
  );
  return { device: rows[0] };
}

export async function createReport({
  stopId,
  category,
  severity,
  note,
  rawDeviceId,
  clientIp,
}: CreateReportInput): Promise<CreateReportResult> {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if ('error' in deviceRes) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  const sanitized = sanitizeReportNote(note);
  const ttlMinutes = EXPIRY_MINUTES[category];

  // Use one transaction + row-level lock on devices(id) so concurrent POST /api/reports
  // requests from the same device serialize their hourly quota check + INSERT under READ COMMITTED.
  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const lockedDeviceRes = await client.query<DeviceBasicRow>(
      `SELECT id, is_blocked
       FROM devices
       WHERE id = $1::uuid
       FOR UPDATE`,
      [device.id]
    );
    if ((lockedDeviceRes.rowCount ?? 0) === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Perangkat tidak ditemukan' };
    }
    if (lockedDeviceRes.rows[0].is_blocked) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 403, error: 'Perangkat ini diblokir' };
    }

    // FR-14: Rate limit — max 5 reports per device per hour
    const rateRes = await client.query<ReportRateRow>(
      `SELECT COUNT(*)::int AS cnt
       FROM reports
       WHERE device_id = $1::uuid
         AND created_at > NOW() - INTERVAL '1 hour'`,
      [device.id]
    );
    if ((rateRes.rows[0]?.cnt ?? 0) >= 5) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return {
        status: 429,
        error: 'Batas maksimal 5 laporan per jam tercapai. Coba lagi nanti.',
      };
    }

    // Verify stop exists
    const stopCheck = await client.query<StopIdRow>(
      'SELECT id FROM stops WHERE id = $1 AND is_active = TRUE',
      [stopId]
    );
    if ((stopCheck.rowCount ?? 0) === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Stasiun/halte tidak ditemukan' };
    }

    const insertRes = !sanitized.needsReview
      ? await client.query<ReportCreateRow>(
          `INSERT INTO reports (stop_id, device_id, category, severity, note, needs_review, needs_review_reason, expires_at)
           VALUES ($1, $2::uuid, $3, $4, $5, FALSE, NULL, NOW() + make_interval(mins => $6::int))
           RETURNING id, stop_id, category, severity, note, upvote_count, abuse_flag_count, resolve_count, needs_review, created_at, expires_at`,
          [stopId, device.id, category, severity, sanitized.note || null, ttlMinutes]
        )
      : await client.query<ReportCreateRow>(
          `INSERT INTO reports (stop_id, device_id, category, severity, note, needs_review, needs_review_reason, expires_at)
           VALUES ($1, $2::uuid, $3, $4, $5, TRUE, $6, NOW() + make_interval(mins => $7::int))
           RETURNING id, stop_id, category, severity, note, upvote_count, abuse_flag_count, resolve_count, needs_review, created_at, expires_at`,
          [
            stopId,
            device.id,
            category,
            severity,
            sanitized.note || null,
            sanitized.reason,
            ttlMinutes,
          ]
        );

    const created = insertRes.rows[0];
    if (sanitized.needsReview) {
      await client.query<Record<string, unknown>>(
        `INSERT INTO moderation_log (report_id, action, actor, reason)
         VALUES ($1, 'auto_flag', 'system', $2)`,
        [created.id, sanitized.reason]
      );
    }

    await client.query<Record<string, unknown>>('COMMIT');
    return { device_id: device.id, report: created };
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function upvoteReport(
  reportId: number,
  rawDeviceId: unknown,
  clientIp: unknown
): Promise<
  | { device_id: string; report: ReportUpvoteRow }
  | ReportServiceError
> {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if ('error' in deviceRes) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const reportRes = await client.query<ReportVoteStateRow>(
      `SELECT id, is_hidden, resolved_at, (expires_at <= NOW()) AS is_expired
       FROM reports
       WHERE id = $1
       FOR UPDATE`,
      [reportId]
    );
    if (reportRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    if (reportRes.rows[0].is_hidden || reportRes.rows[0].is_expired || reportRes.rows[0].resolved_at) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 410, error: 'Laporan sudah tidak aktif atau kedaluwarsa' };
    }

    const voteRes = await client.query<ReportVoteCreateRow>(
      `INSERT INTO report_votes (report_id, device_id, vote_type)
       VALUES ($1, $2::uuid, 'upvote')
       ON CONFLICT DO NOTHING
       RETURNING report_id`,
      [reportId, device.id]
    );

    if (voteRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 409, error: 'Kamu sudah memberi upvote pada laporan ini' };
    }

    const updRes = await client.query<ReportUpvoteRow>(
      `UPDATE reports
       SET upvote_count = upvote_count + 1
       WHERE id = $1
       RETURNING id, stop_id, upvote_count`,
      [reportId]
    );
    await client.query<Record<string, unknown>>('COMMIT');

    if (updRes.rowCount === 0) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }

    return { device_id: device.id, report: updRes.rows[0] };
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    if (isForeignKeyViolation(err)) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function flagReport(
  reportId: number,
  rawDeviceId: unknown,
  clientIp: unknown,
  {
    autoHideThreshold = env.moderation?.autoHideFlagThreshold ??
      DEFAULT_MODERATION.autoHideFlagThreshold,
    ipDedupMin = env.moderation?.resolveIpDedupMin ??
      DEFAULT_MODERATION.resolveIpDedupMin ??
      10,
    ipDeduper = defaultFlagIpDeduper,
  }: FlagReportOptions = {}
): Promise<
  | {
      device_id: string;
      report: ReportFlagUpdateRow;
      auto_hidden: boolean;
      stop_id: ReportFlagStateRow['stop_id'];
    }
  | ReportServiceError
> {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if ('error' in deviceRes) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  const client = await pool.connect();
  let ipClaimed = false;
  let ipCommitted = false;
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const reportRes = await client.query<ReportFlagStateRow>(
      `SELECT id, stop_id, is_hidden, admin_reviewed, resolved_at, (expires_at <= NOW()) AS is_expired
       FROM reports
       WHERE id = $1
       FOR UPDATE`,
      [reportId]
    );
    if (reportRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    const reportRow = reportRes.rows[0];
    if (reportRow.is_hidden || reportRow.is_expired || reportRow.resolved_at) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 410, error: 'Laporan sudah tidak aktif atau kedaluwarsa' };
    }

    const flagRes = await client.query<ReportVoteCreateRow>(
      `INSERT INTO report_votes (report_id, device_id, vote_type)
       VALUES ($1, $2::uuid, 'abuse_flag')
       ON CONFLICT DO NOTHING
       RETURNING report_id`,
      [reportId, device.id]
    );

    if (flagRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 409, error: 'Kamu sudah melaporkan penyalahgunaan pada laporan ini' };
    }

    if (ipDeduper) {
      if (!ipDeduper.tryClaim(reportId, clientIp)) {
        await client.query<Record<string, unknown>>('ROLLBACK');
        return {
          status: 429,
          error:
            'Laporan penyalahgunaan dari jaringan ini baru saja tercatat untuk laporan ini. Coba lagi nanti.',
        };
      }
      ipClaimed = true;
    }

    const countRes = await client.query<ReportCountRow>(
      `SELECT COUNT(*)::int AS cnt
       FROM report_votes
       WHERE report_id = $1 AND vote_type = 'abuse_flag'`,
      [reportId]
    );
    const uniqueFlagCount = countRes.rows[0]?.cnt ?? 1;
    const shouldAutoHide = !reportRow.admin_reviewed && uniqueFlagCount >= autoHideThreshold;

    let updRes: QueryResult<ReportFlagUpdateRow>;
    if (shouldAutoHide) {
      updRes = await client.query<ReportFlagUpdateRow>(
        `UPDATE reports
         SET abuse_flag_count = $2,
             is_hidden = TRUE,
             hidden_reason = 'auto_flags'
         WHERE id = $1
         RETURNING id, abuse_flag_count`,
        [reportId, uniqueFlagCount]
      );
      await client.query<Record<string, unknown>>(
        `INSERT INTO moderation_log (report_id, action, actor, reason)
         VALUES ($1, 'auto_hide', 'system', 'auto_flags')`,
        [reportId]
      );
    } else {
      updRes = await client.query<ReportFlagUpdateRow>(
        `UPDATE reports
         SET abuse_flag_count = $2
         WHERE id = $1
         RETURNING id, abuse_flag_count`,
        [reportId, uniqueFlagCount]
      );
    }

    await client.query<Record<string, unknown>>('COMMIT');

    if (ipClaimed && ipDeduper) {
      ipDeduper.commitClaim(reportId, clientIp, { customWindowMs: ipDedupMin * 60 * 1000 });
      ipCommitted = true;
    }

    if (updRes.rowCount === 0) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }

    return {
      device_id: device.id,
      report: updRes.rows[0],
      auto_hidden: shouldAutoHide,
      stop_id: reportRow.stop_id,
    };
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    if (isForeignKeyViolation(err)) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    throw err;
  } finally {
    if (ipClaimed && !ipCommitted && ipDeduper) {
      ipDeduper.releaseClaim(reportId, clientIp);
    }
    client.release();
  }
}

export async function resolveReport(
  reportId: number,
  rawDeviceId: unknown,
  clientIp: unknown,
  {
    resolveThreshold = env.moderation?.resolveThreshold ??
      DEFAULT_MODERATION.resolveThreshold ??
      2,
    ipDedupMin = env.moderation?.resolveIpDedupMin ??
      DEFAULT_MODERATION.resolveIpDedupMin ??
      10,
    ipDeduper = defaultResolveIpDeduper,
  }: ResolveReportOptions = {}
): Promise<
  | {
      device_id: string;
      report: ReportResolveUpdateRow;
      resolved: boolean;
      threshold: number;
      stop_id: ReportResolveStateRow['stop_id'];
    }
  | ReportServiceError
> {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if ('error' in deviceRes) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  const client = await pool.connect();
  let ipClaimed = false;
  let ipCommitted = false;
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const reportRes = await client.query<ReportResolveStateRow>(
      `SELECT id, stop_id, device_id, is_hidden, resolved_at, (expires_at <= NOW()) AS is_expired
       FROM reports
       WHERE id = $1
       FOR UPDATE`,
      [reportId]
    );
    if (reportRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    const reportRow = reportRes.rows[0];
    if (reportRow.is_hidden || reportRow.is_expired || reportRow.resolved_at) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 410, error: 'Laporan sudah tidak aktif atau sudah ditandai normal' };
    }

    const isOwner = String(reportRow.device_id) === String(device.id);

    if (!isOwner && ipDeduper) {
      if (!ipDeduper.tryClaim(reportId, clientIp)) {
        await client.query<Record<string, unknown>>('ROLLBACK');
        return {
          status: 429,
          error: 'Konfirmasi normal dari jaringan ini baru saja tercatat untuk laporan ini. Coba lagi nanti.',
        };
      }
      ipClaimed = true;
    }

    const voteRes = await client.query<ReportVoteCreateRow>(
      `INSERT INTO report_votes (report_id, device_id, vote_type)
       VALUES ($1, $2::uuid, 'resolve')
       ON CONFLICT DO NOTHING
       RETURNING report_id`,
      [reportId, device.id]
    );
    if (voteRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 409, error: 'Kamu sudah mengonfirmasi bahwa kondisi sudah normal' };
    }

    const countRes = await client.query<ReportCountRow>(
      `SELECT COUNT(*)::int AS cnt
       FROM report_votes
       WHERE report_id = $1 AND vote_type = 'resolve'`,
      [reportId]
    );
    const uniqueResolveCount = countRes.rows[0]?.cnt ?? 1;
    const shouldResolve = isOwner || uniqueResolveCount >= resolveThreshold;

    let updRes: QueryResult<ReportResolveUpdateRow>;
    if (shouldResolve) {
      const resolveReason = isOwner ? 'resolved_by_reporter' : 'community_resolved';
      updRes = await client.query<ReportResolveUpdateRow>(
        `UPDATE reports
         SET resolve_count = $2,
             resolved_at = NOW()
         WHERE id = $1
         RETURNING id, stop_id, resolve_count, resolved_at`,
        [reportId, uniqueResolveCount]
      );
      await client.query<Record<string, unknown>>(
        `INSERT INTO moderation_log (report_id, action, actor, reason)
         VALUES ($1, 'resolve', 'system', $2)`,
        [reportId, resolveReason]
      );
    } else {
      updRes = await client.query<ReportResolveUpdateRow>(
        `UPDATE reports
         SET resolve_count = $2
         WHERE id = $1
         RETURNING id, stop_id, resolve_count, resolved_at`,
        [reportId, uniqueResolveCount]
      );
    }

    await client.query<Record<string, unknown>>('COMMIT');

    if (ipClaimed && ipDeduper) {
      ipDeduper.commitClaim(reportId, clientIp, { customWindowMs: ipDedupMin * 60 * 1000 });
      ipCommitted = true;
    }

    if (updRes.rowCount === 0) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }

    return {
      device_id: device.id,
      report: updRes.rows[0],
      resolved: shouldResolve,
      threshold: resolveThreshold,
      stop_id: reportRow.stop_id,
    };
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    if (isForeignKeyViolation(err)) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    throw err;
  } finally {
    if (ipClaimed && !ipCommitted && ipDeduper) {
      ipDeduper.releaseClaim(reportId, clientIp);
    }
    client.release();
  }
}

export async function cancelOwnReport(
  reportId: number,
  rawDeviceId: unknown,
  clientIp: unknown,
  {
    cancelWindowSec = env.moderation?.reportCancelWindowSec ??
      DEFAULT_MODERATION.reportCancelWindowSec ??
      30,
  }: CancelOwnReportOptions = {}
): Promise<
  | {
      device_id: string;
      cancelled: true;
      id: number;
      stop_id: ReportCancelStateRow['stop_id'];
    }
  | ReportServiceError
> {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if ('error' in deviceRes) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const reportRes = await client.query<ReportCancelStateRow>(
      `SELECT id, stop_id, device_id, is_hidden, resolved_at,
              (expires_at <= NOW()) AS is_expired,
              (EXTRACT(EPOCH FROM (NOW() - created_at)) <= $2) AS within_window
       FROM reports
       WHERE id = $1
       FOR UPDATE`,
      [reportId, cancelWindowSec]
    );
    if (reportRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }

    const reportRow = reportRes.rows[0];
    if (String(reportRow.device_id) !== String(device.id)) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 403, error: 'Hanya pembuat laporan yang dapat membatalkan laporan ini' };
    }
    if (reportRow.is_hidden || reportRow.is_expired || reportRow.resolved_at) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 410, error: 'Laporan sudah tidak aktif' };
    }
    if (!reportRow.within_window) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return {
        status: 410,
        error: `Batas waktu ${cancelWindowSec} detik untuk membatalkan laporan sudah lewat. Gunakan tombol "Sudah normal" bila kondisi sudah pulih.`,
      };
    }

    await client.query<Record<string, unknown>>(
      `UPDATE reports
       SET is_hidden = TRUE,
           hidden_reason = 'cancelled_by_reporter'
       WHERE id = $1
       RETURNING id, stop_id, is_hidden, hidden_reason`,
      [reportId]
    );
    await client.query<Record<string, unknown>>(
      `INSERT INTO moderation_log (report_id, action, actor, reason)
       VALUES ($1, 'cancel_own', 'reporter', 'cancelled_within_window')`,
      [reportId]
    );

    await client.query<Record<string, unknown>>('COMMIT');
    return {
      device_id: device.id,
      cancelled: true,
      id: reportId,
      stop_id: reportRow.stop_id,
    };
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function reopenReport(
  reportId: number,
  { reason = 'Reopened by admin' }: ReopenReportOptions = {}
): Promise<{ report: ReportReopenRow; is_active: boolean } | ReportServiceError> {
  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const checkRes = await client.query<ReportReopenStateRow>(
      `SELECT id, stop_id, is_hidden, resolved_at, (expires_at > NOW()) AS not_expired
       FROM reports
       WHERE id = $1
       FOR UPDATE`,
      [reportId]
    );
    if (checkRes.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    const existing = checkRes.rows[0];
    if (!existing.resolved_at) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return { status: 400, error: 'Laporan belum berstatus selesai (resolved)' };
    }

    const upd = await client.query<ReportReopenRow>(
      `UPDATE reports
       SET resolved_at = NULL
       WHERE id = $1
       RETURNING id, stop_id, category, severity, note, upvote_count, abuse_flag_count, resolve_count,
                 is_hidden, resolved_at, created_at, expires_at`,
      [reportId]
    );
    await client.query<Record<string, unknown>>(
      `INSERT INTO moderation_log (report_id, action, actor, reason)
       VALUES ($1, 'reopen', 'admin', $2)`,
      [reportId, reason || 'Reopened by admin']
    );

    await client.query<Record<string, unknown>>('COMMIT');
    const report = upd.rows[0];
    return {
      report,
      is_active: !report.is_hidden && Boolean(existing.not_expired),
    };
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function clearReportReview(
  reportId: number,
  { reason = 'Reviewed by admin' }: ClearReportReviewOptions = {}
): Promise<ReportReviewUpdateRow | null> {
  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');
    const upd = await client.query<ReportReviewUpdateRow>(
      `UPDATE reports
       SET needs_review = FALSE,
           needs_review_reason = NULL,
           admin_reviewed = TRUE
       WHERE id = $1
       RETURNING id, stop_id, needs_review, needs_review_reason, admin_reviewed`,
      [reportId]
    );
    if (upd.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return null;
    }
    await client.query<Record<string, unknown>>(
      `INSERT INTO moderation_log (report_id, action, actor, reason)
       VALUES ($1, 'clear_review', 'admin', $2)`,
      [reportId, reason || 'Reviewed by admin']
    );
    await client.query<Record<string, unknown>>('COMMIT');
    return upd.rows[0];
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listAdminReports(): Promise<AdminReportRow[]> {
  const { rows } = await pool.query<AdminReportRow>(
    `SELECT r.id, r.stop_id, s.name AS stop_name, s.mode AS stop_mode,
            r.category, r.severity, r.note, r.upvote_count, r.abuse_flag_count, r.resolve_count,
            r.is_hidden, r.hidden_reason, r.admin_reviewed, r.needs_review, r.needs_review_reason,
            r.resolved_at, r.created_at, r.expires_at
     FROM reports r
     JOIN stops s ON s.id = r.stop_id
     ORDER BY r.needs_review DESC, r.abuse_flag_count DESC, r.created_at DESC
     LIMIT 100`
  );
  return rows;
}

export async function hideReport(
  reportId: number,
  { isHidden, reason }: HideReportOptions
): Promise<ReportHideRow | null> {
  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const upd = isHidden
      ? await client.query<ReportHideRow>(
          `UPDATE reports
           SET is_hidden = TRUE, hidden_reason = $2
           WHERE id = $1
           RETURNING id, stop_id, is_hidden, hidden_reason`,
          [reportId, reason]
        )
      : await client.query<ReportHideRow>(
          `UPDATE reports
           SET is_hidden = FALSE, hidden_reason = NULL, admin_reviewed = TRUE
           WHERE id = $1
           RETURNING id, stop_id, is_hidden, hidden_reason`,
          [reportId]
        );

    if (upd.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return null;
    }

    await client.query<Record<string, unknown>>(
      `INSERT INTO moderation_log (report_id, action, actor, reason)
       VALUES ($1, $2, 'admin', $3)`,
      [reportId, isHidden ? 'hide' : 'unhide', reason || null]
    );

    await client.query<Record<string, unknown>>('COMMIT');
    return upd.rows[0];
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteReport(
  reportId: number,
  { reason = 'Deleted by admin' }: ReopenReportOptions = {}
): Promise<ReportDeleteRow | null> {
  const client = await pool.connect();
  try {
    await client.query<Record<string, unknown>>('BEGIN');

    const del = await client.query<ReportDeleteRow>(
      'DELETE FROM reports WHERE id = $1 RETURNING id, stop_id',
      [reportId]
    );
    if (del.rowCount === 0) {
      await client.query<Record<string, unknown>>('ROLLBACK');
      return null;
    }

    await client.query<Record<string, unknown>>(
      `INSERT INTO moderation_log (report_id, action, actor, reason)
       VALUES ($1, 'delete', 'admin', $2)`,
      [reportId, reason]
    );

    await client.query<Record<string, unknown>>('COMMIT');
    return del.rows[0];
  } catch (err) {
    await client.query<Record<string, unknown>>('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listModerationLogs({
  limit = 50,
  offset = 0,
}: ListModerationLogsOptions = {}): Promise<{
  total: number;
  limit: number;
  offset: number;
  logs: ModerationLogRow[];
}> {
  const [countRes, rowsRes] = await Promise.all([
    pool.query<ModerationLogCountRow>('SELECT COUNT(*)::int AS total FROM moderation_log'),
    pool.query<ModerationLogRow>(
      `SELECT id, report_id, action, actor, reason, created_at
       FROM moderation_log
       ORDER BY created_at DESC, id DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
  ]);

  return {
    total: countRes.rows[0]?.total ?? 0,
    limit,
    offset,
    logs: rowsRes.rows,
  };
}
