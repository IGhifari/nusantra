import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const DEFAULT_INSECURE_ADMIN_KEY = 'change-me-admin-secret';
const MIN_ADMIN_KEY_LENGTH = 24;

export function parseTrustProxy(raw) {
  if (raw === undefined || raw === null) return false;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.toLowerCase() === 'false' || trimmed === '0') return false;
  if (trimmed.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

export function buildEnv(source = process.env, { warn = console.warn } = {}) {
  const nodeEnv = source.NODE_ENV || 'development';
  const rawPort = source.PORT || '4000';
  const port = parseInt(rawPort, 10);
  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`Invalid PORT value: "${rawPort}"`);
  }

  const adminKey = typeof source.ADMIN_KEY === 'string' ? source.ADMIN_KEY.trim() : '';
  const isWeakAdminKey =
    !adminKey ||
    adminKey.length < MIN_ADMIN_KEY_LENGTH ||
    adminKey === DEFAULT_INSECURE_ADMIN_KEY;

  if (isWeakAdminKey) {
    const reason = !adminKey
      ? 'ADMIN_KEY is not set'
      : adminKey === DEFAULT_INSECURE_ADMIN_KEY
        ? 'ADMIN_KEY is still set to the example placeholder value'
        : `ADMIN_KEY must be at least ${MIN_ADMIN_KEY_LENGTH} characters`;

    if (nodeEnv === 'production') {
      throw new Error(`Refusing to start in production: ${reason}.`);
    } else if (nodeEnv !== 'test' && typeof warn === 'function') {
      warn(`[config/env] Warning: ${reason}. Set a strong ADMIN_KEY before deploying to production.`);
    }
  }

  return Object.freeze({
    nodeEnv,
    port,
    databaseUrl: source.DATABASE_URL,
    corsOrigin: source.CORS_ORIGIN || 'http://localhost:3000',
    adminKey: adminKey || undefined,
    trustProxy: parseTrustProxy(source.TRUST_PROXY),
  });
}

export const env = buildEnv(process.env);
