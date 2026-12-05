import { Router } from 'express';
import { getDataSourcesMetadata } from '../services/meta.service.js';

const router = Router();

// GET /api/meta/sources — read-only metadata for /tentang data sources & live coverage counts
router.get('/sources', async (_req, res, next) => {
  try {
    const metadata = await getDataSourcesMetadata();
    res.json(metadata);
  } catch (err) {
    next(err);
  }
});

export default router;
