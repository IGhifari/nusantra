import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseOriginPolicy } from '../utils/corsOrigin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const DEFAULT_INSECURE_ADMIN_KEY = 'change-me-admin-secret';
const MIN_ADMIN_KEY_LENGTH = 24;
const POSITIVE_INT_RE = /^[1-9]\d*$/;
const NON_NEGATIVE_INT_RE = /^\d+$/;

export type WarnFn = (message: string) => void;
export type TrustProxySetting = boolean | number | string;

export interface RateLimits {
  globalPerMin: number;
  reportsPerIpHour: number;
  votesPerIpHour: number;
  resolvePerIpHour: number;
  planPerMin: number;
  adminFailedPer15Min: number;
  newDevicesPerIpHour: number;
}

export interface CleanupConfig {
  intervalMin: number;
  reportRetentionDays: number;
  deviceRetentionDays: number;
}

export interface ModerationConfig {
  autoHideFlagThreshold: number;
  resolveThreshold: number;
  resolveIpDedupMin: number;
  reportCancelWindowSec: number;
}

export interface ServiceHoursConfig {
  krlToleranceMin: number;
}

export interface RoutingConfig {
  cheapestMaxTimeRatio: number;
}

export interface Env {
  nodeEnv: string;
  port: number;
  databaseUrl: string | undefined;
  corsOrigin: string;
  adminKey: string | undefined;
  trustProxy: TrustProxySetting;
  rateLimits: Readonly<RateLimits>;
  cleanup: Readonly<CleanupConfig>;
  moderation: Readonly<ModerationConfig>;
  serviceHours: Readonly<ServiceHoursConfig>;
  routing: Readonly<RoutingConfig>;
}

export type EnvSource = Readonly<Record<string, string | undefined>>;

export interface EnvWarningOptions {
  warn?: WarnFn;
}

export interface ParseEnvOptions {
  warn?: WarnFn;
  shouldWarn?: boolean;
}

export const DEFAULT_RATE_LIMITS: Readonly<RateLimits> = Object.freeze({
  globalPerMin: 300,
  reportsPerIpHour: 30,
  votesPerIpHour: 120,
  resolvePerIpHour: 20,
  planPerMin: 60,
  adminFailedPer15Min: 20,
  newDevicesPerIpHour: 60,
});

export const DEFAULT_CLEANUP: Readonly<CleanupConfig> = Object.freeze({
  intervalMin: 10,
  reportRetentionDays: 7,
  deviceRetentionDays: 90,
});

export const DEFAULT_MODERATION: Readonly<ModerationConfig> = Object.freeze({
  autoHideFlagThreshold: 3,
  resolveThreshold: 2,
  resolveIpDedupMin: 10,
  reportCancelWindowSec: 30,
});

export const DEFAULT_SERVICE_HOURS: Readonly<ServiceHoursConfig> = Object.freeze({
  krlToleranceMin: 30,
});

export const DEFAULT_ROUTING: Readonly<RoutingConfig> = Object.freeze({
  cheapestMaxTimeRatio: 2.5,
});

export function parseTrustProxy(raw: unknown): TrustProxySetting {
  if (raw === undefined || raw === null) return false;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.toLowerCase() === 'false' || trimmed === '0') return false;
  if (trimmed.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

export function parsePositiveIntEnv(
  raw: string | undefined | null,
  defaultValue: number,
  varName: string,
  { warn, shouldWarn = true }: ParseEnvOptions = {}
): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return defaultValue;
  }
  const trimmed = String(raw).trim();
  if (POSITIVE_INT_RE.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  if (shouldWarn && typeof warn === 'function') {
    warn(`[config/env] Warning: Invalid ${varName} value "${trimmed}". Falling back to default (${defaultValue}).`);
  }
  return defaultValue;
}

export function parseNonNegativeIntEnv(
  raw: string | undefined | null,
  defaultValue: number,
  varName: string,
  { warn, shouldWarn = true }: ParseEnvOptions = {}
): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return defaultValue;
  }
  const trimmed = String(raw).trim();
  if (NON_NEGATIVE_INT_RE.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isSafeInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  if (shouldWarn && typeof warn === 'function') {
    warn(`[config/env] Warning: Invalid ${varName} value "${trimmed}". Falling back to default (${defaultValue}).`);
  }
  return defaultValue;
}

export function parseNonNegativeFloatEnv(
  raw: string | undefined | null,
  defaultValue: number,
  varName: string,
  { warn, shouldWarn = true }: ParseEnvOptions = {}
): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return defaultValue;
  }
  const trimmed = String(raw).trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  if (shouldWarn && typeof warn === 'function') {
    warn(`[config/env] Warning: Invalid ${varName} value "${trimmed}". Falling back to default (${defaultValue}).`);
  }
  return defaultValue;
}

export function buildEnv(
  source: EnvSource = process.env,
  { warn }: EnvWarningOptions = {}
): Env {
  const nodeEnv = source.NODE_ENV || 'development';
  const warnFn: WarnFn = warn ?? console.warn;
  const shouldWarn = warn !== undefined || nodeEnv !== 'test';

  const rawPort = source.PORT || '4000';
  const port = parseInt(rawPort, 10);
  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`Invalid PORT value: "${rawPort}"`);
  }

  const rawCorsOrigin = typeof source.CORS_ORIGIN === 'string' ? source.CORS_ORIGIN.trim() : '';
  const corsPolicy = parseOriginPolicy(rawCorsOrigin);
  if (nodeEnv === 'production' && (!rawCorsOrigin || corsPolicy.allowedOrigins.length === 0)) {
    throw new Error(
      'Refusing to start in production: CORS_ORIGIN is not set or contains no valid origins (WebSocket rejects empty Origin in production).'
    );
  }
  if (corsPolicy.invalidEntries.length > 0 && shouldWarn && typeof warnFn === 'function') {
    warnFn(
      `[config/env] Warning: Ignoring invalid CORS_ORIGIN entries: ${corsPolicy.invalidEntries.join(', ')}`
    );
  }
  if (corsPolicy.hasWildcard && nodeEnv === 'production' && shouldWarn && typeof warnFn === 'function') {
    warnFn(
      '[config/env] Warning: CORS_ORIGIN includes wildcard "*" in production. Configure explicit HTTPS origins instead.'
    );
  }
  const corsOrigin = rawCorsOrigin || 'http://localhost:3000';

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
    } else if (shouldWarn && typeof warnFn === 'function') {
      warnFn(`[config/env] Warning: ${reason}. Set a strong ADMIN_KEY before deploying to production.`);
    }
  }

  const rateLimits: Readonly<RateLimits> = Object.freeze({
    globalPerMin: parsePositiveIntEnv(
      source.RATE_LIMIT_GLOBAL_PER_MIN,
      DEFAULT_RATE_LIMITS.globalPerMin,
      'RATE_LIMIT_GLOBAL_PER_MIN',
      { warn: warnFn, shouldWarn }
    ),
    reportsPerIpHour: parsePositiveIntEnv(
      source.RATE_LIMIT_REPORTS_PER_IP_HOUR,
      DEFAULT_RATE_LIMITS.reportsPerIpHour,
      'RATE_LIMIT_REPORTS_PER_IP_HOUR',
      { warn: warnFn, shouldWarn }
    ),
    votesPerIpHour: parsePositiveIntEnv(
      source.RATE_LIMIT_VOTES_PER_IP_HOUR,
      DEFAULT_RATE_LIMITS.votesPerIpHour,
      'RATE_LIMIT_VOTES_PER_IP_HOUR',
      { warn: warnFn, shouldWarn }
    ),
    resolvePerIpHour: parsePositiveIntEnv(
      source.RATE_LIMIT_RESOLVE_PER_IP_HOUR,
      DEFAULT_RATE_LIMITS.resolvePerIpHour,
      'RATE_LIMIT_RESOLVE_PER_IP_HOUR',
      { warn: warnFn, shouldWarn }
    ),
    planPerMin: parsePositiveIntEnv(
      source.RATE_LIMIT_PLAN_PER_MIN,
      DEFAULT_RATE_LIMITS.planPerMin,
      'RATE_LIMIT_PLAN_PER_MIN',
      { warn: warnFn, shouldWarn }
    ),
    adminFailedPer15Min: parsePositiveIntEnv(
      source.RATE_LIMIT_ADMIN_FAILED_PER_15MIN,
      DEFAULT_RATE_LIMITS.adminFailedPer15Min,
      'RATE_LIMIT_ADMIN_FAILED_PER_15MIN',
      { warn: warnFn, shouldWarn }
    ),
    newDevicesPerIpHour: parsePositiveIntEnv(
      source.RATE_LIMIT_NEW_DEVICES_PER_IP_HOUR,
      DEFAULT_RATE_LIMITS.newDevicesPerIpHour,
      'RATE_LIMIT_NEW_DEVICES_PER_IP_HOUR',
      { warn: warnFn, shouldWarn }
    ),
  });

  const cleanup: Readonly<CleanupConfig> = Object.freeze({
    intervalMin: parsePositiveIntEnv(
      source.CLEANUP_INTERVAL_MIN,
      DEFAULT_CLEANUP.intervalMin,
      'CLEANUP_INTERVAL_MIN',
      { warn: warnFn, shouldWarn }
    ),
    reportRetentionDays: parsePositiveIntEnv(
      source.REPORT_RETENTION_DAYS,
      DEFAULT_CLEANUP.reportRetentionDays,
      'REPORT_RETENTION_DAYS',
      { warn: warnFn, shouldWarn }
    ),
    deviceRetentionDays: parsePositiveIntEnv(
      source.DEVICE_RETENTION_DAYS,
      DEFAULT_CLEANUP.deviceRetentionDays,
      'DEVICE_RETENTION_DAYS',
      { warn: warnFn, shouldWarn }
    ),
  });

  const moderation: Readonly<ModerationConfig> = Object.freeze({
    autoHideFlagThreshold: parsePositiveIntEnv(
      source.AUTO_HIDE_FLAG_THRESHOLD,
      DEFAULT_MODERATION.autoHideFlagThreshold,
      'AUTO_HIDE_FLAG_THRESHOLD',
      { warn: warnFn, shouldWarn }
    ),
    resolveThreshold: parsePositiveIntEnv(
      source.RESOLVE_THRESHOLD,
      DEFAULT_MODERATION.resolveThreshold,
      'RESOLVE_THRESHOLD',
      { warn: warnFn, shouldWarn }
    ),
    resolveIpDedupMin: parsePositiveIntEnv(
      source.RESOLVE_IP_DEDUP_MIN,
      DEFAULT_MODERATION.resolveIpDedupMin,
      'RESOLVE_IP_DEDUP_MIN',
      { warn: warnFn, shouldWarn }
    ),
    reportCancelWindowSec: parsePositiveIntEnv(
      source.REPORT_CANCEL_WINDOW_SEC,
      DEFAULT_MODERATION.reportCancelWindowSec,
      'REPORT_CANCEL_WINDOW_SEC',
      { warn: warnFn, shouldWarn }
    ),
  });

  const serviceHours: Readonly<ServiceHoursConfig> = Object.freeze({
    krlToleranceMin: parseNonNegativeIntEnv(
      source.KRL_SERVICE_TOLERANCE_MIN,
      DEFAULT_SERVICE_HOURS.krlToleranceMin,
      'KRL_SERVICE_TOLERANCE_MIN',
      { warn: warnFn, shouldWarn }
    ),
  });

  const routing: Readonly<RoutingConfig> = Object.freeze({
    cheapestMaxTimeRatio: parseNonNegativeFloatEnv(
      source.CHEAPEST_MAX_TIME_RATIO,
      DEFAULT_ROUTING.cheapestMaxTimeRatio,
      'CHEAPEST_MAX_TIME_RATIO',
      { warn: warnFn, shouldWarn }
    ),
  });

  const trustProxy = parseTrustProxy(source.TRUST_PROXY);
  if (trustProxy === true && nodeEnv === 'production' && shouldWarn && typeof warnFn === 'function') {
    warnFn(
      '[config/env] Warning: TRUST_PROXY=true trusts all X-Forwarded-For hops and allows IP spoofing. Prefer a hop count (e.g. 1) or trusted proxy subnet.'
    );
  }

  return Object.freeze({
    nodeEnv,
    port,
    databaseUrl: source.DATABASE_URL,
    corsOrigin,
    adminKey: adminKey || undefined,
    trustProxy,
    rateLimits,
    cleanup,
    moderation,
    serviceHours,
    routing,
  });
}

export const env = buildEnv(process.env);
