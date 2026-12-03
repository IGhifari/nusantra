import rateLimit from 'express-rate-limit';

function buildLimiter({ windowMs, limit, errorMessage }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: errorMessage },
  });
}

export function createRateLimiters(overrides = {}) {
  const globalLimiter = buildLimiter({
    windowMs: overrides.global?.windowMs ?? 60 * 1000,
    limit: overrides.global?.limit ?? 120,
    errorMessage: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.',
  });

  const createReportLimiter = buildLimiter({
    windowMs: overrides.createReport?.windowMs ?? 60 * 60 * 1000,
    limit: overrides.createReport?.limit ?? 10,
    errorMessage: 'Terlalu banyak laporan dari IP ini. Coba lagi nanti.',
  });

  const voteLimiter = buildLimiter({
    windowMs: overrides.vote?.windowMs ?? 60 * 60 * 1000,
    limit: overrides.vote?.limit ?? 60,
    errorMessage: 'Terlalu banyak aksi voting dari IP ini. Coba lagi nanti.',
  });

  const routePlanLimiter = buildLimiter({
    windowMs: overrides.routePlan?.windowMs ?? 60 * 1000,
    limit: overrides.routePlan?.limit ?? 30,
    errorMessage: 'Terlalu banyak pencarian rute. Coba lagi sebentar lagi.',
  });

  const adminLimiter = buildLimiter({
    windowMs: overrides.admin?.windowMs ?? 15 * 60 * 1000,
    limit: overrides.admin?.limit ?? 20,
    errorMessage: 'Terlalu banyak permintaan admin. Coba lagi nanti.',
  });

  return {
    globalLimiter,
    createReportLimiter,
    voteLimiter,
    routePlanLimiter,
    adminLimiter,
  };
}
