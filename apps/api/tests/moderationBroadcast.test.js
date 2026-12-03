import http from 'node:http';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';

vi.mock('../src/config/env.js', () => {
  const DEFAULT_RATE_LIMITS = Object.freeze({
    globalPerMin: 300,
    reportsPerIpHour: 30,
    votesPerIpHour: 120,
    planPerMin: 60,
    adminFailedPer15Min: 20,
    newDevicesPerIpHour: 60,
  });
  const DEFAULT_MODERATION = Object.freeze({
    autoHideFlagThreshold: 3,
  });
  return {
    DEFAULT_RATE_LIMITS,
    DEFAULT_MODERATION,
    env: {
      nodeEnv: 'test',
      port: 4000,
      databaseUrl: 'postgres://localhost/test',
      corsOrigin: 'http://localhost:3000',
      adminKey: 'super-secret-admin-key-for-testing-1234',
      trustProxy: false,
      rateLimits: DEFAULT_RATE_LIMITS,
      moderation: DEFAULT_MODERATION,
    },
    parseTrustProxy: () => false,
  };
});

vi.mock('../src/config/db.js', () => ({
  pool: {
    query: vi.fn(),
    connect: vi.fn(),
    on: vi.fn(),
  },
  checkDbHealth: vi.fn().mockResolvedValue(true),
}));

import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { createRateLimiters } from '../src/middleware/rateLimiters.js';
import { createWebSocketHub } from '../src/ws/index.js';

const ADMIN_KEY = 'super-secret-admin-key-for-testing-1234';

function waitForMessage(ws) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS message timeout')), 2000);
    ws.once('message', (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString()));
    });
  });
}

describe('Group D: Moderation WebSocket broadcast', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('broadcasts report_removed on PATCH /:id/hide (hide=true) and DELETE /:id, but not unhide', async () => {
    const broadcastReportRemoved = vi.fn();
    const app = createApp({
      broadcastReportRemoved,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, admin: { limit: 1000 } }),
    });

    // Hide report
    pool.connect.mockResolvedValueOnce({
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 55, stop_id: 24, is_hidden: true, hidden_reason: 'spam' }],
        }) // UPDATE
        .mockResolvedValueOnce({ rowCount: 1 }) // INSERT moderation_log
        .mockResolvedValueOnce({}), // COMMIT
      release: vi.fn(),
    });
    const rHide = await request(app)
      .patch('/api/reports/55/hide')
      .set('x-admin-key', ADMIN_KEY)
      .send({ is_hidden: true, reason: 'spam' });
    expect(rHide.status).toBe(200);
    expect(rHide.body).toEqual({
      report: { id: 55, is_hidden: true, hidden_reason: 'spam' },
    });
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 55);

    broadcastReportRemoved.mockClear();

    // Unhide report (should NOT broadcast report_removed)
    pool.connect.mockResolvedValueOnce({
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 55, stop_id: 24, is_hidden: false, hidden_reason: null }],
        }) // UPDATE
        .mockResolvedValueOnce({ rowCount: 1 }) // INSERT moderation_log
        .mockResolvedValueOnce({}), // COMMIT
      release: vi.fn(),
    });
    const rUnhide = await request(app)
      .patch('/api/reports/55/hide')
      .set('x-admin-key', ADMIN_KEY)
      .send({ is_hidden: false });
    expect(rUnhide.status).toBe(200);
    expect(broadcastReportRemoved).not.toHaveBeenCalled();

    // Delete report
    pool.connect.mockResolvedValueOnce({
      query: vi.fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 56, stop_id: 24 }],
        }) // DELETE
        .mockResolvedValueOnce({ rowCount: 1 }) // INSERT moderation_log
        .mockResolvedValueOnce({}), // COMMIT
      release: vi.fn(),
    });
    const rDel = await request(app)
      .delete('/api/reports/56')
      .set('x-admin-key', ADMIN_KEY);
    expect(rDel.status).toBe(200);
    expect(rDel.body).toEqual({ deleted: true, id: 56 });
    expect(broadcastReportRemoved).toHaveBeenCalledWith(24, 56);
  });

  it('delivers report_removed event to both stop subscriber and global subscriber over WebSocket', async () => {
    const wsHub = createWebSocketHub();
    const server = http.createServer();
    wsHub.attach(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    const stopClient = new WebSocket(wsUrl);
    const globalClient = new WebSocket(wsUrl);
    const otherStopClient = new WebSocket(wsUrl);

    await Promise.all([
      new Promise((r) => stopClient.once('open', r)),
      new Promise((r) => globalClient.once('open', r)),
      new Promise((r) => otherStopClient.once('open', r)),
    ]);

    const sub1 = waitForMessage(stopClient);
    stopClient.send(JSON.stringify({ type: 'subscribe', stopId: 24 }));
    await sub1;

    const sub2 = waitForMessage(globalClient);
    globalClient.send(JSON.stringify({ type: 'subscribe_all' }));
    await sub2;

    const sub3 = waitForMessage(otherStopClient);
    otherStopClient.send(JSON.stringify({ type: 'subscribe', stopId: 99 }));
    await sub3;

    const otherReceived = [];
    otherStopClient.on('message', (d) => otherReceived.push(d.toString()));

    const msgStop = waitForMessage(stopClient);
    const msgGlobal = waitForMessage(globalClient);
    wsHub.broadcastReportRemoved(24, 777);

    expect(await msgStop).toEqual({ type: 'report_removed', report_id: 777, stop_id: 24 });
    expect(await msgGlobal).toEqual({ type: 'report_removed', report_id: 777, stop_id: 24 });

    await new Promise((r) => setTimeout(r, 50));
    expect(otherReceived).toHaveLength(0);

    stopClient.close();
    globalClient.close();
    otherStopClient.close();
    await new Promise((resolve) => server.close(resolve));
  });
});
