import http from 'node:http';
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { buildEnv } from '../src/config/env.js';
import { parseOriginPolicy } from '../src/utils/corsOrigin.js';
import { createWebSocketHub } from '../src/ws/index.js';

function startWsServer(options = {}) {
  const hub = createWebSocketHub({ heartbeatIntervalMs: 0, ...options });
  const server = http.createServer();
  hub.attach(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        url: `ws://127.0.0.1:${port}/ws`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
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
      reject(new Error('Expected WS rejection'));
    });
    ws.once('error', () => {});
  });
}

describe('Phase 13.4: HTTP and WebSocket CORS origin consistency', () => {
  it('normalizes whitespace, deduplicates valid origins, and drops malformed entries', () => {
    const policy = parseOriginPolicy(
      ' https://app.example.com/ ,  http://localhost:3000 , not-a-url, javascript:alert(1), https://bad.example/path '
    );
    expect(policy.allowedOrigins).toEqual(['https://app.example.com', 'http://localhost:3000']);
    expect(policy.invalidEntries).toEqual(['not-a-url', 'javascript:alert(1)', 'https://bad.example/path']);
    expect(policy.hasWildcard).toBe(false);
  });

  it('enforces single and multi-origin allowlists consistently across HTTP, preflight OPTIONS, and WebSocket', async () => {
    const corsOrigin = ' https://a.example.com , https://b.example.com ';
    const app = createApp({ corsOrigin });
    const wsSrv = await startWsServer({ corsOrigin, nodeEnv: 'production' });

    try {
      // Allowed origins on HTTP GET + preflight OPTIONS
      const resA = await request(app).get('/api/health').set('Origin', 'https://a.example.com');
      expect(resA.headers['access-control-allow-origin']).toBe('https://a.example.com');
      expect(resA.headers['access-control-allow-credentials']).toBeUndefined();

      const resPreB = await request(app)
        .options('/api/health')
        .set('Origin', 'https://b.example.com')
        .set('Access-Control-Request-Method', 'GET');
      expect(resPreB.status).toBe(204);
      expect(resPreB.headers['access-control-allow-origin']).toBe('https://b.example.com');

      // Disallowed and substring/prefix lookalike origins are rejected on HTTP and WS
      const resEvil = await request(app)
        .get('/api/health')
        .set('Origin', 'https://a.example.com.evil.test');
      expect(resEvil.headers['access-control-allow-origin']).toBeUndefined();

      const wsEvilStatus = await connectExpectFailure(wsSrv.url, {
        headers: { Origin: 'https://a.example.com.evil.test' },
      });
      expect(wsEvilStatus).toBe(403);

      // Allowed second origin succeeds on WS
      const wsB = new WebSocket(wsSrv.url, {
        headers: { Origin: 'https://b.example.com' },
      });
      await new Promise((resolve, reject) => {
        wsB.once('open', resolve);
        wsB.once('error', reject);
      });
      wsB.close();

      // Requests without Origin header: allowed on HTTP, rejected on WS in production
      const resNoOrigin = await request(app).get('/api/health');
      expect(resNoOrigin.status).not.toBe(403);
      const wsNoOriginStatus = await connectExpectFailure(wsSrv.url);
      expect(wsNoOriginStatus).toBe(403);
    } finally {
      await wsSrv.close();
    }
  });

  it('allows non-credentialed wildcard CORS when explicitly set and warns in production', async () => {
    const warnings = [];
    const envProd = buildEnv(
      {
        NODE_ENV: 'production',
        CORS_ORIGIN: '*',
        ADMIN_KEY: 'a-very-strong-production-admin-key-2026',
      },
      { warn: (msg) => warnings.push(msg) }
    );
    expect(envProd.corsOrigin).toBe('*');
    expect(warnings.some((w) => w.includes('wildcard "*"'))).toBe(true);

    const app = createApp({ corsOrigin: '*' });
    const res = await request(app).get('/api/health').set('Origin', 'https://any.example.com');
    expect(res.headers['access-control-allow-origin']).toBe('https://any.example.com');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();

    // Production refuses startup if CORS_ORIGIN has only malformed entries
    expect(() =>
      buildEnv({
        NODE_ENV: 'production',
        CORS_ORIGIN: 'not-a-valid-origin',
        ADMIN_KEY: 'a-very-strong-production-admin-key-2026',
      })
    ).toThrow(/CORS_ORIGIN/);
  });
});
