'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isStopsResponse, readApiJson } from '../lib/contracts';
import { API_URL } from '../lib/transitMeta';
import {
  buildViewportCacheKey,
  createViewportStopsController,
  filterStopsByBbox,
  stripLiveStatusFromStops,
  VIEWPORT_MIN_ZOOM,
  VIEWPORT_STOPS_LIMIT,
} from '../lib/viewportStopsCache';
import type { Stop } from '../types/transit';
import { NATIONAL_REGIONS_PARAM } from './useUnifiedNetwork';

export interface MapViewport {
  bbox: string;
  zoom: number;
}

interface UseViewportStopsOptions {
  regionCodes?: readonly string[] | null;
  modeFilter: string;
  onlyReported: boolean;
  enabled: boolean;
  viewport: MapViewport | null;
  fallbackStops: Stop[];
}

interface ViewportFetchResult {
  key: string;
  stops: Stop[];
  totalCount: number;
  truncated: boolean;
}

const EMPTY_STOPS: Stop[] = [];

export function useViewportStops({
  regionCodes = null,
  modeFilter,
  onlyReported,
  enabled,
  viewport,
  fallbackStops,
}: UseViewportStopsOptions) {
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [fetchResult, setFetchResult] = useState<ViewportFetchResult | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [controller] = useState(createViewportStopsController);
  const fallbackRef = useRef<Stop[]>(fallbackStops);

  const regionsKey = useMemo(() => {
    if (Array.isArray(regionCodes) && regionCodes.length > 0) {
      return [...new Set(regionCodes)].join(',');
    }
    return NATIONAL_REGIONS_PARAM;
  }, [regionCodes]);

  const bbox = viewport && viewport.zoom >= VIEWPORT_MIN_ZOOM ? viewport.bbox : '';
  const activeCacheKey = useMemo(
    () => (enabled && bbox ? buildViewportCacheKey(regionsKey, modeFilter, onlyReported, bbox) : ''),
    [enabled, regionsKey, modeFilter, onlyReported, bbox]
  );
  const activeCacheKeyRef = useRef(activeCacheKey);

  useEffect(() => {
    fallbackRef.current = fallbackStops;
    activeCacheKeyRef.current = activeCacheKey;
  }, [fallbackStops, activeCacheKey]);

  const requestKey = enabled && bbox ? `${activeCacheKey}|${refreshNonce}` : '';

  useEffect(() => {
    controller.activate();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      controller.handleOffline();
    }

    function handleOffline() {
      controller.handleOffline();
      setIsOffline(true);
      setFetchResult(null);
    }

    function handleOnline() {
      setIsOffline(false);
      if (controller.requestRecovery(activeCacheKeyRef.current)) {
        setRefreshNonce((n) => n + 1);
      }
    }

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      controller.dispose();
    };
  }, [controller]);

  useEffect(() => {
    if (!enabled || !bbox) {
      controller.cancelActive();
      return undefined;
    }

    const cacheKey = activeCacheKey;
    const isBrowserOffline =
      isOffline || controller.isOffline() || (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (isBrowserOffline) {
      controller.handleOffline();
      return undefined;
    }

    const cached = controller.getCached(cacheKey);
    if (cached) {
      return undefined;
    }

    const handle = controller.beginRequest(cacheKey);
    const params = new URLSearchParams({
      regions: regionsKey,
      bbox,
      limit: VIEWPORT_STOPS_LIMIT,
    });
    if (modeFilter !== 'all') params.set('mode', modeFilter);
    if (onlyReported) params.set('has_reports', 'true');

    fetch(`${API_URL}/api/stops?${params.toString()}`, { signal: handle.signal })
      .then(async (res) => {
        const { ok, data } = await readApiJson(res, isStopsResponse);
        if (!ok) throw new Error(data.error || 'Gagal memuat perhentian viewport.');
        return data;
      })
      .then((data) => {
        if (!controller.isCurrent(handle)) return;
        const fromCache = Boolean(data?.cached);
        const list = fromCache
          ? stripLiveStatusFromStops(data.stops || [])
          : data.stops || [];
        const resolvedTotal =
          typeof data.total_count === 'number' ? data.total_count : (data.count ?? list.length);
        const isTrunc = Boolean(data.truncated || data.has_more);
        const committed = controller.commitSuccess(
          handle,
          { stops: list, totalCount: resolvedTotal, truncated: isTrunc },
          fromCache
        );
        if (!committed) return;
        setFetchResult({
          key: requestKey,
          stops: list,
          totalCount: resolvedTotal,
          truncated: isTrunc,
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || !controller.finishError(handle)) return;
        const offlineSubset = filterStopsByBbox(fallbackRef.current, bbox, { stripLive: true });
        setFetchResult({
          key: requestKey,
          stops: offlineSubset,
          totalCount: offlineSubset.length,
          truncated: false,
        });
      });

    return () => {
      controller.cancelActive();
    };
  }, [
    controller,
    enabled,
    isOffline,
    regionsKey,
    modeFilter,
    onlyReported,
    bbox,
    activeCacheKey,
    requestKey,
    refreshNonce,
  ]);

  const refreshViewport = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      controller.handleOffline();
      setIsOffline(true);
      setFetchResult(null);
      return;
    }
    setIsOffline(false);
    if (controller.requestRecovery(activeCacheKeyRef.current)) {
      setRefreshNonce((n) => n + 1);
    }
  }, [controller]);

  const offlineSubset = useMemo(
    () =>
      enabled && bbox && isOffline
        ? filterStopsByBbox(fallbackStops, bbox, { stripLive: true })
        : null,
    [enabled, bbox, isOffline, fallbackStops]
  );

  const cachedEntry = enabled && bbox && !isOffline ? controller.peekCached(activeCacheKey) : null;

  if (!enabled || !bbox) {
    return {
      stops: EMPTY_STOPS,
      totalCount: 0,
      truncated: false,
      hasLoaded: false,
      loading: false,
      refreshViewport,
    };
  }

  if (offlineSubset !== null) {
    return {
      stops: offlineSubset,
      totalCount: offlineSubset.length,
      truncated: false,
      hasLoaded: true,
      loading: false,
      refreshViewport,
    };
  }

  if (cachedEntry !== null) {
    return {
      stops: cachedEntry.stops,
      totalCount: cachedEntry.totalCount,
      truncated: cachedEntry.truncated,
      hasLoaded: true,
      loading: false,
      refreshViewport,
    };
  }

  if (fetchResult && fetchResult.key === requestKey) {
    return {
      stops: fetchResult.stops,
      totalCount: fetchResult.totalCount,
      truncated: fetchResult.truncated,
      hasLoaded: true,
      loading: false,
      refreshViewport,
    };
  }

  return {
    stops: fetchResult?.stops ?? EMPTY_STOPS,
    totalCount: fetchResult?.totalCount ?? 0,
    truncated: fetchResult?.truncated ?? false,
    hasLoaded: Boolean(fetchResult),
    loading: true,
    refreshViewport,
  };
}
