'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isStopsResponse, readApiJson } from '../lib/contracts';
import { API_URL } from '../lib/transitMeta';
import type { Stop } from '../types/transit';
import { NATIONAL_REGIONS_PARAM } from './useUnifiedNetwork';

export interface MapViewport {
  bbox: string;
  zoom: number;
}

interface ViewportCacheEntry {
  stops: Stop[];
  totalCount: number;
  truncated: boolean;
}

const VIEWPORT_STOPS_LIMIT = '1500';
const VIEWPORT_MIN_ZOOM = 9;
const MAX_VIEWPORT_CACHE_ENTRIES = 16;

function filterStopsByBbox(stops: Stop[], bbox: string): Stop[] {
  const parts = bbox.split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return stops;
  const [minLng, minLat, maxLng, maxLat] = parts;
  return stops.filter((s) => {
    if (s.latitude < minLat || s.latitude > maxLat) return false;
    return minLng < maxLng
      ? s.longitude >= minLng && s.longitude <= maxLng
      : s.longitude >= minLng || s.longitude <= maxLng;
  });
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
  const cacheRef = useRef<Map<string, ViewportCacheEntry>>(new Map());
  const fallbackRef = useRef<Stop[]>(fallbackStops);
  fallbackRef.current = fallbackStops;

  const regionsKey = useMemo(() => {
    if (Array.isArray(regionCodes) && regionCodes.length > 0) {
      return [...new Set(regionCodes)].join(',');
    }
    return NATIONAL_REGIONS_PARAM;
  }, [regionCodes]);

  const bbox = viewport && viewport.zoom >= VIEWPORT_MIN_ZOOM ? viewport.bbox : '';

  useEffect(() => {
    if (!enabled || !bbox) {
      setHasLoaded(false);
      return;
    }

    const cacheKey = `${regionsKey}|${modeFilter}|${onlyReported ? '1' : '0'}|${bbox}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      // Refresh LRU position
      cacheRef.current.delete(cacheKey);
      cacheRef.current.set(cacheKey, cached);
      setStops(cached.stops);
      setTotalCount(cached.totalCount);
      setTruncated(cached.truncated);
      setHasLoaded(true);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({
      regions: regionsKey,
      bbox,
      limit: VIEWPORT_STOPS_LIMIT,
    });
    if (modeFilter !== 'all') params.set('mode', modeFilter);
    if (onlyReported) params.set('has_reports', 'true');

    setLoading(true);
    fetch(`${API_URL}/api/stops?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        const { ok, data } = await readApiJson(res, isStopsResponse);
        if (!ok) throw new Error(data.error || 'Gagal memuat perhentian viewport.');
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const fromCache = Boolean(data?.cached);
        const list = (data.stops || []).map((s) => (fromCache ? { ...s, live_status: null } : s));
        const resolvedTotal = typeof data.total_count === 'number' ? data.total_count : (data.count ?? list.length);
        const isTrunc = Boolean(data.truncated || data.has_more);
        if (!fromCache) {
          const entry: ViewportCacheEntry = { stops: list, totalCount: resolvedTotal, truncated: isTrunc };
          const cache = cacheRef.current;
          cache.set(cacheKey, entry);
          if (cache.size > MAX_VIEWPORT_CACHE_ENTRIES) {
            const oldestKey = cache.keys().next().value;
            if (oldestKey !== undefined) cache.delete(oldestKey);
          }
        }
        setStops(list);
        setTotalCount(resolvedTotal);
        setTruncated(isTrunc);
        setHasLoaded(true);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        const offlineSubset = filterStopsByBbox(fallbackRef.current, bbox);
        setStops(offlineSubset);
        setTotalCount(offlineSubset.length);
        setTruncated(false);
        setHasLoaded(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, regionsKey, modeFilter, onlyReported, bbox, refreshNonce]);

  const refreshViewport = useCallback(() => {
    cacheRef.current.clear();
    setRefreshNonce((n) => n + 1);
  }, []);

  return {
    stops,
    totalCount,
    truncated,
    hasLoaded,
    loading,
    refreshViewport,
  };
}
