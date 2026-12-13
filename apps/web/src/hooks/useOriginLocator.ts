'use client';

import { useCallback, useState } from 'react';
import { readJson, isStopsResponse, errorMessage } from '../lib/contracts';
import { API_URL } from '../lib/transitMeta';
import { SUPPORTED_REGION_CODES } from './useUnifiedNetwork';
import type { Coordinates } from '../types/transit';

interface OriginLocatorOptions {
  requestLocation: (
    onSuccess?: (coords: Coordinates) => void,
    onError?: (message: string) => void
  ) => void;
  selectedModes: readonly string[];
  setFromId: (id: string) => void;
}

export function useOriginLocator({
  requestLocation,
  selectedModes,
  setFromId,
}: OriginLocatorOptions) {
  const [locatingOrigin, setLocatingOrigin] = useState(false);
  const [originLocationHint, setOriginLocationHint] = useState('');
  const [originLocationError, setOriginLocationError] = useState('');

  const clearOriginLocationFeedback = useCallback(() => {
    setOriginLocationHint('');
    setOriginLocationError('');
  }, []);

  // "Lokasi saya" as Route Planner Origin
  const handleUseLocationAsOrigin = useCallback(() => {
    setOriginLocationError('');
    setOriginLocationHint('');
    setLocatingOrigin(true);

    requestLocation(
      async ({ lat, lng }) => {
        try {
          const settleNearby = await Promise.all(
            SUPPORTED_REGION_CODES.map(async (code) => {
              const params = new URLSearchParams({
                lat: String(lat),
                lng: String(lng),
                radius: '5000',
                region: code,
              });
              const res = await fetch(`${API_URL}/api/stops/nearby?${params.toString()}`);
              if (!res.ok) return [];
              const data = await readJson(res, isStopsResponse);
              return data.stops || [];
            })
          );
          const seenNearby = new Set<number>();
          const list = settleNearby
            .flat()
            .filter((s) => {
              const key = Number(s.id);
              if (!Number.isFinite(key) || seenNearby.has(key)) return false;
              seenNearby.add(key);
              return true;
            })
            .sort((a, b) => (a.distance_m ?? Infinity) - (b.distance_m ?? Infinity));
          if (list.length === 0) {
            setOriginLocationError(
              'Tidak ditemukan stasiun atau halte dalam radius 5 km dari lokasi Anda.'
            );
            return;
          }
          const modeSet = new Set(selectedModes);
          const best = list.find((s) => modeSet.has(s.mode)) || list[0];
          setFromId(String(best.id));
          setOriginLocationHint(
            `Titik asal otomatis: ${best.name} (${best.distance_m} m dari lokasi Anda)`
          );
        } catch (err) {
          setOriginLocationError(
            errorMessage(err) || 'Gagal mendeteksi titik keberangkatan terdekat.'
          );
        } finally {
          setLocatingOrigin(false);
        }
      },
      (errMsg) => {
        setOriginLocationError(errMsg);
        setLocatingOrigin(false);
      }
    );
  }, [requestLocation, selectedModes, setFromId]);

  return {
    locatingOrigin,
    originLocationHint,
    originLocationError,
    clearOriginLocationFeedback,
    handleUseLocationAsOrigin,
  };
}
