'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_URL } from '../lib/transitMeta';

export const DEFAULT_REGION_CODE = 'jabodetabek';
const REGION_STORAGE_KEY = 'tc_region_v1';
const JABAR_MEMBER_REGIONS = Object.freeze(['jabodetabek', 'bandung_raya']);
const JAVA_CONNECTED_REGIONS = Object.freeze([
  'jabodetabek',
  'bandung_raya',
  'semarang_raya',
  'diy_solo',
]);
const SEMARANG_PLANNER_REGIONS = Object.freeze([
  'semarang_raya',
  'jabodetabek',
  'bandung_raya',
  'diy_solo',
]);
const DIY_PLANNER_REGIONS = Object.freeze([
  'diy_solo',
  'semarang_raya',
  'bandung_raya',
  'jabodetabek',
]);
const MODE_DISPLAY_ORDER = [
  'krl',
  'transjakarta',
  'mrt',
  'lrt',
  'bus_bodetabek',
  'ka_lokal',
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
];

export const DEFAULT_JABODETABEK_REGION = Object.freeze({
  code: 'jabodetabek',
  name: 'Jabodetabek – Jawa Barat',
  island: 'Jawa',
  timezone: 'Asia/Jakarta',
  center: { lat: -6.26, lng: 106.82 },
  default_zoom: 11,
  status: 'active',
  active_routes_count: 90,
  active_stops_count: 1765,
  memberRegions: JABAR_MEMBER_REGIONS,
  plannerRegionCodes: JAVA_CONNECTED_REGIONS,
  available_modes: ['krl', 'transjakarta', 'mrt', 'lrt', 'bus_bodetabek', 'ka_lokal', 'mjt', 'tmb', 'whoosh', 'trans_cirebon', 'damri'],
});

function mergeModes(modeLists) {
  const set = new Set();
  for (const list of modeLists) {
    for (const m of list || []) set.add(m);
  }
  const ordered = MODE_DISPLAY_ORDER.filter((m) => set.has(m));
  for (const m of set) {
    if (!ordered.includes(m)) ordered.push(m);
  }
  return ordered;
}

function buildUnifiedUiRegions(apiRegions, legacyFocusCode = null) {
  const active = (apiRegions || []).filter((r) => r && r.status === 'active');
  const jabo = active.find((r) => r.code === 'jabodetabek');
  const bdg = active.find((r) => r.code === 'bandung_raya');
  const others = active
    .filter((r) => r.code !== 'jabodetabek' && r.code !== 'bandung_raya')
    .map((r) => ({
      ...r,
      memberRegions: [r.code],
      plannerRegionCodes:
        r.code === 'semarang_raya'
          ? SEMARANG_PLANNER_REGIONS
          : r.code === 'diy_solo'
            ? DIY_PLANNER_REGIONS
            : [r.code],
    }))
    .sort((a, b) => String(a.name || a.code).localeCompare(String(b.name || b.code), 'id'));

  const combinedJabar =
    jabo && bdg
      ? {
          ...jabo,
          code: 'jabodetabek',
          name: 'Jabodetabek – Jawa Barat',
          center: legacyFocusCode === 'bandung_raya' ? bdg.center : jabo.center,
          default_zoom: legacyFocusCode === 'bandung_raya' ? bdg.default_zoom : jabo.default_zoom,
          active_routes_count:
            Number(jabo.active_routes_count || 0) + Number(bdg.active_routes_count || 0),
          active_stops_count:
            Number(jabo.active_stops_count || 0) + Number(bdg.active_stops_count || 0),
          memberRegions: JABAR_MEMBER_REGIONS,
          plannerRegionCodes: JAVA_CONNECTED_REGIONS,
          available_modes: mergeModes([jabo.available_modes, bdg.available_modes]),
        }
      : jabo
        ? { ...jabo, memberRegions: [jabo.code], plannerRegionCodes: JAVA_CONNECTED_REGIONS }
        : DEFAULT_JABODETABEK_REGION;

  return [combinedJabar, ...others];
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
      url.searchParams.delete('avoid_disruptions');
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
        const legacyFocusCode = urlRegion === 'bandung_raya' ? 'bandung_raya' : null;
        const normalizedUrlRegion =
          urlRegion === 'bandung_raya' ? DEFAULT_REGION_CODE : urlRegion;
        const normalizedStoredRegion =
          storedRegion === 'bandung_raya' ? DEFAULT_REGION_CODE : storedRegion;

        const unifiedList = buildUnifiedUiRegions(data?.regions || [], legacyFocusCode);
        const list = unifiedList.length > 0 ? unifiedList : [DEFAULT_JABODETABEK_REGION];
        setRegions(list);

        const validCodes = new Set(list.map((r) => r.code));
        let resolved = DEFAULT_REGION_CODE;

        if (normalizedUrlRegion && validCodes.has(normalizedUrlRegion)) {
          resolved = normalizedUrlRegion;
          writeStoredRegion(resolved);
        } else if (hasLegacyRouteParams) {
          resolved = DEFAULT_REGION_CODE;
        } else if (
          !normalizedUrlRegion &&
          normalizedStoredRegion &&
          validCodes.has(normalizedStoredRegion)
        ) {
          resolved = normalizedStoredRegion;
          if (resolved !== DEFAULT_REGION_CODE) {
            syncRegionQueryParam(resolved);
          }
        } else if (normalizedUrlRegion && !validCodes.has(normalizedUrlRegion)) {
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
