const DEFAULT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ENTRIES = 10_000;

export interface ResolveIpDeduperOptions {
  windowMs?: number;
}

export interface ResolveIpDeduperLookupOptions {
  now?: number;
}

export interface ResolveIpDeduperRecordOptions {
  now?: number;
  customWindowMs?: number;
}

export interface ResolveIpDeduper {
  isDuplicate(reportId: unknown, clientIp: unknown, options?: ResolveIpDeduperLookupOptions): boolean;
  record(reportId: unknown, clientIp: unknown, options?: ResolveIpDeduperRecordOptions): void;
  reset(): void;
}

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
export function createResolveIpDeduper({
  windowMs = DEFAULT_WINDOW_MS,
}: ResolveIpDeduperOptions = {}): ResolveIpDeduper {
  const seen = new Map<string, number>(); // `${reportId}:${ip}` -> expiresAtMs

  function prune(now: number): void {
    if (seen.size === 0) return;
    for (const [k, exp] of seen.entries()) {
      if (exp <= now) seen.delete(k);
    }
  }

  function makeKey(reportId: unknown, clientIp: unknown): string {
    return `${Number(reportId)}:${String(clientIp || 'unknown').trim() || 'unknown'}`;
  }

  return {
    isDuplicate(
      reportId: unknown,
      clientIp: unknown,
      { now = Date.now() }: ResolveIpDeduperLookupOptions = {}
    ): boolean {
      const key = makeKey(reportId, clientIp);
      const exp = seen.get(key);
      if (exp === undefined) return false;
      if (exp <= now) {
        seen.delete(key);
        return false;
      }
      return true;
    },
    record(
      reportId: unknown,
      clientIp: unknown,
      { now = Date.now(), customWindowMs }: ResolveIpDeduperRecordOptions = {}
    ): void {
      if (seen.size >= MAX_ENTRIES) prune(now);
      const ttl = customWindowMs ?? windowMs;
      if (ttl <= 0) return;
      seen.set(makeKey(reportId, clientIp), now + ttl);
    },
    reset(): void {
      seen.clear();
    },
  };
}

export const defaultResolveIpDeduper = createResolveIpDeduper();
