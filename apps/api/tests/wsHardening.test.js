import http from 'node:http';
import { describe, it, expect } from 'vitest';
import WebSocket from 'ws';
import { createWebSocketHub } from '../src/ws/index.js';

async function startWsServer(options = {}) {
  const hub = createWebSocketHub(options);
  const server = http.createServer();
  hub.attach(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    hub,
    server,
    url: `ws://127.0.0.1:${port}/ws`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function connectExpectFailure(url, wsOptions = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, wsOptions);
    ws.once('unexpected-response', (_req, res) => {
      resolve(res.statusCode);
      ws.terminate();
    });
    ws.once('open', () => {
      ws.close();
      reject(new Error('Expected connection to be rejected, but it opened'));
    });
    ws.once('error', () => {});
  });
}

describe('Group E: WebSocket hardening', () => {
  it('rejects mismatched Origin with 403 and allows matching Origin', async () => {
    const srv = await startWsServer({
      corsOrigin: 'http://localhost:3000',
      nodeEnv: 'production',
      heartbeatIntervalMs: 0,
    });
    try {
      const statusWrong = await connectExpectFailure(srv.url, {
        headers: { Origin: 'https://evil.example' },
      });
      expect(statusWrong).toBe(403);

      const statusEmptyProd = await connectExpectFailure(srv.url);
      expect(statusEmptyProd).toBe(403);

      const wsOk = new WebSocket(srv.url, {
        headers: { Origin: 'http://localhost:3000' },
      });
      await new Promise((resolve, reject) => {
        wsOk.once('open', resolve);
        wsOk.once('error', reject);
      });
      wsOk.close();
    } finally {
      await srv.close();
    }
  });

  it('allows empty Origin in development', async () => {
    const srv = await startWsServer({
      corsOrigin: 'http://localhost:3000',
      nodeEnv: 'development',
      heartbeatIntervalMs: 0,
    });
    try {
      const ws = new WebSocket(srv.url);
      await new Promise((resolve, reject) => {
        ws.once('open', resolve);
        ws.once('error', reject);
      });
      ws.close();
    } finally {
      await srv.close();
    }
  });

  it('enforces maxPayload (4 KB) and closes oversized messages with code 1009', async () => {
    const srv = await startWsServer({
      nodeEnv: 'development',
      maxPayload: 4 * 1024,
      heartbeatIntervalMs: 0,
    });
    try {
      const ws = new WebSocket(srv.url);
      await new Promise((r) => ws.once('open', r));

      const closePromise = new Promise((resolve) => ws.once('close', (code) => resolve(code)));
      ws.send('x'.repeat(5 * 1024));
      const code = await closePromise;
      expect(code).toBe(1009);
    } finally {
      await srv.close();
    }
  });

  it('limits max connections per IP and frees slot on close', async () => {
    const srv = await startWsServer({
      nodeEnv: 'development',
      maxConnectionsPerIp: 2,
      heartbeatIntervalMs: 0,
    });
    try {
      const ws1 = new WebSocket(srv.url);
      const ws2 = new WebSocket(srv.url);
      await Promise.all([
        new Promise((r) => ws1.once('open', r)),
        new Promise((r) => ws2.once('open', r)),
      ]);

      const status3 = await connectExpectFailure(srv.url);
      expect(status3).toBe(429);

      // Closing one frees a slot
      await new Promise((r) => {
        ws1.once('close', r);
        ws1.close();
      });

      const ws3 = new WebSocket(srv.url);
      await new Promise((r) => ws3.once('open', r));
      ws2.close();
      ws3.close();
    } finally {
      await srv.close();
    }
  });

  it('terminates unresponsive clients via ping/pong heartbeat', async () => {
    const srv = await startWsServer({
      nodeEnv: 'development',
      heartbeatIntervalMs: 60,
    });
    try {
      const ws = new WebSocket(srv.url, { autoPong: false });
      await new Promise((r) => ws.once('open', r));

      const closed = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), 1000);
        ws.once('close', () => {
          clearTimeout(timer);
          resolve(true);
        });
      });
      expect(closed).toBe(true);
    } finally {
      await srv.close();
    }
  });

  it('closes connection with 1008 after repeated invalid/unknown messages', async () => {
    const srv = await startWsServer({
      nodeEnv: 'development',
      heartbeatIntervalMs: 0,
    });
    try {
      const ws = new WebSocket(srv.url);
      await new Promise((r) => ws.once('open', r));

      const closePromise = new Promise((resolve) => ws.once('close', (code) => resolve(code)));
      ws.send('not-json');
      ws.send(JSON.stringify({ type: 'unknown_event' }));
      ws.send(JSON.stringify({ type: 'subscribe', stopId: '12abc' }));
      ws.send(JSON.stringify([1, 2, 3]));
      ws.send(JSON.stringify({ type: 'subscribe', stopId: -1 }));

      const code = await closePromise;
      expect(code).toBe(1008);
    } finally {
      await srv.close();
    }
  });
});
