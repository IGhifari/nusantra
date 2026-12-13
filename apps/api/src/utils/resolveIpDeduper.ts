const DEFAULT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_MAX_ENTRIES = 10_000;
const FULL_PRUNE_MIN_INTERVAL_MS = 1_000;

export interface ResolveIpDeduperOptions {
  windowMs?: number;
  maxEntries?: number;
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
  tryClaim(reportId: unknown, clientIp: unknown, options?: ResolveIpDeduperLookupOptions): boolean;
  commitClaim(reportId: unknown, clientIp: unknown, options?: ResolveIpDeduperRecordOptions): void;
  releaseClaim(reportId: unknown, clientIp: unknown): void;
  size(): number;
  reset(): void;
}

/**
 * In-memory IP deduplicator for community moderation actions ("Sudah normal" resolve
 * and abuse-flag votes). Prevents a single user from spoofing multiple client-generated
 * device IDs from the same IP to dismiss or auto-hide a valid report.
 *
 * Security & privacy limitations (process-local, no raw IP persisted to DB):
 * - Shared carrier-grade NAT (CGNAT) or public Wi-Fi networks may reject a second
 *   legitimate user on the same IP within the dedup window.
 * - State is process-local and resets on server restart (not shared across replicas).
 * - Combined committed + in-flight state is strictly bounded to maxEntries; when full
 *   with unexpired entries, new claims fail closed (rejected) rather than evicting
 *   active deduplication state.
 */
export function createResolveIpDeduper({
  windowMs = DEFAULT_WINDOW_MS,
  maxEntries = DEFAULT_MAX_ENTRIES,
}: ResolveIpDeduperOptions = {}): ResolveIpDeduper {
  const seen = new Map<string, number>(); // `${reportId}:${ip}` -> expiresAtMs
  const inFlight = new Set<string>();
  let lastPruneAt = -Infinity;

  function pruneIfDue(now: number): void {
    if (seen.size === 0 || now - lastPruneAt < FULL_PRUNE_MIN_INTERVAL_MS) return;
    lastPruneAt = now;
    for (const [k, exp] of seen.entries()) {
      if (exp <= now) seen.delete(k);
    }
  }

  function makeKey(reportId: unknown, clientIp: unknown): string {
    return `${Number(reportId)}:${String(clientIp || 'unknown').trim() || 'unknown'}`;
  }

  function hasActiveEntry(key: string, now: number): boolean {
    if (inFlight.has(key)) return true;
    const exp = seen.get(key);
    if (exp === undefined) return false;
    if (exp <= now) {
      seen.delete(key);
      return false;
    }
    return true;
  }

  function writeEntry(key: string, now: number, ttl: number): void {
    if (ttl <= 0) return;
    if (!seen.has(key) && seen.size + inFlight.size >= maxEntries) {
      pruneIfDue(now);
      if (seen.size + inFlight.size >= maxEntries) {
        // Fail closed: never evict active unexpired deduplication state
        return;
      }
    }
    seen.set(key, now + ttl);
  }

  return {
    isDuplicate(
      reportId: unknown,
      clientIp: unknown,
      { now = Date.now() }: ResolveIpDeduperLookupOptions = {}
    ): boolean {
      return hasActiveEntry(makeKey(reportId, clientIp), now);
    },
    record(
      reportId: unknown,
      clientIp: unknown,
      { now = Date.now(), customWindowMs }: ResolveIpDeduperRecordOptions = {}
    ): void {
      const ttl = customWindowMs ?? windowMs;
      writeEntry(makeKey(reportId, clientIp), now, ttl);
    },
    tryClaim(
      reportId: unknown,
      clientIp: unknown,
      { now = Date.now() }: ResolveIpDeduperLookupOptions = {}
    ): boolean {
      const key = makeKey(reportId, clientIp);
      if (hasActiveEntry(key, now)) return false;
      if (seen.size + inFlight.size >= maxEntries) {
        pruneIfDue(now);
        if (seen.size + inFlight.size >= maxEntries) {
          // Fail closed on capacity exhaustion without evicting unexpired state
          return false;
        }
      }
      inFlight.add(key);
      return true;
    },
    commitClaim(
      reportId: unknown,
      clientIp: unknown,
      { now = Date.now(), customWindowMs }: ResolveIpDeduperRecordOptions = {}
    ): void {
      const key = makeKey(reportId, clientIp);
      inFlight.delete(key);
      const ttl = customWindowMs ?? windowMs;
      writeEntry(key, now, ttl);
    },
    releaseClaim(reportId: unknown, clientIp: unknown): void {
      inFlight.delete(makeKey(reportId, clientIp));
    },
    size(): number {
      return seen.size + inFlight.size;
    },
    reset(): void {
      seen.clear();
      inFlight.clear();
      lastPruneAt = -Infinity;
    },
  };
}

export const defaultResolveIpDeduper = createResolveIpDeduper();
export const defaultFlagIpDeduper = createResolveIpDeduper();
