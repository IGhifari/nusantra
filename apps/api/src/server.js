import http from 'node:http';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { createWebSocketHub } from './ws/index.js';

const wsHub = createWebSocketHub();
const app = createApp({
  broadcastStopReport: wsHub.broadcastStopReport,
  broadcastReportRemoved: wsHub.broadcastReportRemoved,
});
const server = http.createServer(app);
wsHub.attach(server);

server.listen(env.port, () => {
  console.log(`Transit Companion API running on http://localhost:${env.port}`);
});
