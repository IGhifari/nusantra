import http from 'node:http';
import { env } from './config/env.js';
import { pool } from './config/db.js';
import { createApp } from './app.js';
import { createWebSocketHub } from './ws/index.js';
import { startCleanupJob } from './jobs/cleanup.job.js';

const wsHub = createWebSocketHub();
const app = createApp({
  broadcastStopReport: wsHub.broadcastStopReport,
  broadcastReportRemoved: wsHub.broadcastReportRemoved,
});
const server = http.createServer(app);
wsHub.attach(server);

const cleanupJob = startCleanupJob();

server.listen(env.port, () => {
  console.log(`Transit Companion API running on http://localhost:${env.port}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down cleanly...`);
  cleanupJob.stop();
  server.close(() => {
    pool
      .end()
      .catch(() => {})
      .finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
