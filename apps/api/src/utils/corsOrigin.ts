export interface ParsedOriginPolicy {
  allowedOrigins: readonly string[];
  invalidEntries: readonly string[];
  hasWildcard: boolean;
}

function normalizeOriginEntry(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed === '*') return '*';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // Reject entries carrying paths, query strings, fragments, or credentials
    if (
      parsed.username ||
      parsed.password ||
      (parsed.pathname !== '' && parsed.pathname !== '/') ||
      parsed.search ||
      parsed.hash
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Parses a comma-separated CORS_ORIGIN string into normalized exact origins.
 * Shared by HTTP CORS middleware and WebSocket Upgrade origin checks so both
 * enforce identical origin allowlist semantics.
 */
export function parseOriginPolicy(rawCorsOrigin: string | undefined | null): ParsedOriginPolicy {
  const allowed: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const part of String(rawCorsOrigin || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const normalized = normalizeOriginEntry(trimmed);
    if (!normalized) {
      invalid.push(trimmed);
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      allowed.push(normalized);
    }
  }

  return {
    allowedOrigins: Object.freeze(allowed),
    invalidEntries: Object.freeze(invalid),
    hasWildcard: seen.has('*'),
  };
}

export function isHttpOriginAllowed(
  origin: string | undefined,
  allowedOrigins: readonly string[]
): boolean {
  // Requests without an Origin header (same-origin navigation, curl, server-to-server)
  if (!origin) return true;
  if (allowedOrigins.includes('*')) return true;
  const normalized = normalizeOriginEntry(origin);
  if (!normalized || normalized === '*') return false;
  return allowedOrigins.includes(normalized);
}

export function isWsOriginAllowed(
  origin: string | undefined,
  allowedOrigins: readonly string[],
  nodeEnv: string
): boolean {
  if (!origin) {
    return nodeEnv !== 'production';
  }
  if (allowedOrigins.includes('*')) return true;
  const normalized = normalizeOriginEntry(origin);
  if (!normalized || normalized === '*') return false;
  return allowedOrigins.includes(normalized);
}
