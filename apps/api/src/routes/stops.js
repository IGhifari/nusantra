import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

const LIVE_STATUS_CTE = `
  WITH stop_live AS (
    SELECT
      stop_id,
      COUNT(*)::int AS report_count,
      MAX(created_at) AS latest_at,
      (
        SELECT json_build_object('category', r2.category, 'severity', r2.severity)
        FROM active_reports r2
        WHERE r2.stop_id = ar.stop_id
        GROUP BY r2.category, r2.severity
        ORDER BY SUM(1 + r2.upvote_count) DESC, MAX(r2.created_at) DESC
        LIMIT 1
      ) AS top_report
    FROM active_reports ar
    GROUP BY stop_id
  )
`;

const LIVE_STATUS_SELECT = `
  CASE
    WHEN sl.stop_id IS NULL THEN NULL
    ELSE json_build_object(
      'category', sl.top_report->>'category',
      'severity', sl.top_report->>'severity',
      'report_count', sl.report_count,
      'latest_at', sl.latest_at
    )
  END AS live_status
`;

// FR-1 & FR-2: List or search stops by name, mode, and optional has_reports=true
router.get('/', async (req, res, next) => {
  try {
    const { q, mode, has_reports, limit = 100 } = req.query;
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 1000);
    const params = [];
    const where = ['s.is_active = TRUE'];

    if (mode === 'krl' || mode === 'transjakarta') {
      params.push(mode);
      where.push(`s.mode = $${params.length}`);
    }
    if (typeof q === 'string' && q.trim().length > 0) {
      params.push(`%${q.trim().toLowerCase()}%`);
      where.push(`LOWER(s.name) LIKE $${params.length}`);
    }
    if (has_reports === 'true' || has_reports === '1') {
      where.push('sl.stop_id IS NOT NULL');
    }

    params.push(safeLimit);
    const sql = `
      ${LIVE_STATUS_CTE}
      SELECT
        s.id, s.external_id, s.code, s.name, s.mode, s.latitude, s.longitude, s.metadata,
        ${LIVE_STATUS_SELECT}
      FROM stops s
      LEFT JOIN stop_live sl ON sl.stop_id = s.id
      WHERE ${where.join(' AND ')}
      ORDER BY (sl.stop_id IS NOT NULL) DESC, s.mode, s.name
      LIMIT $${params.length}
    `;
    const { rows } = await pool.query(sql, params);
    res.json({ count: rows.length, stops: rows });
  } catch (err) {
    next(err);
  }
});

// FR-3: Nearest stops using PostGIS ST_DWithin + ST_Distance (in meters)
router.get('/nearby', async (req, res, next) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radius = Math.min(Math.max(parseInt(req.query.radius, 10) || 2000, 100), 10000);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Invalid lat/lng query parameters' });
    }

    const sql = `
      ${LIVE_STATUS_CTE}
      SELECT
        s.id, s.external_id, s.code, s.name, s.mode, s.latitude, s.longitude, s.metadata,
        ROUND(ST_Distance(s.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography))::int AS distance_m,
        ${LIVE_STATUS_SELECT}
      FROM stops s
      LEFT JOIN stop_live sl ON sl.stop_id = s.id
      WHERE s.is_active = TRUE
        AND ST_DWithin(s.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
      ORDER BY distance_m ASC
      LIMIT $4
    `;
    const { rows } = await pool.query(sql, [lng, lat, radius, limit]);
    res.json({ count: rows.length, stops: rows });
  } catch (err) {
    next(err);
  }
});

// Stop detail + active community reports + FR-13 summary
router.get('/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid stop id' });
    }

    const stopRes = await pool.query(
      'SELECT id, external_id, code, name, mode, latitude, longitude, metadata FROM stops WHERE id = $1 AND is_active = TRUE',
      [id]
    );
    if (stopRes.rows.length === 0) {
      return res.status(404).json({ error: 'Stop not found' });
    }

    const reportsRes = await pool.query(
      `SELECT id, category, severity, note, upvote_count, abuse_flag_count, created_at, expires_at
       FROM active_reports
       WHERE stop_id = $1
       ORDER BY (upvote_count * 10 - EXTRACT(EPOCH FROM (NOW() - created_at)) / 60.0) DESC, created_at DESC
       LIMIT 30`,
      [id]
    );

    const recent30 = reportsRes.rows.filter(
      (r) => Date.now() - new Date(r.created_at).getTime() <= 30 * 60 * 1000
    );
    let summary = null;
    if (recent30.length > 0) {
      const freq = new Map();
      for (const r of recent30) {
        freq.set(r.severity, (freq.get(r.severity) || 0) + 1 + r.upvote_count);
      }
      const [topSeverity] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
      summary = {
        dominant_severity: topSeverity,
        recent_count: recent30.length,
        window_minutes: 30,
      };
    }

    res.json({ stop: stopRes.rows[0], summary, reports: reportsRes.rows });
  } catch (err) {
    next(err);
  }
});

export default router;
