import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

// FR-1 & FR-2: List or search stops by name and optional mode ('krl' | 'transjakarta')
router.get('/', async (req, res, next) => {
  try {
    const { q, mode, limit = 100 } = req.query;
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const params = [];
    const where = ['is_active = TRUE'];

    if (mode === 'krl' || mode === 'transjakarta') {
      params.push(mode);
      where.push(`mode = $${params.length}`);
    }
    if (typeof q === 'string' && q.trim().length > 0) {
      params.push(`%${q.trim().toLowerCase()}%`);
      where.push(`LOWER(name) LIKE $${params.length}`);
    }

    params.push(safeLimit);
    const sql = `
      SELECT id, external_id, code, name, mode, latitude, longitude, metadata
      FROM stops
      WHERE ${where.join(' AND ')}
      ORDER BY mode, name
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
      SELECT
        id, external_id, code, name, mode, latitude, longitude, metadata,
        ROUND(ST_Distance(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography))::int AS distance_m
      FROM stops
      WHERE is_active = TRUE
        AND ST_DWithin(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
      ORDER BY distance_m ASC
      LIMIT $4
    `;
    const { rows } = await pool.query(sql, [lng, lat, radius, limit]);
    res.json({ count: rows.length, stops: rows });
  } catch (err) {
    next(err);
  }
});

// Stop detail + active community reports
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

    // FR-13: Station status summary from reports in the last 30 minutes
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
