import type { RateLimiters } from './middleware/rateLimiters.js';
import type { Broadcasters } from './ws/index.js';
interface AppOptions extends Broadcasters { rateLimiters?: RateLimiters; trustProxy?: typeof env.trustProxy; corsOrigin?: string }
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { isHttpOriginAllowed, parseOriginPolicy } from './utils/corsOrigin.js';
import healthRouter from './routes/health.js';
import metaRouter from './routes/meta.js';
import regionsRouter from './routes/regions.js';
import stopsRouter from './routes/stops.js';
import { createRoutesRouter } from './routes/routes.js';
import { createReportsRouter } from './routes/reports.js';
import { createRateLimiters } from './middleware/rateLimiters.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp({ broadcastStopReport, broadcastReportRemoved, rateLimiters, trustProxy, corsOrigin }: AppOptions = {}) {
  const app = express();
  const limiters = rateLimiters || createRateLimiters();
  const resolvedTrustProxy = trustProxy !== undefined ? trustProxy : env.trustProxy;
  const { allowedOrigins } = parseOriginPolicy(corsOrigin !== undefined ? corsOrigin : env.corsOrigin);

  app.set('trust proxy', resolvedTrustProxy);

  app.use(helmet());
  app.use(
    cors({
      origin(requestOrigin, callback) {
        callback(null, isHttpOriginAllowed(requestOrigin, allowedOrigins));
      },
      credentials: false,
    })
  );
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', limiters.globalLimiter);

  app.use('/api/health', healthRouter);
  app.use('/api/meta', metaRouter);
  app.use('/api/regions', regionsRouter);
  app.use('/api/stops', stopsRouter);
  app.use('/api/routes', createRoutesRouter(limiters.routePlanLimiter));
  app.use('/api/reports', createReportsRouter({ broadcastStopReport, broadcastReportRemoved }, limiters));

  app.use(errorHandler);

  return app;
}
