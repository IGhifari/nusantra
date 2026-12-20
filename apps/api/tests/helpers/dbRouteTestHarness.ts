import request from 'supertest';
import { pool } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { createRateLimiters } from '../../src/middleware/rateLimiters.js';
import { invalidateNetworkCache } from '../../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './testDbGuard.js';

export interface DbRouteTestHarness {
  app: ReturnType<typeof createApp>;
  idByExt: Map<string, string>;
  plan: (fromExt: string, toExt: string, departAt: string) => request.Test;
}

/**
 * Resolve DATABASE_URL_TEST and enforce its presence in CI without hiding skips.
 */
export function resolveDbTestUrl(suiteFileName: string): string | undefined {
  const dbUrl = process.env.DATABASE_URL_TEST?.trim();
  const isCi = Boolean(
    process.env.CI && process.env.CI !== '0' && process.env.CI.toLowerCase() !== 'false'
  );
  if (isCi && !dbUrl) {
    throw new Error(`DATABASE_URL_TEST is required in CI for ${suiteFileName}.`);
  }
  return dbUrl;
}

/**
 * Create a per-suite DB route test harness with safe test DB guards,
 * an isolated Express app instance, stop external_id lookup, and a typed plan() helper.
 */
export async function createDbRouteTestHarness(
  dbUrl: string | undefined
): Promise<DbRouteTestHarness> {
  assertTestDatabaseUrl(dbUrl);
  assertTestDatabaseUrl(pool.options.connectionString);
  const app = createApp({
    trustProxy: 1,
    rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
  });
  const { rows } = await pool.query<{ external_id: string; id: string }>(
    'SELECT external_id, id::text FROM stops'
  );
  const idByExt = new Map(rows.map((r) => [r.external_id, r.id]));
  invalidateNetworkCache();

  const plan = (fromExt: string, toExt: string, departAt: string) =>
    request(app).get('/api/routes/plan').query({
      from: idByExt.get(fromExt),
      to: idByExt.get(toExt),
      depart_at: departAt,
    });

  return { app, idByExt, plan };
}
