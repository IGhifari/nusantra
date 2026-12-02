import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import healthRouter from './routes/health.js';
import stopsRouter from './routes/stops.js';
import routesRouter from './routes/routes.js';
import { createReportsRouter } from './routes/reports.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp({ broadcastStopReport } = {}) {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: '64kb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/stops', stopsRouter);
  app.use('/api/routes', routesRouter);
  app.use('/api/reports', createReportsRouter(broadcastStopReport));

  app.use(errorHandler);

  return app;
}
