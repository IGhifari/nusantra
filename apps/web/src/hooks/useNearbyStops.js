'use client';

import { useCallback, useState } from 'react';
import { API_URL } from '../lib/transitMeta';

export function useNearbyStops({
  regionCode = 'jabodetabek',
  requestLocation,
  onStopsLoaded,
  onBeforeLocate,
  onStatusChange,
}) {
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState('');

  const findNearby = useCallback(() => {
    setNearbyError('');
    if (onBeforeLocate) onBeforeLocate();
    if (onStatusChange) onStatusChange('Mencari stasiun/halte terdekat...');
    setNearbyLoading(true);

    requestLocation(
      async ({ lat, lng }) => {
        try {
          const params = new URLSearchParams({
            lat: String(lat),
            lng: String(lng),
            radius: '3000',
          });
          if (regionCode) params.set('region', regionCode);
          const res = await fetch(`${API_URL}/api/stops/nearby?${params.toString()}`);
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Gagal memuat data perhentian terdekat.');
          }
          const list = data.stops || [];
          if (onStopsLoaded) onStopsLoaded(list);
          if (onStatusChange) onStatusChange(`${data.count ?? list.length} perhentian dalam radius 3 km`);
        } catch (err) {
          const msg = err?.message || 'Gagal memuat data perhentian terdekat.';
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
  }, [regionCode, requestLocation, onStopsLoaded, onBeforeLocate, onStatusChange]);

  return {
    nearbyLoading,
    nearbyError,
    findNearby,
    clearNearbyError: () => setNearbyError(''),
  };
}
