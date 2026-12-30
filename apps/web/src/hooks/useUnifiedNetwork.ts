'use client';
import { readJson, isRegionsResponse } from '../lib/contracts';


import type { TransitMode } from '@transit/shared';
import type { Region, UnifiedNetwork } from '../types/transit';

import { useEffect, useMemo, useRef, useState } from 'react';
import { API_URL } from '../lib/transitMeta';

// Discover all active networks together; the API keeps unconnected regions isolated.
export const SUPPORTED_REGION_CODES = Object.freeze([
  'jabodetabek',
  'bandung_raya',
  'semarang_raya',
  'diy_solo',
  'surabaya_raya',
  'bali',
  'sumbagsel',
  'sumbar',
  'riau',
  'sumut',
  'aceh',
  'kalbar',
  'kalteng',
  'kaltim',
  'kalsel',
  'sulsel',
  'sulut',
  'sulteng',
  'sultra',
  'lombok',
  'sumbawa',
  'kaltara',
  'jambi',
  'timor',
  'malut',
  'maluku',
  'sorong',
  'cenderawasih',
]);

export const NETWORK_REGION_CODE = 'indonesia';
export const NATIONAL_REGIONS_PARAM = 'all';

export const MODE_DISPLAY_ORDER: readonly TransitMode[] = Object.freeze([
  'krl',
  'transjakarta',
  'mrt',
  'lrt',
  'bus_bodetabek',
  'ka_lokal',
  'ka_bandara',
  'mjt',
  'tmb',
  'whoosh',
  'trans_cirebon',
  'damri',
  'krl_diy',
  'ka_yia',
  'trans_jogja',
  'trans_semarang',
  'trans_jateng',
  'batik_solo_trans',
  'trans_banyumas',
  'suroboyo_bus',
  'trans_jatim',
  'trans_metro_dewata',
  'trans_sarbagita',
  'kapal_feri',
  'bus_antarkota',
  'trans_metro_pekanbaru',
  'bacitra',
  'trans_banjarbakula',
  'trans_sulsel',
  'trans_manado',
  'trans_palu',
]);

const REGION_STORAGE_KEY = 'tc_region_v1';

export const UNIFIED_NETWORK_FALLBACK: UnifiedNetwork = Object.freeze({
  code: NETWORK_REGION_CODE,
  name: 'Indonesia',
  center: { lat: -5.4, lng: 106.8 },
  default_zoom: 5,
  status: 'active',
  active_routes_count: 204,
  active_stops_count: 3639,
  available_modes: [...MODE_DISPLAY_ORDER],
  regionCodes: [...SUPPORTED_REGION_CODES],
});

function stripLegacyRegionState() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(REGION_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('region')) {
      // Legacy ?region= links stay functional: route params are preserved, the
      // obsolete region selector param is removed from the unified URL.
      url.searchParams.delete('region');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  } catch {
    // Ignore history API restrictions
  }
}

function buildUnifiedNetwork(apiRegions: Region[]) {
  const activeAll = (apiRegions || []).filter((r): r is Region => r?.status === 'active');
  if (activeAll.length === 0) return UNIFIED_NETWORK_FALLBACK;

  const byCode = new Map(activeAll.map((r) => [r.code, r]));
  const ordered: Region[] = [];
  const seen = new Set<string>();
  for (const code of SUPPORTED_REGION_CODES) {
    const found = byCode.get(code);
    if (found) {
      ordered.push(found);
      seen.add(code);
    }
  }
  const extra = activeAll
    .filter((r) => !seen.has(r.code))
    .sort((a, b) => a.code.localeCompare(b.code));
  const active = [...ordered, ...extra];

  const modeSet = new Set<TransitMode>();
  let routes = 0;
  let stops = 0;
  for (const region of active) {
    routes += Number(region.active_routes_count || 0);
    stops += Number(region.active_stops_count || 0);
    for (const mode of region.available_modes || []) modeSet.add(mode);
  }

  const modes = MODE_DISPLAY_ORDER.filter((mode) => modeSet.has(mode));
  for (const mode of modeSet) {
    if (!modes.includes(mode)) modes.push(mode);
  }

  return {
    ...UNIFIED_NETWORK_FALLBACK,
    active_routes_count: routes,
    active_stops_count: stops,
    available_modes: modes.length > 0 ? modes : [...MODE_DISPLAY_ORDER],
    regionCodes: active.map((region) => region.code),
  };
}

export function useUnifiedNetwork(options: { onReady?: (network: UnifiedNetwork) => void } = {}) {
  const [regions, setRegions] = useState<Region[]>([]);
  const [network, setNetwork] = useState(UNIFIED_NETWORK_FALLBACK);
  const [cached, setCached] = useState(false);
  const [ready, setReady] = useState(false);
  const onReadyRef = useRef(options.onReady);

  useEffect(() => {
    onReadyRef.current = options.onReady;
  }, [options.onReady]);

  useEffect(() => {
    stripLegacyRegionState();
    let active = true;
    let resolvedNetwork = UNIFIED_NETWORK_FALLBACK;

    fetch(`${API_URL}/api/regions`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Gagal memuat jaringan wilayah.');
        const data = await readJson(res, isRegionsResponse);
        return { ...data, cached: data.cached === true || res.headers.get('X-Transit-Cache') === 'stale' };
      })
      .then((data) => {
        if (!active) return;
        resolvedNetwork = buildUnifiedNetwork(data?.regions || []);
        setCached(data.cached);
        setRegions(data?.regions || []);
        setNetwork(resolvedNetwork);
      })
      .catch(() => {
        if (active) {
          resolvedNetwork = UNIFIED_NETWORK_FALLBACK;
          setNetwork(resolvedNetwork);
        }
      })
      .finally(() => {
        if (!active) return;
        setReady(true);
        onReadyRef.current?.(resolvedNetwork);
      });

    return () => {
      active = false;
    };
  }, []);

  const availableModes = useMemo(() => network.available_modes || [], [network]);
  const regionCodes = useMemo(() => network.regionCodes || SUPPORTED_REGION_CODES, [network]);

  return { network, availableModes, regionCodes, regions, ready, cached };
}
