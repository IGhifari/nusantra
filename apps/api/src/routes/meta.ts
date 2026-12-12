import { Router } from 'express';
import { getDataSourcesMetadata } from '../services/meta.service.js';
import { resolveRegionParam, resolveRegionsParam } from '../services/region.service.js';

const router = Router();

// GET /api/meta/sources — read-only metadata for /tentang data sources & live coverage counts
// Supports ?regions=a,b,c for the unified Java network (backward-compatible ?region=).
router.get('/sources', async (req, res, next) => {
  try {
    let regionCodes: string[] | null = null;
    if (req.query.regions !== undefined && String(req.query.regions).trim() !== '') {
      const regionsRes = await resolveRegionsParam(req.query.regions);
      if (regionsRes.error) {
        return res.status(regionsRes.status || 400).json({ error: regionsRes.error });
      }
      regionCodes = regionsRes.regionCodes!;
    } else {
      const regionRes = await resolveRegionParam(req.query.region);
      if (regionRes.error) {
        return res.status(regionRes.status || 400).json({ error: regionRes.error });
      }
      regionCodes = [regionRes.regionCode!];
    }

    const metadata = await getDataSourcesMetadata(regionCodes);
    res.json(metadata);
  } catch (err) {
    next(err);
  }
});

export default router;
