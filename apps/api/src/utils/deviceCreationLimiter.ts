import { DEFAULT_RATE_LIMITS, env } from '../config/env.js';

const DEFAULT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_MAX_ENTRIES = 10_000;
const INCREMENTAL_PRUNE_STEPS = 4;
const FULL_PRUNE_MIN_INTERVAL_MS = 1_000;

export interface DeviceCreationLimiterOptions {
  windowMs?: number;
  maxDevices?: number;
  maxEntries?: number;
}

export interface DeviceCreationConsumeOptions {
  now?: number;
}

export interface DeviceCreationLimiter {
  consume(ip: string | undefined | null, options?: DeviceCreationConsumeOptions): boolean;
  size(): number;
  reset(): void;
}

/**
 * Bounded, sliding-window in-memory rate limiter for new guest device creation per IP.
 *
 * Resource & security properties:
 * - No background timers; expired entries are cleaned incrementally in O(1) on new keys
 *   plus a full expired-entry sweep only when maxEntries is reached.
 * - Strict upper bound (buckets.size <= maxEntries).
 * - Fail-closed under capacity exhaustion: never evicts active unexpired rate-limit
 *   buckets to admit new client identities (prevents capacity-pressure limit bypass).
 * - Process-local only; no raw IP addresses are persisted to PostgreSQL.
 */
export function createDeviceCreationLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  maxDevices = env.rateLimits?.newDevicesPerIpHour ?? DEFAULT_RATE_LIMITS.newDevicesPerIpHour,
  maxEntries = DEFAULT_MAX_ENTRIES,
}: DeviceCreationLimiterOptions = {}): DeviceCreationLimiter {
  const buckets = new Map<string, number[]>(); // ip -> sorted ascending timestamps (LRU order)
  let lastFullPruneAt = -Infinity;

  function pruneOldestExpired(cutoff: number, maxChecks: number): void {
    let checked = 0;
    for (const [k, timestamps] of buckets.entries()) {
      if (checked >= maxChecks) break;
      checked += 1;
      const latest = timestamps[timestamps.length - 1];
      if (latest === undefined || latest <= cutoff) {
        buckets.delete(k);
      } else {
        // Map is maintained in least-recently-updated order; once we see an active
        // bucket at the head, subsequent entries are at least as recent.
        break;
      }
    }
  }

  function pruneAllExpired(cutoff: number): void {
    for (const [k, timestamps] of buckets.entries()) {
      const latest = timestamps[timestamps.length - 1];
      if (latest === undefined || latest <= cutoff) {
        buckets.delete(k);
      }
    }
  }

  function consume(
    ip: string | undefined | null,
    { now = Date.now() }: DeviceCreationConsumeOptions = {}
  ): boolean {
    const key = String(ip || 'unknown').trim() || 'unknown';
    const cutoff = now - windowMs;
    const prev = buckets.get(key);

    if (prev !== undefined) {
      const recent = prev.filter((ts) => ts > cutoff);
      if (recent.length >= maxDevices) {
        // Refresh insertion order so active rate-limited keys stay protected from head checks
        buckets.delete(key);
        buckets.set(key, recent);
        return false;
      }
      recent.push(now);
      buckets.delete(key);
      buckets.set(key, recent);
      return true;
    }

    // Amortized O(1) cleanup of expired head entries before admitting a new IP key
    if (buckets.size > 0) {
      pruneOldestExpired(cutoff, INCREMENTAL_PRUNE_STEPS);
    }

    if (buckets.size >= maxEntries) {
      if (now - lastFullPruneAt >= FULL_PRUNE_MIN_INTERVAL_MS) {
        lastFullPruneAt = now;
        pruneAllExpired(cutoff);
      }
      if (buckets.size >= maxEntries) {
        // Fail closed: never evict active rate-limit state to accept a new IP
        return false;
      }
    }

    buckets.set(key, [now]);
    return true;
  }

  function size(): number {
    return buckets.size;
  }

  function reset(): void {
    buckets.clear();
    lastFullPruneAt = -Infinity;
  }

  return { consume, size, reset };
}

export const defaultDeviceCreationLimiter = createDeviceCreationLimiter();
