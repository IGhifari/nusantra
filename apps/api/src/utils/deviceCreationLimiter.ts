import { DEFAULT_RATE_LIMITS, env } from '../config/env.js';

const DEFAULT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export interface DeviceCreationLimiterOptions {
  windowMs?: number;
  maxDevices?: number;
}

export interface DeviceCreationLimiter {
  consume(ip: string | undefined | null): boolean;
  reset(): void;
}

export function createDeviceCreationLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  maxDevices = env.rateLimits?.newDevicesPerIpHour ?? DEFAULT_RATE_LIMITS.newDevicesPerIpHour,
}: DeviceCreationLimiterOptions = {}): DeviceCreationLimiter {
  const buckets = new Map<string, number[]>(); // ip -> number[] (timestamps)

  function consume(ip: string | undefined | null): boolean {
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

  function reset(): void {
    buckets.clear();
  }

  return { consume, reset };
}

export const defaultDeviceCreationLimiter = createDeviceCreationLimiter();
