import rateLimit from 'express-rate-limit';
import { DEFAULT_RATE_LIMITS, env } from '../config/env.js';

function buildLimiter({ windowMs, limit, errorMessage, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    message: { error: errorMessage },
  });
}

export function createRateLimiters(overrides = {}) {
  const configured = env.rateLimits || DEFAULT_RATE_LIMITS;

  const globalLimiter = buildLimiter({
    windowMs: overrides.global?.windowMs ?? 60 * 1000,
    limit: overrides.global?.limit ?? configured.globalPerMin,
    errorMessage: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.',
  });

  const createReportLimiter = buildLimiter({
    windowMs: overrides.createReport?.windowMs ?? 60 * 60 * 1000,
    limit: overrides.createReport?.limit ?? configured.reportsPerIpHour,
    errorMessage: 'Terlalu banyak laporan dari IP ini. Coba lagi nanti.',
  });

  const voteLimiter = buildLimiter({
    windowMs: overrides.vote?.windowMs ?? 60 * 60 * 1000,
    limit: overrides.vote?.limit ?? configured.votesPerIpHour,
    errorMessage: 'Terlalu banyak aksi voting dari IP ini. Coba lagi nanti.',
  });

  const resolveLimiter = buildLimiter({
    windowMs: overrides.resolve?.windowMs ?? 60 * 60 * 1000,
    limit: overrides.resolve?.limit ?? configured.resolvePerIpHour ?? DEFAULT_RATE_LIMITS.resolvePerIpHour ?? 20,
    errorMessage: 'Terlalu banyak konfirmasi normal dari IP ini. Coba lagi nanti.',
  });

  const routePlanLimiter = buildLimiter({
    windowMs: overrides.routePlan?.windowMs ?? 60 * 1000,
    limit: overrides.routePlan?.limit ?? configured.planPerMin,
    errorMessage: 'Terlalu banyak pencarian rute. Coba lagi sebentar lagi.',
  });

  const adminLimiter = buildLimiter({
    windowMs: overrides.admin?.windowMs ?? 15 * 60 * 1000,
    limit: overrides.admin?.limit ?? configured.adminFailedPer15Min,
    skipSuccessfulRequests: true,
    errorMessage: 'Terlalu banyak percobaan admin gagal. Coba lagi nanti.',
  });

  return {
    globalLimiter,
    createReportLimiter,
    voteLimiter,
    resolveLimiter,
    routePlanLimiter,
    adminLimiter,
  };
}
