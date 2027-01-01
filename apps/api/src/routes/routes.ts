const knownModes: ReadonlySet<string> = VALID_MODES;
import type { RequestHandler } from 'express';
import { Router } from 'express';
import { VALID_MODES } from '@transit/shared';
import { planRoutes, VALID_ROUTE_SORTS } from '../services/routing.js';
import { parsePositiveIntId } from '../utils/validators.js';
import { attachLegShapes, getRouteShapesPayload, getRouteWithShapes } from '../services/routeShapes.service.js';

const REGION_CODE_RE = /^[a-z0-9_]{2,40}$/;
const MIN_GZIP_BYTES = 1024;

function matchesIfNoneMatch(headerValue: string | undefined, etag: string): boolean {
  if (!headerValue) return false;
  const trimmed = headerValue.trim();
  if (trimmed === '*') return true;
  const normalize = (tag: string) => tag.trim().replace(/^W\//i, '');
  const target = normalize(etag);
  return trimmed.split(',').some((candidate) => normalize(candidate) === target);
}

/**
 * RFC 9110 Accept-Encoding parser for gzip negotiation.
 * Explicitly rejects `gzip;q=0` (never serves compressed output to clients refusing gzip).
 */
function acceptsGzip(headerValue: string | undefined): boolean {
  if (!headerValue) return false;
  let gzipQ: number | null = null;
  let wildcardQ: number | null = null;

  for (const part of headerValue.split(',')) {
    const tokens = part.trim().split(';').map((t) => t.trim()).filter(Boolean);
    if (tokens.length === 0) continue;
    const coding = tokens[0].toLowerCase();
    let q = 1;
    for (let i = 1; i < tokens.length; i++) {
      const m = /^q\s*=\s*([0-9]*\.?[0-9]+)$/i.exec(tokens[i]);
      if (m) {
        const parsed = Number(m[1]);
        if (Number.isFinite(parsed)) q = Math.max(0, Math.min(1, parsed));
      }
    }
    if (coding === 'gzip' || coding === 'x-gzip') {
      gzipQ = gzipQ === null ? q : Math.max(gzipQ, q);
    } else if (coding === '*') {
      wildcardQ = wildcardQ === null ? q : Math.max(wildcardQ, q);
    }
  }

  if (gzipQ !== null) return gzipQ > 0;
  if (wildcardQ !== null) return wildcardQ > 0;
  return false;
}

export function createRoutesRouter(routePlanLimiter?: RequestHandler) {
  const router = Router();
  const middlewares = routePlanLimiter ? [routePlanLimiter] : [];

  // FR-4..FR-8: GET /api/routes/plan?from=<stopId>&to=<stopId>[&modes=krl,mrt][&sort=fastest|cheapest|fewest_transfers][&depart_at=HH:MM|ISO][&avoid_disruptions=true|1]
  const handlePlan: RequestHandler<Record<string, string>, unknown, Record<string, unknown>> = async (req, res, next) => {
    try {
      const input = req.method === 'POST' ? req.body || {} : req.query;
      const fromId = parsePositiveIntId(input.from);
      const toId = parsePositiveIntId(input.to);
      if (fromId === null || toId === null) {
        return res.status(400).json({ error: 'Query parameters "from" and "to" must be valid stop IDs' });
      }

      let modes: string[] | null = null;
      if (input.modes != null && String(input.modes).trim() !== '') {
        const parsedModes = (Array.isArray(input.modes) ? input.modes.join(',') : String(input.modes))
          .split(',')
          .map((m) => m.trim().toLowerCase())
          .filter(Boolean);
        if (parsedModes.length === 0 || parsedModes.some((m) => !knownModes.has(m))) {
          return res.status(400).json({
            error: `Query parameter "modes" must be a comma-separated list of valid modes (${[...VALID_MODES].join(', ')})`,
          });
        }
        modes = [...new Set(parsedModes)];
      }

      let sort = 'fastest';
      if (input.sort != null && String(input.sort).trim() !== '') {
        const rawSort = String(input.sort).trim().toLowerCase();
        if (!VALID_ROUTE_SORTS.has(rawSort)) {
          return res.status(400).json({
            error: 'Query parameter "sort" must be one of: fastest, cheapest, fewest_transfers',
          });
        }
        sort = rawSort;
      }

      const departAt = input.depart_at;

      let avoidDisruptions = false;
      if (input.avoid_disruptions != null && String(input.avoid_disruptions).trim() !== '') {
        const rawAvoid = String(input.avoid_disruptions).trim().toLowerCase();
        if (rawAvoid === 'true' || rawAvoid === '1') {
          avoidDisruptions = true;
        } else if (rawAvoid === 'false' || rawAvoid === '0') {
          avoidDisruptions = false;
        } else {
          return res.status(400).json({
            error: 'Query parameter "avoid_disruptions" must be a boolean (true, false, 1, or 0)',
          });
        }
      }

      const result = await planRoutes(fromId, toId, {
        modes,
        sort,
        departAt,
        avoidDisruptions,
      });
      if ('error' in result) {
        return res.status(result.status || 400).json({ error: result.error });
      }
      res.json(await attachLegShapes(result));
    } catch (err) {
      next(err);
    }
  };

  router.get('/plan', ...middlewares, handlePlan);
  router.post('/plan', ...middlewares, handlePlan);

  router.get('/shapes', async (req, res, next) => {
    try {
      let regionCode: string | null = null;
      if (req.query.region !== undefined && String(req.query.region).trim() !== '') {
        const rawRegion = String(req.query.region).trim().toLowerCase();
        if (!REGION_CODE_RE.test(rawRegion)) {
          return res.status(400).json({ error: 'Query parameter "region" must be a valid region code' });
        }
        regionCode = rawRegion;
      }

      const payload = await getRouteShapesPayload({ regionCode });
      res.set('Cache-Control', 'public, max-age=300');
      res.set('ETag', payload.etag);
      res.set('Vary', 'Accept-Encoding');

      if (matchesIfNoneMatch(req.headers['if-none-match'], payload.etag)) {
        return res.status(304).end();
      }

      const acceptEncoding = typeof req.headers['accept-encoding'] === 'string'
        ? req.headers['accept-encoding']
        : undefined;
      const wantsGzip = acceptsGzip(acceptEncoding) && payload.jsonBuffer.length >= MIN_GZIP_BYTES;
      res.set('Content-Type', 'application/json; charset=utf-8');
      if (wantsGzip) {
        res.set('Content-Encoding', 'gzip');
        return res.status(200).send(payload.gzipBuffer);
      }
      return res.status(200).send(payload.jsonBuffer);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const routeId = parsePositiveIntId(req.params.id);
      if (routeId === null) return res.status(400).json({ error: 'Invalid route ID' });
      const route = await getRouteWithShapes(routeId);
      if (!route) return res.status(404).json({ error: 'Route not found' });
      return res.json({ route });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export default createRoutesRouter();
