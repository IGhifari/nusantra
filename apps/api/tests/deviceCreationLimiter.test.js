import { describe, it, expect } from 'vitest';
import { createDeviceCreationLimiter } from '../src/utils/deviceCreationLimiter.js';

describe('Phase 13.3: DeviceCreationLimiter memory and resource hardening', () => {
  it('enforces existing per-IP device creation limits and recovers after window expiry', () => {
    const limiter = createDeviceCreationLimiter({ windowMs: 1_000, maxDevices: 2, maxEntries: 10 });

    expect(limiter.consume('198.51.100.1', { now: 100 })).toBe(true);
    expect(limiter.consume('198.51.100.1', { now: 200 })).toBe(true);
    // 3rd attempt within window is rejected
    expect(limiter.consume('198.51.100.1', { now: 300 })).toBe(false);
    expect(limiter.size()).toBe(1);

    // After first timestamp expires (100 + 1000 = 1100), one slot recovers
    expect(limiter.consume('198.51.100.1', { now: 1_101 })).toBe(true);
    expect(limiter.consume('198.51.100.1', { now: 1_150 })).toBe(false);

    // After full window expiry, both slots recover
    expect(limiter.consume('198.51.100.1', { now: 3_000 })).toBe(true);
    expect(limiter.consume('198.51.100.1', { now: 3_001 })).toBe(true);
    expect(limiter.consume('198.51.100.1', { now: 3_002 })).toBe(false);
  });

  it('removes expired entries incrementally and keeps storage strictly bounded under high-cardinality traffic', () => {
    const limiter = createDeviceCreationLimiter({ windowMs: 1_000, maxDevices: 5, maxEntries: 5 });

    // Fill to capacity at t=100
    for (let i = 0; i < 5; i++) {
      expect(limiter.consume(`10.0.0.${i}`, { now: 100 })).toBe(true);
    }
    expect(limiter.size()).toBe(5);

    // Advance clock past window -> expired entries are pruned when new IPs arrive
    expect(limiter.consume('10.0.1.1', { now: 1_500 })).toBe(true);
    // Incremental prune removed up to 4 expired head entries + added 1 new -> size <= 2
    expect(limiter.size()).toBeLessThanOrEqual(2);

    // Another new IP clears remaining expired entry
    expect(limiter.consume('10.0.1.2', { now: 1_501 })).toBe(true);
    expect(limiter.size()).toBe(2);
  });

  it('fails closed on capacity exhaustion without evicting active rate-limited IPs', () => {
    const limiter = createDeviceCreationLimiter({ windowMs: 60_000, maxDevices: 2, maxEntries: 3 });

    // Exhaust limit for attacker IP A
    expect(limiter.consume('203.0.113.1', { now: 1_000 })).toBe(true);
    expect(limiter.consume('203.0.113.1', { now: 1_001 })).toBe(true);
    expect(limiter.consume('203.0.113.1', { now: 1_002 })).toBe(false);

    // Fill remaining 2 capacity slots with active IPs B and C
    expect(limiter.consume('203.0.113.2', { now: 1_003 })).toBe(true);
    expect(limiter.consume('203.0.113.3', { now: 1_004 })).toBe(true);
    expect(limiter.size()).toBe(3);

    // High-cardinality flood of new IPs must fail closed and NEVER exceed maxEntries
    for (let i = 10; i < 30; i++) {
      expect(limiter.consume(`198.51.100.${i}`, { now: 1_005 })).toBe(false);
    }
    expect(limiter.size()).toBe(3);

    // Attacker IP A MUST remain rate-limited (was NOT evicted under capacity pressure)
    expect(limiter.consume('203.0.113.1', { now: 1_006 })).toBe(false);

    // Existing active IP B still has 1 remaining slot in its own bucket
    expect(limiter.consume('203.0.113.2', { now: 1_007 })).toBe(true);
    expect(limiter.consume('203.0.113.2', { now: 1_008 })).toBe(false);
  });

  it('preserves limiter correctness under concurrent calls', async () => {
    const limiter = createDeviceCreationLimiter({ windowMs: 60_000, maxDevices: 3, maxEntries: 50 });

    const results = await Promise.all(
      Array.from({ length: 10 }, () => Promise.resolve().then(() => limiter.consume('198.51.100.55', { now: 5_000 })))
    );

    expect(results.filter(Boolean)).toHaveLength(3);
    expect(results.filter((v) => !v)).toHaveLength(7);
    expect(limiter.size()).toBe(1);
  });

  it('handles high-cardinality churn without excessive per-request work', () => {
    const limiter = createDeviceCreationLimiter({ windowMs: 1_000, maxDevices: 5, maxEntries: 500 });
    let now = 1_000;
    const start = performance.now();

    // 5,000 distinct IPs advancing smoothly in time across multiple windows
    for (let i = 0; i < 5_000; i++) {
      now += 10;
      limiter.consume(`10.${(i >> 8) & 255}.${i & 255}.1`, { now });
      expect(limiter.size()).toBeLessThanOrEqual(500);
    }

    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(1_000);
  });
});
