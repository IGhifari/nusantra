import { Router } from 'express';
import { getDataSourcesMetadata } from '../services/meta.service.js';
import { resolveRegionParam } from '../services/region.service.js';

const router = Router();

// GET /api/meta/sources — read-only metadata for /tentang data sources & live coverage counts
router.get('/sources', async (req, res, next) => {
  try {
    const regionRes = await resolveRegionParam(req.query.region);
    if (regionRes.error) {
      return res.status(regionRes.status || 400).json({ error: regionRes.error });
    }

    const metadata = await getDataSourcesMetadata(regionRes.regionCode);
    res.json(metadata);
  } catch (err) {
    next(err);
  }
});

export default router;
