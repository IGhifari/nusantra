import http from 'node:http';
import net from 'node:net';
import express from 'express';
import request from 'supertest';
import { describe, it, expect } from 'vitest';
import WebSocket from 'ws';
import { createWebSocketHub, resolveClientIp } from '../src/ws/index.js';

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

  it('does not leak connection slots on malformed/failed WebSocket handshakes', async () => {
    const srv = await startWsServer({
      nodeEnv: 'development',
      maxConnectionsPerIp: 2,
      heartbeatIntervalMs: 0,
    });
    const { port } = srv.server.address();

    function sendMalformedUpgrade(extraHeaders = '') {
      return new Promise((resolve, reject) => {
        const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
          sock.write(
            'GET /ws HTTP/1.1\r\n' +
              `Host: 127.0.0.1:${port}\r\n` +
              'Connection: Upgrade\r\n' +
              'Upgrade: websocket\r\n' +
              'Sec-WebSocket-Version: 13\r\n' +
              // Intentionally invalid Sec-WebSocket-Key so ws.handleUpgrade aborts with 400
              'Sec-WebSocket-Key: invalid-key\r\n' +
              extraHeaders +
              '\r\n'
          );
        });
        let raw = '';
        sock.on('data', (chunk) => {
          raw += chunk.toString('utf8');
        });
        sock.on('end', () => resolve(raw));
        sock.on('close', () => resolve(raw));
        sock.on('error', reject);
      });
    }

    try {
      // Send 6 malformed upgrades (> maxConnectionsPerIp=2)
      for (let i = 0; i < 6; i++) {
        const resp = await sendMalformedUpgrade();
        expect(resp).toContain('400');
      }

      // Valid connections must still succeed up to maxConnectionsPerIp
      const ws1 = new WebSocket(srv.url);
      const ws2 = new WebSocket(srv.url);
      await Promise.all([
        new Promise((resolve, reject) => {
          ws1.once('open', resolve);
          ws1.once('error', reject);
        }),
        new Promise((resolve, reject) => {
          ws2.once('open', resolve);
          ws2.once('error', reject);
        }),
      ]);

      // Third concurrent connection must still be rejected with 429
      const status3 = await connectExpectFailure(srv.url);
      expect(status3).toBe(429);

      ws1.close();
      ws2.close();
    } finally {
      await srv.close();
    }
  });

  it('ignores untrusted X-Forwarded-For headers when trustProxy is false or peer is outside trusted subnet', async () => {
    for (const trustProxy of [false, '10.0.0.0/8']) {
      const srv = await startWsServer({
        nodeEnv: 'development',
        maxConnectionsPerIp: 1,
        trustProxy,
        heartbeatIntervalMs: 0,
      });
      try {
        const ws1 = new WebSocket(srv.url, {
          headers: { 'X-Forwarded-For': '203.0.113.10' },
        });
        await new Promise((r) => ws1.once('open', r));

        // Rotating X-Forwarded-For from an untrusted peer must NOT bypass maxConnectionsPerIp
        const status2 = await connectExpectFailure(srv.url, {
          headers: { 'X-Forwarded-For': '203.0.113.11' },
        });
        expect(status2).toBe(429);

        ws1.close();
      } finally {
        await srv.close();
      }
    }
  });

  it('uses rightmost untrusted hop for trustProxy=1 and loopback, blocking leftmost XFF spoofing', async () => {
    for (const trustProxy of [1, 'loopback']) {
      const srv = await startWsServer({
        nodeEnv: 'development',
        maxConnectionsPerIp: 1,
        trustProxy,
        heartbeatIntervalMs: 0,
      });
      try {
        // Real client IP appended by 1-hop reverse proxy is 198.51.100.42; client spoofed leftmost IP
        const ws1 = new WebSocket(srv.url, {
          headers: { 'X-Forwarded-For': '1.1.1.1, 198.51.100.42' },
        });
        await new Promise((r) => ws1.once('open', r));

        // Same real client rotating leftmost spoofed IP must still hit 429
        const statusSpoof = await connectExpectFailure(srv.url, {
          headers: { 'X-Forwarded-For': '2.2.2.2, 198.51.100.42' },
        });
        expect(statusSpoof).toBe(429);

        // Different real client IP appended by the trusted proxy must succeed
        const wsOther = new WebSocket(srv.url, {
          headers: { 'X-Forwarded-For': '198.51.100.99' },
        });
        await new Promise((r) => wsOther.once('open', r));

        ws1.close();
        wsOther.close();
      } finally {
        await srv.close();
      }
    }
  });

  it('matches Express req.ip trusted proxy semantics across trustProxy modes', async () => {
    const cases = [
      { trustProxy: false, xff: '1.1.1.1, 198.51.100.5' },
      { trustProxy: 1, xff: '1.1.1.1, 198.51.100.5' },
      { trustProxy: 2, xff: '1.1.1.1, 198.51.100.5, 10.0.0.2' },
      { trustProxy: 'loopback', xff: '1.1.1.1, 198.51.100.5' },
      { trustProxy: '10.0.0.0/8', xff: '1.1.1.1, 198.51.100.5' },
    ];

    for (const { trustProxy, xff } of cases) {
      const app = express();
      app.set('trust proxy', trustProxy);
      let wsResolvedIp = '';
      let expressIp = '';
      app.get('/ip', (req, res) => {
        wsResolvedIp = resolveClientIp(req, trustProxy);
        expressIp = req.ip.replace(/^::ffff:/, '');
        res.json({ expressIp, wsResolvedIp });
      });

      const res = await request(app).get('/ip').set('X-Forwarded-For', xff);
      expect(res.status).toBe(200);
      expect(wsResolvedIp).toBe(expressIp);
    }
  });
});
