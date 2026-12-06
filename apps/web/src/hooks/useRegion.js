'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_URL } from '../lib/transitMeta';

export const DEFAULT_REGION_CODE = 'jabodetabek';
const REGION_STORAGE_KEY = 'tc_region_v1';

export const DEFAULT_JABODETABEK_REGION = Object.freeze({
  code: 'jabodetabek',
  name: 'Jabodetabek',
  island: 'Jawa',
  timezone: 'Asia/Jakarta',
  center: { lat: -6.26, lng: 106.82 },
  default_zoom: 11,
  status: 'active',
  active_routes_count: 58,
  active_stops_count: 950,
  available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal'],
});

function sortRegionsForUi(list) {
  return [...list].sort((a, b) => {
    if (a.code === DEFAULT_REGION_CODE) return -1;
    if (b.code === DEFAULT_REGION_CODE) return 1;
    return String(a.name || a.code).localeCompare(String(b.name || b.code), 'id');
  });
}

function readRegionFromUrl() {
  if (typeof window === 'undefined') return { urlRegion: null, hasLegacyRouteParams: false };
  try {
    const sp = new URLSearchParams(window.location.search);
    const raw = sp.get('region');
    const urlRegion = raw ? raw.trim().toLowerCase() : null;
    const hasLegacyRouteParams = Boolean(sp.get('from') && sp.get('to') && !urlRegion);
    return { urlRegion, hasLegacyRouteParams };
  } catch {
    return { urlRegion: null, hasLegacyRouteParams: false };
  }
}

function readStoredRegion() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(REGION_STORAGE_KEY);
    return raw ? raw.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

function writeStoredRegion(code) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REGION_STORAGE_KEY, code);
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function syncRegionQueryParam(code, { clearRouteParams = false } = {}) {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!code || code === DEFAULT_REGION_CODE) {
      url.searchParams.delete('region');
    } else {
      url.searchParams.set('region', code);
    }
    if (clearRouteParams) {
      url.searchParams.delete('from');
      url.searchParams.delete('to');
      url.searchParams.delete('modes');
      url.searchParams.delete('sort');
      url.searchParams.delete('route');
      url.searchParams.delete('at');
    }
    window.history.replaceState({}, '', url.pathname + url.search);
  } catch {
    // Ignore history API restrictions
  }
}

export function useRegion({ onRegionChange } = {}) {
  const [regions, setRegions] = useState([DEFAULT_JABODETABEK_REGION]);
  const [regionCode, setRegionCode] = useState(DEFAULT_REGION_CODE);
  const [regionReady, setRegionReady] = useState(false);

  useEffect(() => {
    let active = true;
    const { urlRegion, hasLegacyRouteParams } = readRegionFromUrl();
    const storedRegion = readStoredRegion();

    fetch(`${API_URL}/api/regions`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Gagal memuat daftar wilayah.');
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        const activeList = sortRegionsForUi(
          (data?.regions || []).filter((r) => r && r.status === 'active')
        );
        const list = activeList.length > 0 ? activeList : [DEFAULT_JABODETABEK_REGION];
        setRegions(list);

        const validCodes = new Set(list.map((r) => r.code));
        let resolved = DEFAULT_REGION_CODE;

        if (urlRegion && validCodes.has(urlRegion)) {
          resolved = urlRegion;
          writeStoredRegion(resolved);
        } else if (hasLegacyRouteParams) {
          resolved = DEFAULT_REGION_CODE;
        } else if (!urlRegion && storedRegion && validCodes.has(storedRegion)) {
          resolved = storedRegion;
          if (resolved !== DEFAULT_REGION_CODE) {
            syncRegionQueryParam(resolved);
          }
        } else if (urlRegion && !validCodes.has(urlRegion)) {
          syncRegionQueryParam(DEFAULT_REGION_CODE);
        }

        setRegionCode(resolved);
        setRegionReady(true);
      })
      .catch(() => {
        if (!active) return;
        setRegions([DEFAULT_JABODETABEK_REGION]);
        setRegionCode(DEFAULT_REGION_CODE);
        setRegionReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const activeRegion = useMemo(
    () => regions.find((r) => r.code === regionCode) || regions[0] || DEFAULT_JABODETABEK_REGION,
    [regions, regionCode]
  );

  const selectRegion = useCallback(
    (nextCode) => {
      const target = regions.find((r) => r.code === nextCode);
      if (!target || target.code === regionCode) return;
      setRegionCode(target.code);
      writeStoredRegion(target.code);
      syncRegionQueryParam(target.code, { clearRouteParams: true });
      onRegionChange?.(target);
    },
    [regions, regionCode, onRegionChange]
  );

  return {
    regions,
    activeRegion,
    regionCode: activeRegion.code,
    regionReady,
    selectRegion,
  };
}
