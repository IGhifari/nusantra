const DEFAULT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_MAX_DEVICES = 20;

export function createDeviceCreationLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  maxDevices = DEFAULT_MAX_DEVICES,
} = {}) {
  const buckets = new Map(); // ip -> number[] (timestamps)

  function consume(ip) {
    const key = ip || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const prev = buckets.get(key) || [];
    const recent = prev.filter((ts) => ts > cutoff);

    if (recent.length >= maxDevices) {
      buckets.set(key, recent);
      return false;
    }

    recent.push(now);
    buckets.set(key, recent);
    return true;
  }

  function reset() {
    buckets.clear();
  }

  return { consume, reset };
}

export const defaultDeviceCreationLimiter = createDeviceCreationLimiter();
