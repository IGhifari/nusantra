import { Router } from 'express';
import { resolveRegionParam, resolveRegionsParam } from '../services/region.service.js';
import { decodeStopCursor, findNearbyStops, getStopDetail, listStops, parseBboxParam } from '../services/stop.service.js';
import { parsePositiveIntId } from '../utils/validators.js';

const router = Router();

// FR-1 & FR-2: List or search stops by name, mode, optional has_reports=true, and optional region or regions
router.get('/', async (req, res, next) => {
  try {
    const { q, mode, has_reports, limit = 100, regions, bbox: rawBbox, cursor: rawCursor } = req.query;
    const bboxParsed = parseBboxParam(rawBbox);
    if (bboxParsed.error) {
      return res.status(400).json({ error: bboxParsed.error });
    }
    const cursorParsed = decodeStopCursor(rawCursor);
    if (cursorParsed.error) {
      return res.status(400).json({ error: cursorParsed.error });
    }
    if (cursorParsed.cursor && typeof q === 'string' && q.trim().length > 0) {
      return res.status(400).json({ error: 'Cursor pagination cannot be combined with search query q' });
    }
    let regionCodes: string[] | null = null;
    let allActiveRegions = false;
    if (regions !== undefined && String(regions).trim() !== '') {
      const regionsRes = await resolveRegionsParam(regions, { expandAll: false });
      if (regionsRes.error) {
        return res.status(regionsRes.status || 400).json({ error: regionsRes.error });
      }
      regionCodes = regionsRes.regionCodes!;
      allActiveRegions = Boolean(regionsRes.allActive);
    } else {
      const regionRes = await resolveRegionParam(req.query.region);
      if (regionRes.error) {
        return res.status(regionRes.status || 400).json({ error: regionRes.error });
      }
      regionCodes = [regionRes.regionCode!];
    }

    const safeLimit = Math.min(Math.max(parseInt(String(limit), 10) || 100, 1), 5000);
    const hasReports = has_reports === 'true' || has_reports === '1';

    const result = await listStops({
      q,
      mode,
      hasReports,
      limit: safeLimit,
      regionCodes,
      allActiveRegions,
      bbox: bboxParsed.bbox ?? null,
      cursor: cursorParsed.cursor ?? null,
    });
    res.json({
      count: result.stops.length,
      total_count: result.totalCount,
      has_more: result.hasMore,
      truncated: result.truncated,
      next_cursor: result.nextCursor,
      stops: result.stops,
    });
  } catch (err) {
    next(err);
  }
});

// FR-3: Nearest stops using PostGIS ST_DWithin + ST_Distance (in meters)
router.get('/nearby', async (req, res, next) => {
  try {
    const lat = parseFloat(String(req.query.lat));
    const lng = parseFloat(String(req.query.lng));
    const radius = Math.min(Math.max(parseInt(String(req.query.radius), 10) || 2000, 100), 10000);
    const limit = Math.min(Math.max(parseInt(String(req.query.limit), 10) || 10, 1), 50);

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Invalid lat/lng query parameters' });
    }

    const hasRegion = req.query.region !== undefined && String(req.query.region).trim() !== '';
    const hasRegions = req.query.regions !== undefined && String(req.query.regions).trim() !== '';

    if (hasRegion && hasRegions) {
      return res.status(400).json({
        error: 'Gunakan salah satu parameter region atau regions, bukan keduanya.',
      });
    }

    let regionCodes: string[];
    let allActiveRegions = false;
    if (hasRegions) {
      const regionsRes = await resolveRegionsParam(req.query.regions, { expandAll: false });
      if (regionsRes.error || !regionsRes.regionCodes) {
        return res.status(regionsRes.status || 400).json({ error: regionsRes.error });
      }
      regionCodes = regionsRes.regionCodes;
      allActiveRegions = Boolean(regionsRes.allActive);
    } else {
      const regionRes = await resolveRegionParam(req.query.region);
      if (regionRes.error || !regionRes.regionCode) {
        return res.status(regionRes.status || 400).json({ error: regionRes.error });
      }
      regionCodes = [regionRes.regionCode];
    }

    const rows = await findNearbyStops({
      lat,
      lng,
      radius,
      limit,
      regionCodes,
      allActiveRegions,
    });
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
