import { Router } from 'express';
import { VALID_MODES } from '@transit/shared';
import { planRoutes, VALID_ROUTE_SORTS } from '../services/routing.js';
import { parsePositiveIntId } from '../utils/validators.js';
import { parseDepartAt } from '../utils/wibTime.js';

export function createRoutesRouter(routePlanLimiter) {
  const router = Router();
  const middlewares = routePlanLimiter ? [routePlanLimiter] : [];

  // FR-4..FR-8: GET /api/routes/plan?from=<stopId>&to=<stopId>[&modes=krl,mrt][&sort=fastest|cheapest|fewest_transfers][&depart_at=HH:MM|ISO]
  router.get('/plan', ...middlewares, async (req, res, next) => {
    try {
      const fromId = parsePositiveIntId(req.query.from);
      const toId = parsePositiveIntId(req.query.to);
      if (fromId === null || toId === null) {
        return res.status(400).json({ error: 'Query parameters "from" and "to" must be valid stop IDs' });
      }

      let modes = null;
      if (req.query.modes != null && String(req.query.modes).trim() !== '') {
        const parsedModes = String(req.query.modes)
          .split(',')
          .map((m) => m.trim().toLowerCase())
          .filter(Boolean);
        if (parsedModes.length === 0 || parsedModes.some((m) => !VALID_MODES.has(m))) {
          return res.status(400).json({
            error:
              'Query parameter "modes" must be a comma-separated list of valid modes (krl, transjakarta, mrt, lrt, bus_bodetabek, ka_lokal, mjt, tmb, whoosh, trans_cirebon, damri, krl_diy, ka_yia, trans_jogja)',
          });
        }
        modes = [...new Set(parsedModes)];
      }

      let sort = 'fastest';
      if (req.query.sort != null && String(req.query.sort).trim() !== '') {
        const rawSort = String(req.query.sort).trim().toLowerCase();
        if (!VALID_ROUTE_SORTS.has(rawSort)) {
          return res.status(400).json({
            error: 'Query parameter "sort" must be one of: fastest, cheapest, fewest_transfers',
          });
        }
        sort = rawSort;
      }

      const departAt = parseDepartAt(req.query.depart_at);
      if (departAt.error) {
        return res.status(400).json({ error: departAt.error });
      }

      const result = await planRoutes(fromId, toId, { modes, sort, departAt });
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
