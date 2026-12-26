export const WS_RECONNECT_INITIAL_MS = 1_000;
export const WS_RECONNECT_MAX_MS = 30_000;
export const WS_HEALTHY_CONNECTION_MS = 5_000;

export interface ReconnectDelayOptions {
  initialMs?: number;
  maxMs?: number;
  random?: () => number;
}

/**
 * Computes bounded exponential backoff with ±20% jitter.
 * Attempt 0 -> ~1s, Attempt 1 -> ~2s, ..., capped at maxMs (~30s).
 */
export function computeReconnectDelayMs(
  attempt: number,
  options: ReconnectDelayOptions = {}
): number {
  const initialMs =
    typeof options.initialMs === 'number' && Number.isFinite(options.initialMs) && options.initialMs > 0
      ? options.initialMs
      : WS_RECONNECT_INITIAL_MS;
  const maxMs =
    typeof options.maxMs === 'number' && Number.isFinite(options.maxMs) && options.maxMs > 0
      ? Math.max(initialMs, options.maxMs)
      : Math.max(initialMs, WS_RECONNECT_MAX_MS);
  const safeAttempt = Number.isFinite(attempt) ? Math.max(0, Math.min(30, Math.floor(attempt))) : 0;

  const base = Math.min(maxMs, initialMs * 2 ** safeAttempt);
  const rawRand = options.random ? options.random() : Math.random();
  const rand = Number.isFinite(rawRand) ? Math.min(1, Math.max(0, rawRand)) : 0.5;
  const jittered = Math.round(base * (0.8 + rand * 0.4));
  return Math.min(maxMs, Math.max(Math.min(initialMs, maxMs), jittered));
}
