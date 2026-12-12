'use client';

import type { Coordinates } from '../types/transit';

import { useCallback, useState } from 'react';

export function useGeolocation() {
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  const requestLocation = useCallback((onSuccess?: (coords: Coordinates) => void, onError?: (message: string) => void) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'Browser tidak mendukung geolocation.';
      setGeoError(msg);
      if (onError) onError(msg);
      return;
    }

    setLocating(true);
    setGeoError('');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setLocating(false);
        if (onSuccess) onSuccess(coords);
      },
      () => {
        const msg = 'Izin lokasi ditolak atau posisi tidak dapat dideteksi.';
        setGeoError(msg);
        setLocating(false);
        if (onError) onError(msg);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }, []);

  return {
    userLocation,
    locating,
    geoError,
    requestLocation,
  };
}
