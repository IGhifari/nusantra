import { Router } from 'express';
import { findNearbyStops, getStopDetail, listStops } from '../services/stop.service.js';
import { parsePositiveIntId } from '../utils/validators.js';

const router = Router();

// FR-1 & FR-2: List or search stops by name, mode, and optional has_reports=true
router.get('/', async (req, res, next) => {
  try {
    const { q, mode, has_reports, limit = 100 } = req.query;
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 1000);
    const hasReports = has_reports === 'true' || has_reports === '1';

    const rows = await listStops({ q, mode, hasReports, limit: safeLimit });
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

    const rows = await findNearbyStops({ lat, lng, radius, limit });
    res.json({ count: rows.length, stops: rows });
  } catch (err) {
    next(err);
  }
});

// Stop detail + active community reports + FR-13 summary
router.get('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (id === null) {
      return res.status(400).json({ error: 'Invalid stop id' });
    }

    const detail = await getStopDetail(id);
    if (!detail) {
      return res.status(404).json({ error: 'Stop not found' });
    }

    res.json(detail);
  } catch (err) {
    next(err);
  }
});

export default router;
