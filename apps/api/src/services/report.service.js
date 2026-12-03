import crypto from 'node:crypto';
import { EXPIRY_MINUTES } from '@transit/shared';
import { pool } from '../config/db.js';
import { defaultDeviceCreationLimiter } from '../utils/deviceCreationLimiter.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function ensureDevice(rawDeviceId, clientIp, deviceLimiter = defaultDeviceCreationLimiter) {
  const hasValidUuid = typeof rawDeviceId === 'string' && UUID_RE.test(rawDeviceId.trim());
  const deviceId = hasValidUuid ? rawDeviceId.trim() : crypto.randomUUID();

  if (hasValidUuid) {
    const existing = await pool.query(
      `UPDATE devices
       SET last_seen_at = NOW()
       WHERE id = $1::uuid
       RETURNING id, is_blocked`,
      [deviceId]
    );
    if (existing.rowCount > 0) {
      return { device: existing.rows[0] };
    }
  }

  if (deviceLimiter && !deviceLimiter.consume(clientIp)) {
    return {
      status: 429,
      error: 'Terlalu banyak perangkat baru dari IP ini. Coba lagi nanti.',
    };
  }

  const { rows } = await pool.query(
    `INSERT INTO devices (id, last_seen_at)
     VALUES ($1::uuid, NOW())
     ON CONFLICT (id) DO UPDATE SET last_seen_at = NOW()
     RETURNING id, is_blocked`,
    [deviceId]
  );
  return { device: rows[0] };
}

export async function createReport({ stopId, category, severity, note, rawDeviceId, clientIp }) {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if (deviceRes.error) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  // FR-14: Rate limit — max 5 reports per device per hour
  const rateRes = await pool.query(
    `SELECT COUNT(*)::int AS cnt
     FROM reports
     WHERE device_id = $1::uuid
       AND created_at > NOW() - INTERVAL '1 hour'`,
    [device.id]
  );
  if (rateRes.rows[0].cnt >= 5) {
    return {
      status: 429,
      error: 'Batas maksimal 5 laporan per jam tercapai. Coba lagi nanti.',
    };
  }

  // Verify stop exists
  const stopCheck = await pool.query('SELECT id FROM stops WHERE id = $1 AND is_active = TRUE', [stopId]);
  if (stopCheck.rowCount === 0) {
    return { status: 404, error: 'Stasiun/halte tidak ditemukan' };
  }

  const ttlMinutes = EXPIRY_MINUTES[category];
  const insertRes = await pool.query(
    `INSERT INTO reports (stop_id, device_id, category, severity, note, expires_at)
     VALUES ($1, $2::uuid, $3, $4, $5, NOW() + make_interval(mins => $6::int))
     RETURNING id, stop_id, category, severity, note, upvote_count, abuse_flag_count, created_at, expires_at`,
    [stopId, device.id, category, severity, note || null, ttlMinutes]
  );

  return { device_id: device.id, report: insertRes.rows[0] };
}

async function castReportVote({ reportId, rawDeviceId, clientIp, voteType, conflictError, updateSql }) {
  const deviceRes = await ensureDevice(rawDeviceId, clientIp);
  if (deviceRes.error) return deviceRes;
  const { device } = deviceRes;
  if (device.is_blocked) {
    return { status: 403, error: 'Perangkat ini diblokir' };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const reportRes = await client.query(
      `SELECT id, is_hidden, (expires_at <= NOW()) AS is_expired
       FROM reports
       WHERE id = $1
       FOR UPDATE`,
      [reportId]
    );
    if (reportRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    if (reportRes.rows[0].is_hidden || reportRes.rows[0].is_expired) {
      await client.query('ROLLBACK');
      return { status: 410, error: 'Laporan sudah tidak aktif atau kedaluwarsa' };
    }

    const voteRes = await client.query(
      `INSERT INTO report_votes (report_id, device_id, vote_type)
       VALUES ($1, $2::uuid, $3)
       ON CONFLICT DO NOTHING
       RETURNING report_id`,
      [reportId, device.id, voteType]
    );

    if (voteRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return { status: 409, error: conflictError };
    }

    const updRes = await client.query(updateSql, [reportId]);
    await client.query('COMMIT');

    if (updRes.rowCount === 0) {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }

    return { device_id: device.id, report: updRes.rows[0] };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err?.code === '23503') {
      return { status: 404, error: 'Laporan tidak ditemukan' };
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function upvoteReport(reportId, rawDeviceId, clientIp) {
  return castReportVote({
    reportId,
    rawDeviceId,
    clientIp,
    voteType: 'upvote',
    conflictError: 'Kamu sudah memberi upvote pada laporan ini',
    updateSql: `UPDATE reports
       SET upvote_count = upvote_count + 1
       WHERE id = $1
       RETURNING id, stop_id, upvote_count`,
  });
}

export async function flagReport(reportId, rawDeviceId, clientIp) {
  return castReportVote({
    reportId,
    rawDeviceId,
    clientIp,
    voteType: 'abuse_flag',
    conflictError: 'Kamu sudah melaporkan penyalahgunaan pada laporan ini',
    updateSql: `UPDATE reports
       SET abuse_flag_count = abuse_flag_count + 1
       WHERE id = $1
       RETURNING id, abuse_flag_count`,
  });
}

export async function listAdminReports() {
  const { rows } = await pool.query(
    `SELECT r.id, r.stop_id, s.name AS stop_name, s.mode AS stop_mode,
            r.category, r.severity, r.note, r.upvote_count, r.abuse_flag_count,
            r.is_hidden, r.hidden_reason, r.created_at, r.expires_at
     FROM reports r
     JOIN stops s ON s.id = r.stop_id
     ORDER BY r.abuse_flag_count DESC, r.created_at DESC
     LIMIT 100`
  );
  return rows;
}

export async function hideReport(reportId, { isHidden, reason }) {
  const upd = await pool.query(
    `UPDATE reports SET is_hidden = $2, hidden_reason = $3
     WHERE id = $1
     RETURNING id, stop_id, is_hidden, hidden_reason`,
    [reportId, isHidden, isHidden ? reason : null]
  );
  return upd.rowCount === 0 ? null : upd.rows[0];
}

export async function deleteReport(reportId) {
  const del = await pool.query('DELETE FROM reports WHERE id = $1 RETURNING id, stop_id', [reportId]);
  return del.rowCount === 0 ? null : del.rows[0];
}
