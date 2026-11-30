import { Router } from 'express';
import crypto from 'node:crypto';
import { pool } from '../config/db.js';

const VALID_SEVERITIES = {
  crowding: new Set(['lengang', 'ramai', 'penuh_sesak']),
  disruption: new Set(['keterlambatan', 'jalur_terganggu', 'lainnya']),
};

const EXPIRY_MINUTES = {
  crowding: 60,
  disruption: 180,
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ensureDevice(rawDeviceId) {
  const deviceId = typeof rawDeviceId === 'string' && UUID_RE.test(rawDeviceId.trim())
    ? rawDeviceId.trim()
    : crypto.randomUUID();

  const { rows } = await pool.query(
    `INSERT INTO devices (id, last_seen_at)
     VALUES ($1::uuid, NOW())
     ON CONFLICT (id) DO UPDATE SET last_seen_at = NOW()
     RETURNING id, is_blocked`,
    [deviceId]
  );
  return rows[0];
}

export function createReportsRouter(broadcastStopReport) {
  const router = Router();

  // FR-9, FR-11, FR-14, FR-15, FR-16: Submit a community report (guest device)
  router.post('/', async (req, res, next) => {
    try {
      const stopId = parseInt(req.body?.stop_id, 10);
      const category = String(req.body?.category || '').trim();
      const severity = String(req.body?.severity || '').trim();
      const rawNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

      if (Number.isNaN(stopId)) {
        return res.status(400).json({ error: 'stop_id harus berupa angka yang valid' });
      }
      if (!VALID_SEVERITIES[category] || !VALID_SEVERITIES[category].has(severity)) {
        return res.status(400).json({ error: 'category atau severity tidak valid' });
      }
      if (rawNote.length > 140) {
        return res.status(400).json({ error: 'Catatan maksimal 140 karakter' });
      }

      const device = await ensureDevice(req.header('x-device-id'));
      if (device.is_blocked) {
        return res.status(403).json({ error: 'Perangkat ini diblokir' });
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
        return res.status(429).json({
          error: 'Batas maksimal 5 laporan per jam tercapai. Coba lagi nanti.',
        });
      }

      // Verify stop exists
      const stopCheck = await pool.query('SELECT id FROM stops WHERE id = $1 AND is_active = TRUE', [stopId]);
      if (stopCheck.rowCount === 0) {
        return res.status(404).json({ error: 'Stasiun/halte tidak ditemukan' });
      }

      const ttlMinutes = EXPIRY_MINUTES[category];
      const insertRes = await pool.query(
        `INSERT INTO reports (stop_id, device_id, category, severity, note, expires_at)
         VALUES ($1, $2::uuid, $3, $4, $5, NOW() + ($6 || ' minutes')::interval)
         RETURNING id, stop_id, category, severity, note, upvote_count, abuse_flag_count, created_at, expires_at`,
        [stopId, device.id, category, severity, rawNote || null, String(ttlMinutes)]
      );

      const report = insertRes.rows[0];
      if (typeof broadcastStopReport === 'function') {
        broadcastStopReport(stopId, report);
      }

      res.status(201).json({ device_id: device.id, report });
    } catch (err) {
      next(err);
    }
  });

  // FR-12: Upvote a report (1 vote per device per report)
  router.post('/:id/upvote', async (req, res, next) => {
    const client = await pool.connect();
    try {
      const reportId = parseInt(req.params.id, 10);
      if (Number.isNaN(reportId)) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const device = await ensureDevice(req.header('x-device-id'));

      await client.query('BEGIN');
      const voteRes = await client.query(
        `INSERT INTO report_votes (report_id, device_id, vote_type)
         VALUES ($1, $2::uuid, 'upvote')
         ON CONFLICT DO NOTHING
         RETURNING report_id`,
        [reportId, device.id]
      );

      if (voteRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Kamu sudah memberi upvote pada laporan ini' });
      }

      const updRes = await client.query(
        `UPDATE reports
         SET upvote_count = upvote_count + 1
         WHERE id = $1
         RETURNING id, stop_id, upvote_count`,
        [reportId]
      );
      await client.query('COMMIT');

      if (updRes.rowCount === 0) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }

      res.json({ device_id: device.id, report: updRes.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      next(err);
    } finally {
      client.release();
    }
  });

  // FR-17: Report abuse on a report (1 flag per device per report)
  router.post('/:id/flag', async (req, res, next) => {
    const client = await pool.connect();
    try {
      const reportId = parseInt(req.params.id, 10);
      if (Number.isNaN(reportId)) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const device = await ensureDevice(req.header('x-device-id'));

      await client.query('BEGIN');
      const flagRes = await client.query(
        `INSERT INTO report_votes (report_id, device_id, vote_type)
         VALUES ($1, $2::uuid, 'abuse_flag')
         ON CONFLICT DO NOTHING
         RETURNING report_id`,
        [reportId, device.id]
      );

      if (flagRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Kamu sudah melaporkan penyalahgunaan pada laporan ini' });
      }

      const updRes = await client.query(
        `UPDATE reports
         SET abuse_flag_count = abuse_flag_count + 1
         WHERE id = $1
         RETURNING id, abuse_flag_count`,
        [reportId]
      );
      await client.query('COMMIT');

      if (updRes.rowCount === 0) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }

      res.json({ device_id: device.id, report: updRes.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      next(err);
    } finally {
      client.release();
    }
  });

  // FR-17: List reports for admin moderation (sorted by abuse flags, then newest)
  router.get('/admin', async (req, res, next) => {
    try {
      const adminKey = process.env.ADMIN_KEY;
      if (!adminKey || req.header('x-admin-key') !== adminKey) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const { rows } = await pool.query(
        `SELECT r.id, r.stop_id, s.name AS stop_name, s.mode AS stop_mode,
                r.category, r.severity, r.note, r.upvote_count, r.abuse_flag_count,
                r.is_hidden, r.hidden_reason, r.created_at, r.expires_at
         FROM reports r
         JOIN stops s ON s.id = r.stop_id
         ORDER BY r.abuse_flag_count DESC, r.created_at DESC
         LIMIT 100`
      );
      res.json({ count: rows.length, reports: rows });
    } catch (err) {
      next(err);
    }
  });

  // FR-17: Simple admin moderation endpoint to hide/unhide a report
  router.patch('/:id/hide', async (req, res, next) => {
    try {
      const adminKey = process.env.ADMIN_KEY;
      if (!adminKey || req.header('x-admin-key') !== adminKey) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const reportId = parseInt(req.params.id, 10);
      if (Number.isNaN(reportId)) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const hidden = req.body?.is_hidden !== false;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Moderated by admin';
      const upd = await pool.query(
        `UPDATE reports SET is_hidden = $2, hidden_reason = $3
         WHERE id = $1
         RETURNING id, is_hidden, hidden_reason`,
        [reportId, hidden, hidden ? reason : null]
      );
      if (upd.rowCount === 0) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }
      res.json({ report: upd.rows[0] });
    } catch (err) {
      next(err);
    }
  });

  // FR-17: Permanent delete report (admin)
  router.delete('/:id', async (req, res, next) => {
    try {
      const adminKey = process.env.ADMIN_KEY;
      if (!adminKey || req.header('x-admin-key') !== adminKey) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const reportId = parseInt(req.params.id, 10);
      if (Number.isNaN(reportId)) {
        return res.status(400).json({ error: 'ID laporan tidak valid' });
      }

      const del = await pool.query('DELETE FROM reports WHERE id = $1 RETURNING id', [reportId]);
      if (del.rowCount === 0) {
        return res.status(404).json({ error: 'Laporan tidak ditemukan' });
      }
      res.json({ deleted: true, id: reportId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
