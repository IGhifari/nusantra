import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import healthRouter from './routes/health.js';
import stopsRouter from './routes/stops.js';
import routesRouter from './routes/routes.js';
import { createReportsRouter } from './routes/reports.js';
import { attachWebSocket } from './ws/index.js';

const app = express();
const port = parseInt(process.env.PORT || '4000', 10);

const server = http.createServer(app);
const { broadcastStopReport } = attachWebSocket(server);

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
app.use(express.json({ limit: '64kb' }));

app.use('/api/health', healthRouter);
app.use('/api/stops', stopsRouter);
app.use('/api/routes', routesRouter);
app.use('/api/reports', createReportsRouter(broadcastStopReport));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

server.listen(port, () => {
  console.log(`Transit Companion API running on http://localhost:${port}`);
});
