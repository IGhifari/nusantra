import type { EntityId } from '../types/transit';

export const DEFAULT_MAX_TRACKED_REPORT_IDS = 500;

export interface BoundedReportIdTracker {
  record(id: EntityId): boolean;
  recordMany(ids: Iterable<EntityId>): void;
  has(id: EntityId): boolean;
  reset(): void;
  size(): number;
}

export function createBoundedReportIdTracker(
  maxSize = DEFAULT_MAX_TRACKED_REPORT_IDS
): BoundedReportIdTracker {
  const cap = Math.max(1, Math.floor(maxSize));
  const seen = new Set<number>();

  const toNumericId = (id: EntityId): number | null => {
    const num = Number(id);
    return Number.isFinite(num) ? num : null;
  };

  return {
    record(id: EntityId): boolean {
      const num = toNumericId(id);
      if (num === null || seen.has(num)) return false;
      seen.add(num);
      if (seen.size > cap) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      return true;
    },
    recordMany(ids: Iterable<EntityId>): void {
      for (const id of ids) {
        this.record(id);
      }
    },
    has(id: EntityId): boolean {
      const num = toNumericId(id);
      return num !== null && seen.has(num);
    },
    reset(): void {
      seen.clear();
    },
    size(): number {
      return seen.size;
    },
  };
}
