'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../lib/contracts';
import { fetchNearbyStops } from '../lib/nearbyStops';
import { API_URL } from '../lib/transitMeta';
import { NATIONAL_REGIONS_PARAM } from './useUnifiedNetwork';
import type { Stop } from '../types/transit';
import type { useGeolocation } from './useGeolocation';

interface NearbyStopsOptions {
  regionCodes?: readonly string[] | null;
  requestLocation: ReturnType<typeof useGeolocation>['requestLocation'];
  onStopsLoaded?: (stops: Stop[]) => void;
  onBeforeLocate?: () => void;
  onStatusChange?: (message: string) => void;
}

export function useNearbyStops({
  regionCodes = null,
  requestLocation,
  onStopsLoaded,
  onBeforeLocate,
  onStatusChange,
}: NearbyStopsOptions) {
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState('');
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const regionsKey =
    Array.isArray(regionCodes) && regionCodes.length > 0
      ? [...new Set(regionCodes)].join(',')
      : NATIONAL_REGIONS_PARAM;

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const findNearby = useCallback(() => {
    const requestSeq = ++requestSeqRef.current;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    setNearbyError('');
    if (onBeforeLocate) onBeforeLocate();
    if (onStatusChange) onStatusChange('Mencari stasiun/halte terdekat...');
    setNearbyLoading(true);

    requestLocation(
      async ({ lat, lng }) => {
        if (requestSeq !== requestSeqRef.current) return;

        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
          const isNational = regionsKey === NATIONAL_REGIONS_PARAM;
          const stops = await fetchNearbyStops({
            apiUrl: API_URL,
            lat,
            lng,
            radius: 3000,
            limit: 20,
            regionsParam: isNational ? NATIONAL_REGIONS_PARAM : undefined,
            regionCodes: isNational ? null : regionsKey.split(',').filter(Boolean),
            signal: controller.signal,
            fallbackError: 'Gagal memuat data perhentian terdekat.',
          });
          if (controller.signal.aborted || requestSeq !== requestSeqRef.current) return;

          if (onStopsLoaded) onStopsLoaded(stops);
          if (onStatusChange) onStatusChange(`${stops.length} perhentian dalam radius 3 km`);
        } catch (err) {
          if (controller.signal.aborted || requestSeq !== requestSeqRef.current) return;

          const msg = errorMessage(err) || 'Gagal memuat data perhentian terdekat.';
          setNearbyError(msg);
          if (onStatusChange) onStatusChange(msg);
        } finally {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          if (requestSeq === requestSeqRef.current) {
            setNearbyLoading(false);
          }
        }
      },
      (errMsg) => {
        if (requestSeq !== requestSeqRef.current) return;
        setNearbyError(errMsg);
        setNearbyLoading(false);
        if (onStatusChange) onStatusChange(errMsg);
      }
    );
  }, [regionsKey, requestLocation, onStopsLoaded, onBeforeLocate, onStatusChange]);

  const clearNearbyError = useCallback(() => {
    setNearbyError('');
  }, []);

  return {
    nearbyLoading,
    nearbyError,
    findNearby,
    clearNearbyError,
  };
}
