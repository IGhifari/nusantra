'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../lib/contracts';
import { fetchNearbyStops, selectNearestOriginStop } from '../lib/nearbyStops';
import { API_URL } from '../lib/transitMeta';
import { NATIONAL_REGIONS_PARAM } from './useUnifiedNetwork';
import type { Coordinates, Stop } from '../types/transit';

interface OriginLocatorOptions {
  requestLocation: (
    onSuccess?: (coords: Coordinates) => void,
    onError?: (message: string) => void
  ) => void;
  selectedModes: readonly string[];
  setFromId: (id: string) => void;
  onOriginStopResolved?: (stop: Stop) => void;
}

export function useOriginLocator({
  requestLocation,
  selectedModes,
  setFromId,
  onOriginStopResolved,
}: OriginLocatorOptions) {
  const [locatingOrigin, setLocatingOrigin] = useState(false);
  const [originLocationHint, setOriginLocationHint] = useState('');
  const [originLocationError, setOriginLocationError] = useState('');
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const clearOriginLocationFeedback = useCallback(() => {
    setOriginLocationHint('');
    setOriginLocationError('');
  }, []);

  // "Lokasi saya" as Route Planner Origin
  const handleUseLocationAsOrigin = useCallback(() => {
    const requestSeq = ++requestSeqRef.current;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    setOriginLocationError('');
    setOriginLocationHint('');
    setLocatingOrigin(true);

    requestLocation(
      async ({ lat, lng }) => {
        if (requestSeq !== requestSeqRef.current) return;

        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
          const list = await fetchNearbyStops({
            apiUrl: API_URL,
            lat,
            lng,
            radius: 5000,
            limit: 50,
            regionsParam: NATIONAL_REGIONS_PARAM,
            signal: controller.signal,
            fallbackError: 'Gagal mendeteksi titik keberangkatan terdekat.',
          });
          if (controller.signal.aborted || requestSeq !== requestSeqRef.current) return;

          const best = selectNearestOriginStop(list, selectedModes);
          if (!best) {
            setOriginLocationError(
              'Tidak ditemukan stasiun atau halte dalam radius 5 km dari lokasi Anda.'
            );
            return;
          }

          onOriginStopResolved?.(best);
          setFromId(String(best.id));
          setOriginLocationHint(
            `Titik asal otomatis: ${best.name} (${best.distance_m} m dari lokasi Anda)`
          );
        } catch (err) {
          if (controller.signal.aborted || requestSeq !== requestSeqRef.current) return;

          setOriginLocationError(
            errorMessage(err) || 'Gagal mendeteksi titik keberangkatan terdekat.'
          );
        } finally {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          if (requestSeq === requestSeqRef.current) {
            setLocatingOrigin(false);
          }
        }
      },
      (errMsg) => {
        if (requestSeq !== requestSeqRef.current) return;
        setOriginLocationError(errMsg);
        setLocatingOrigin(false);
      }
    );
  }, [requestLocation, selectedModes, setFromId, onOriginStopResolved]);

  return {
    locatingOrigin,
    originLocationHint,
    originLocationError,
    clearOriginLocationFeedback,
    handleUseLocationAsOrigin,
  };
}
