import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { buildEnv } from '../src/config/env.js';
import { createRequireAdmin, isValidAdminKey } from '../src/middleware/requireAdmin.js';

describe('Group B: Admin key validation & timing-safe comparison', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('compares keys safely across empty, mismatched lengths, and exact matches', () => {
    const secret = 'super-strong-secret-key-at-least-24-chars';
    expect(isValidAdminKey('', secret)).toBe(false);
    expect(isValidAdminKey(undefined, secret)).toBe(false);
    expect(isValidAdminKey(secret, '')).toBe(false);
    expect(isValidAdminKey('short', secret)).toBe(false);
    expect(isValidAdminKey(secret + 'extra', secret)).toBe(false);
    expect(isValidAdminKey(secret, secret)).toBe(true);
  });

  it('returns 401 for missing/empty/wrong admin key and 200 for valid key', async () => {
    const secret = 'valid-production-admin-key-0123456789';
    const app = express();
    app.get('/protected', createRequireAdmin(() => secret), (_req, res) => {
      res.json({ ok: true });
    });

    const rMissing = await request(app).get('/protected');
    expect(rMissing.status).toBe(401);
    expect(rMissing.body).toEqual({ error: 'Unauthorized' });

    const rEmpty = await request(app).get('/protected').set('x-admin-key', '');
    expect(rEmpty.status).toBe(401);

    const rWrong = await request(app).get('/protected').set('x-admin-key', 'wrong-key');
    expect(rWrong.status).toBe(401);

    const rValid = await request(app).get('/protected').set('x-admin-key', secret);
    expect(rValid.status).toBe(200);
    expect(rValid.body).toEqual({ ok: true });
  });

  it('fails to start in production when ADMIN_KEY is missing, short, or default placeholder', () => {
    expect(() =>
      buildEnv({ NODE_ENV: 'production', PORT: '4000', CORS_ORIGIN: 'https://app.example.com' })
    ).toThrow(/Refusing to start in production/i);

    expect(() =>
      buildEnv({
        NODE_ENV: 'production',
        PORT: '4000',
        CORS_ORIGIN: 'https://app.example.com',
        ADMIN_KEY: 'short-key-123',
      })
    ).toThrow(/at least 24 characters/i);

    expect(() =>
      buildEnv({
        NODE_ENV: 'production',
        PORT: '4000',
        CORS_ORIGIN: 'https://app.example.com',
        ADMIN_KEY: 'change-me-admin-secret',
      })
    ).toThrow(/placeholder|at least 24 characters/i);

    const validKey = 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6';
    const parsed = buildEnv({
      NODE_ENV: 'production',
      PORT: '4000',
      CORS_ORIGIN: 'https://app.example.com',
      ADMIN_KEY: validKey,
    });
    expect(parsed.adminKey).toBe(validKey);
    expect(parsed.corsOrigin).toBe('https://app.example.com');
  });

  it('fails to start in production when CORS_ORIGIN is empty', () => {
    const validKey = 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6';
    expect(() =>
      buildEnv({ NODE_ENV: 'production', PORT: '4000', ADMIN_KEY: validKey })
    ).toThrow(/CORS_ORIGIN/i);

    expect(() =>
      buildEnv({ NODE_ENV: 'production', PORT: '4000', CORS_ORIGIN: '   ', ADMIN_KEY: validKey })
    ).toThrow(/CORS_ORIGIN/i);
  });

  it('only warns in development without leaking ADMIN_KEY value', () => {
    const warn = vi.fn();
    const weakKey = 'weak-secret-123';
    const parsed = buildEnv({ NODE_ENV: 'development', PORT: '4000', ADMIN_KEY: weakKey }, { warn });

    expect(parsed.adminKey).toBe(weakKey);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).not.toContain(weakKey);
  });
});
