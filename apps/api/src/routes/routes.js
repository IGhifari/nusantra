import { Router } from 'express';
import { planRoutes } from '../services/routing.js';
import { parsePositiveIntId } from '../utils/validators.js';

export function createRoutesRouter(routePlanLimiter) {
  const router = Router();
  const middlewares = routePlanLimiter ? [routePlanLimiter] : [];

  // FR-4..FR-8: GET /api/routes/plan?from=<stopId>&to=<stopId>
  router.get('/plan', ...middlewares, async (req, res, next) => {
    try {
      const fromId = parsePositiveIntId(req.query.from);
      const toId = parsePositiveIntId(req.query.to);
      if (fromId === null || toId === null) {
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

  return router;
}

export default createRoutesRouter();
