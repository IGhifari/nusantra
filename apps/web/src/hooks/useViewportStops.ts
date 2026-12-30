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

export function useViewportStops({
  regionCodes = null,
  modeFilter,
  onlyReported,
  enabled,
  viewport,
  fallbackStops,
}: UseViewportStopsOptions) {
  const [stops, setStops] = useState<Stop[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [controller] = useState(createViewportStopsController);
  const fallbackRef = useRef<Stop[]>(fallbackStops);
  fallbackRef.current = fallbackStops;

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
  activeCacheKeyRef.current = activeCacheKey;

  useEffect(() => {
    controller.activate();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      controller.handleOffline();
    }

    function handleOffline() {
      controller.handleOffline();
      setLoading(false);
      setStops((prev) => stripLiveStatusFromStops(prev));
    }

    function handleOnline() {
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
      setHasLoaded(false);
      setLoading(false);
      return undefined;
    }

    const cacheKey = activeCacheKey;
    const isBrowserOffline =
      controller.isOffline() || (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (isBrowserOffline) {
      controller.handleOffline();
      const offlineSubset = filterStopsByBbox(fallbackRef.current, bbox, { stripLive: true });
      setStops(offlineSubset);
      setTotalCount(offlineSubset.length);
      setTruncated(false);
      setHasLoaded(true);
      setLoading(false);
      return undefined;
    }

    const cached = controller.getCached(cacheKey);
    if (cached) {
      setStops(cached.stops);
      setTotalCount(cached.totalCount);
      setTruncated(cached.truncated);
      setHasLoaded(true);
      setLoading(false);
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

    setLoading(true);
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
        setStops(list);
        setTotalCount(resolvedTotal);
        setTruncated(isTrunc);
        setHasLoaded(true);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || !controller.finishError(handle)) return;
        const offlineSubset = filterStopsByBbox(fallbackRef.current, bbox, { stripLive: true });
        setStops(offlineSubset);
        setTotalCount(offlineSubset.length);
        setTruncated(false);
        setHasLoaded(true);
        setLoading(false);
      });

    return () => {
      controller.cancelActive();
    };
  }, [controller, enabled, regionsKey, modeFilter, onlyReported, bbox, activeCacheKey, refreshNonce]);

  const refreshViewport = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      controller.handleOffline();
      setLoading(false);
      setStops((prev) => stripLiveStatusFromStops(prev));
      return;
    }
    if (controller.requestRecovery(activeCacheKeyRef.current)) {
      setRefreshNonce((n) => n + 1);
    }
  }, [controller]);

  return {
    stops,
    totalCount,
    truncated,
    hasLoaded,
    loading,
    refreshViewport,
  };
}
