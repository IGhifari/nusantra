import { Router } from 'express';
import { listRegions } from '../services/region.service.js';

const router = Router();

// GET /api/regions — read-only list of transit regions with active counts & available modes
router.get('/', async (_req, res, next) => {
  try {
    const regions = await listRegions();
    res.json({ count: regions.length, regions });
  } catch (err) {
    next(err);
  }
});

export default router;
