import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');

export const E2E_ADMIN_KEY =
  process.env.E2E_ADMIN_KEY || 'e2e-test-admin-key-at-least-24-chars-long';
export const API_PORT = process.env.E2E_API_PORT || '4100';
export const WEB_PORT = process.env.E2E_WEB_PORT || '3100';
export const API_BASE_URL = process.env.E2E_API_URL || `http://localhost:${API_PORT}`;
export const WEB_BASE_URL = process.env.E2E_WEB_URL || `http://localhost:${WEB_PORT}`;

/**
 * Resolve a safe PostgreSQL connection URL pointing STRICTLY to a test database.
 * Priority:
 *  1. process.env.DATABASE_URL_TEST
 *  2. Derived from apps/api/.env DATABASE_URL with database name forced to transit_companion_test
 *  3. Fallback postgres://postgres:postgres@localhost:5432/transit_companion_test
 */
export function resolveTestDatabaseUrl() {
  let candidate = process.env.DATABASE_URL_TEST?.trim();

  if (!candidate) {
    const apiEnvPath = path.join(repoRoot, 'apps', 'api', '.env');
    if (fs.existsSync(apiEnvPath)) {
      const lines = fs.readFileSync(apiEnvPath, 'utf-8').split(/\r?\n/);
      const dbLine = lines.find((line) => /^\s*DATABASE_URL\s*=/.test(line));
      if (dbLine) {
        const raw = dbLine.replace(/^\s*DATABASE_URL\s*=\s*/, '').trim().replace(/^["']|["']$/g, '');
        if (raw) {
          candidate = raw.replace(/\/([^/?]+)(\?.*)?$/, '/transit_companion_test$2');
        }
      }
    }
  }

  if (!candidate) {
    candidate = 'postgres://postgres:postgres@localhost:5432/transit_companion_test';
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(`Invalid DATABASE_URL_TEST format: "${candidate}"`);
  }

  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName || !/test/i.test(dbName) || dbName.toLowerCase() === 'transit_companion') {
    throw new Error(
      `Refusing to run E2E against non-test database "${dbName}". Database name must contain "test".`
    );
  }

  return candidate;
}

/**
 * Clean mutable community/moderation tables in the test database so every test starts isolated.
 */
export async function resetTestCommunityData() {
  const connectionString = resolveTestDatabaseUrl();
  const pool = new pg.Pool({ connectionString });
  try {
    await pool.query('DELETE FROM moderation_log');
    await pool.query('DELETE FROM report_votes');
    await pool.query('DELETE FROM reports');
    await pool.query('DELETE FROM devices');
  } finally {
    await pool.end();
  }
}

/**
 * Fetch stop IDs from the running test API so tests never rely on brittle hardcoded IDs.
 */
export async function findStopsByHelper(request) {
  const res = await request.get(`${API_BASE_URL}/api/stops?limit=1000`);
  if (!res.ok()) {
    throw new Error(`Failed to fetch stops from test API: ${res.status()}`);
  }
  const json = await res.json();
  const stops = json.stops || [];
  const bogor = stops.find((s) => s.code === 'B26') || stops.find((s) => /stasiun bogor/i.test(s.name));
  const bundaranHiMrt =
    stops.find((s) => s.code === 'M13') ||
    stops.find((s) => s.mode === 'mrt' && /bundaran hi/i.test(s.name));
  const bundaranHiTj = stops.find(
    (s) => s.mode === 'transjakarta' && /bundaran hi/i.test(s.name)
  );
  const manggarai = stops.find((s) => s.code === 'B09') || stops.find((s) => /manggarai/i.test(s.name));

  return {
    stops,
    bogor,
    bundaranHi: bundaranHiMrt || bundaranHiTj,
    bundaranHiTj,
    manggarai,
  };
}
