import { Router } from 'express';
import { planRoutes } from '../services/routing.js';

const router = Router();

// FR-4..FR-8: GET /api/routes/plan?from=<stopId>&to=<stopId>
router.get('/plan', async (req, res, next) => {
  try {
    const fromId = parseInt(req.query.from, 10);
    const toId = parseInt(req.query.to, 10);
    if (Number.isNaN(fromId) || Number.isNaN(toId)) {
      return res.status(400).json({ error: 'Query parameters "from" and "to" must be valid stop IDs' });
    }

    const result = await planRoutes(fromId, toId);
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
