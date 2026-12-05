const DEFAULT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ENTRIES = 10_000;

/**
 * In-memory IP deduplicator for community "Sudah normal" (resolve) votes.
 * Prevents a single user from spoofing multiple client-generated device IDs from
 * the same IP to immediately dismiss a valid disruption report.
 *
 * Limitations (documented in README):
 * - Shared carrier-grade NAT (CGNAT) networks may reject a second legitimate user
 *   on the same IP within the dedup window.
 * - State is process-local and resets on server restart.
 */
export function createResolveIpDeduper({ windowMs = DEFAULT_WINDOW_MS } = {}) {
  const seen = new Map(); // `${reportId}:${ip}` -> expiresAtMs

  function prune(now) {
    if (seen.size === 0) return;
    for (const [k, exp] of seen.entries()) {
      if (exp <= now) seen.delete(k);
    }
  }

  function makeKey(reportId, clientIp) {
    return `${Number(reportId)}:${String(clientIp || 'unknown').trim() || 'unknown'}`;
  }

  return {
    isDuplicate(reportId, clientIp, { now = Date.now() } = {}) {
      const key = makeKey(reportId, clientIp);
      const exp = seen.get(key);
      if (exp === undefined) return false;
      if (exp <= now) {
        seen.delete(key);
        return false;
      }
      return true;
    },
    record(reportId, clientIp, { now = Date.now(), customWindowMs } = {}) {
      if (seen.size >= MAX_ENTRIES) prune(now);
      const ttl = customWindowMs ?? windowMs;
      if (ttl <= 0) return;
      seen.set(makeKey(reportId, clientIp), now + ttl);
    },
    reset() {
      seen.clear();
    },
  };
}

export const defaultResolveIpDeduper = createResolveIpDeduper();
