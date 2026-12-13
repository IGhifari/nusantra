'use client';
import { readApiJson, isStopsResponse, errorMessage } from '../lib/contracts';


import type { Stop, EntityId } from '../types/transit';
import type { useGeolocation } from './useGeolocation';

import { useCallback, useState } from 'react';
import { API_URL } from '../lib/transitMeta';
import { SUPPORTED_REGION_CODES } from './useUnifiedNetwork';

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

  const regionsKey =
    Array.isArray(regionCodes) && regionCodes.length > 0
      ? [...new Set(regionCodes)].join(',')
      : SUPPORTED_REGION_CODES.join(',');

  const findNearby = useCallback(() => {
    setNearbyError('');
    if (onBeforeLocate) onBeforeLocate();
    if (onStatusChange) onStatusChange('Mencari stasiun/halte terdekat...');
    setNearbyLoading(true);

    requestLocation(
      async ({ lat, lng }) => {
        try {
          const targetRegions = regionsKey.split(',').filter(Boolean);
          const responses = await Promise.all(
            targetRegions.map(async (rCode) => {
              const params = new URLSearchParams({
                lat: String(lat),
                lng: String(lng),
                radius: '3000',
                region: rCode,
              });
              const res = await fetch(`${API_URL}/api/stops/nearby?${params.toString()}`);
              const { ok, data } = await readApiJson(res, isStopsResponse);
              if (!ok) {
                throw new Error(data.error || 'Gagal memuat data perhentian terdekat.');
              }
              return data.stops || [];
            })
          );
          const deduped = new Map<EntityId, Stop>();
          for (const stopsList of responses) {
            for (const stop of stopsList) {
              if (!deduped.has(stop.id)) deduped.set(stop.id, stop);
            }
          }
          const merged = [...deduped.values()]
            .sort((a, b) => (a.distance_m ?? 999999) - (b.distance_m ?? 999999))
            .slice(0, 20);
          if (onStopsLoaded) onStopsLoaded(merged);
          if (onStatusChange) onStatusChange(`${merged.length} perhentian dalam radius 3 km`);
        } catch (err) {
          const msg = errorMessage(err) || 'Gagal memuat data perhentian terdekat.';
          setNearbyError(msg);
          if (onStatusChange) onStatusChange(msg);
        } finally {
          setNearbyLoading(false);
        }
      },
      (errMsg) => {
        setNearbyError(errMsg);
        setNearbyLoading(false);
        if (onStatusChange) onStatusChange(errMsg);
      }
    );
  }, [regionsKey, requestLocation, onStopsLoaded, onBeforeLocate, onStatusChange]);

  return {
    nearbyLoading,
    nearbyError,
    findNearby,
    clearNearbyError: () => setNearbyError(''),
  };
}
