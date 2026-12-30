import type { Stop } from '../types/transit';

export interface ViewportCacheEntry {
  stops: Stop[];
  totalCount: number;
  truncated: boolean;
}

export interface ViewportRequestHandle {
  readonly epoch: number;
  readonly seq: number;
  readonly key: string;
  readonly controller: AbortController;
  readonly signal: AbortSignal;
}

export interface ViewportStopsControllerOptions {
  maxEntries?: number;
  coalesceWindowMs?: number;
  now?: () => number;
}

export interface ViewportStopsController {
  activate(): void;
  peekCached(key: string): ViewportCacheEntry | null;
  getCached(key: string): ViewportCacheEntry | null;
  beginRequest(key: string): ViewportRequestHandle;
  isCurrent(handle: ViewportRequestHandle): boolean;
  commitSuccess(
    handle: ViewportRequestHandle,
    entry: ViewportCacheEntry,
    fromCache: boolean
  ): boolean;
  finishError(handle: ViewportRequestHandle): boolean;
  handleOffline(): void;
  requestRecovery(currentKey: string): boolean;
  cancelActive(): void;
  dispose(): void;
  getCacheSize(): number;
  getEpoch(): number;
  isOffline(): boolean;
}

export const VIEWPORT_STOPS_LIMIT = '1500';
export const VIEWPORT_MIN_ZOOM = 9;
export const MAX_VIEWPORT_CACHE_ENTRIES = 16;
export const VIEWPORT_RECOVERY_COALESCE_WINDOW_MS = 1500;

export function buildViewportCacheKey(
  regionsKey: string,
  modeFilter: string,
  onlyReported: boolean,
  bbox: string
): string {
  return `${regionsKey}|${modeFilter}|${onlyReported ? '1' : '0'}|${bbox}`;
}

export function stripLiveStatusFromStops(stops: readonly Stop[]): Stop[] {
  return stops.map((stop) => (stop.live_status ? { ...stop, live_status: null } : stop));
}

export function filterStopsByBbox(
  stops: readonly Stop[],
  bbox: string,
  options: { stripLive?: boolean } = {}
): Stop[] {
  const parts = bbox.split(',').map(Number);
  const filtered =
    parts.length !== 4 || parts.some((n) => !Number.isFinite(n))
      ? [...stops]
      : stops.filter((s) => {
          const [minLng, minLat, maxLng, maxLat] = parts;
          if (s.latitude < minLat || s.latitude > maxLat) return false;
          return minLng < maxLng
            ? s.longitude >= minLng && s.longitude <= maxLng
            : s.longitude >= minLng || s.longitude <= maxLng;
        });
  return options.stripLive ? stripLiveStatusFromStops(filtered) : filtered;
}

export function createViewportStopsController(
  options: ViewportStopsControllerOptions = {}
): ViewportStopsController {
  const maxEntries = options.maxEntries ?? MAX_VIEWPORT_CACHE_ENTRIES;
  const coalesceWindowMs = options.coalesceWindowMs ?? VIEWPORT_RECOVERY_COALESCE_WINDOW_MS;
  const now = options.now ?? (() => Date.now());

  const cache = new Map<string, ViewportCacheEntry>();
  let epoch = 0;
  let seq = 0;
  let inFlight: ViewportRequestHandle | null = null;
  let offline = false;
  let lastAuthoritativeAtMs = 0;
  let lastAuthoritativeKey = '';
  let disposed = false;

  const abortInFlight = () => {
    if (inFlight) {
      const owned = inFlight;
      inFlight = null;
      owned.controller.abort();
    }
  };

  return {
    activate: () => {
      disposed = false;
    },
    peekCached: (key) => {
      if (disposed || offline) return null;
      return cache.get(key) ?? null;
    },
    getCached: (key) => {
      if (disposed || offline) return null;
      const cached = cache.get(key);
      if (!cached) return null;
      cache.delete(key);
      cache.set(key, cached);
      return cached;
    },
    beginRequest: (key) => {
      abortInFlight();
      seq += 1;
      const controller = new AbortController();
      const handle: ViewportRequestHandle = {
        epoch,
        seq,
        key,
        controller,
        signal: controller.signal,
      };
      inFlight = handle;
      return handle;
    },
    isCurrent: (handle) =>
      !disposed &&
      !offline &&
      handle.epoch === epoch &&
      handle.seq === seq &&
      !handle.signal.aborted,
    commitSuccess: (handle, entry, fromCache) => {
      if (inFlight === handle) {
        inFlight = null;
      }
      if (
        disposed ||
        offline ||
        handle.epoch !== epoch ||
        handle.seq !== seq ||
        handle.signal.aborted
      ) {
        return false;
      }
      if (!fromCache) {
        cache.delete(handle.key);
        cache.set(handle.key, entry);
        if (cache.size > maxEntries) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) cache.delete(oldestKey);
        }
        lastAuthoritativeAtMs = now();
        lastAuthoritativeKey = handle.key;
      }
      return true;
    },
    finishError: (handle) => {
      if (inFlight === handle) {
        inFlight = null;
      }
      return !disposed && handle.epoch === epoch && handle.seq === seq && !handle.signal.aborted;
    },
    handleOffline: () => {
      offline = true;
      epoch += 1;
      seq += 1;
      abortInFlight();
      cache.clear();
      lastAuthoritativeAtMs = 0;
      lastAuthoritativeKey = '';
    },
    requestRecovery: (currentKey) => {
      if (disposed) return false;
      const wasOffline = offline;
      offline = false;

      if (!wasOffline && currentKey) {
        if (
          inFlight &&
          inFlight.epoch === epoch &&
          inFlight.key === currentKey &&
          !inFlight.signal.aborted
        ) {
          return false;
        }
        if (
          lastAuthoritativeKey === currentKey &&
          lastAuthoritativeAtMs > 0 &&
          now() - lastAuthoritativeAtMs < coalesceWindowMs
        ) {
          return false;
        }
      }

      epoch += 1;
      seq += 1;
      abortInFlight();
      cache.clear();
      lastAuthoritativeAtMs = 0;
      lastAuthoritativeKey = '';
      return true;
    },
    cancelActive: () => {
      seq += 1;
      abortInFlight();
    },
    dispose: () => {
      disposed = true;
      epoch += 1;
      seq += 1;
      abortInFlight();
      cache.clear();
      lastAuthoritativeAtMs = 0;
      lastAuthoritativeKey = '';
    },
    getCacheSize: () => cache.size,
    getEpoch: () => epoch,
    isOffline: () => offline,
  };
}
