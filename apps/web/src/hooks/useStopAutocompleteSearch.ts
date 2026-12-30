'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorName, isSearchResponse, isStopDetail, readJson } from '../lib/contracts';
import { API_URL } from '../lib/transitMeta';
import { NATIONAL_REGIONS_PARAM, NETWORK_REGION_CODE } from './useUnifiedNetwork';
import type { EntityId, SearchStop } from '../types/transit';

export const REMOTE_SEARCH_MIN_CHARS = 2;
export const REMOTE_SEARCH_DEBOUNCE_MS = 200;
export const REMOTE_SEARCH_LIMIT = 25;
export const LOCAL_DISPLAY_LIMIT = 12;

export function getLocalMatchRank(stop: SearchStop, queryLower: string): number {
  const nameLower = (stop.name || '').toLowerCase();
  const codeLower = (stop.code || '').toLowerCase();
  if (codeLower === queryLower || nameLower === queryLower) return 0;
  if (nameLower.startsWith(queryLower) || (codeLower && codeLower.startsWith(queryLower))) {
    return 1;
  }
  if (nameLower.includes(queryLower) || (codeLower && codeLower.includes(queryLower))) {
    return 2;
  }
  return 3;
}

export function orderRegionCodes(
  regionCodes: readonly string[] | null,
  activeRegionCode: string | null
): string[] {
  const base: readonly string[] =
    Array.isArray(regionCodes) && regionCodes.length > 0
      ? regionCodes
      : activeRegionCode
        ? [activeRegionCode]
        : [];
  const ordered: string[] = [];
  if (activeRegionCode && base.includes(activeRegionCode)) {
    ordered.push(activeRegionCode);
  }
  for (const code of base) {
    if (code && !ordered.includes(code)) {
      ordered.push(code);
    }
  }
  return ordered;
}

export function filterLocalStops(
  stops: SearchStop[],
  query: string,
  isShowingSelectedText: boolean,
  orderedRegions: readonly string[]
): SearchStop[] {
  if (!query || isShowingSelectedText) {
    return stops.slice(0, LOCAL_DISPLAY_LIMIT);
  }
  const matches: SearchStop[] = [];
  for (const s of stops) {
    const nameLower = (s.name || '').toLowerCase();
    const codeLower = (s.code || '').toLowerCase();
    const modeLower = (s.mode || '').toLowerCase();
    if (
      nameLower.includes(query) ||
      (codeLower && codeLower.includes(query)) ||
      modeLower.includes(query)
    ) {
      matches.push(s);
    }
  }
  matches.sort((a, b) => {
    const rankDiff = getLocalMatchRank(a, query) - getLocalMatchRank(b, query);
    if (rankDiff !== 0) return rankDiff;
    if (orderedRegions.length > 1) {
      const regA = orderedRegions.indexOf(a.region_code);
      const regB = orderedRegions.indexOf(b.region_code);
      const idxA = regA === -1 ? orderedRegions.length : regA;
      const idxB = regB === -1 ? orderedRegions.length : regB;
      if (idxA !== idxB) return idxA - idxB;
    }
    const lenDiff = (a.name || '').length - (b.name || '').length;
    if (lenDiff !== 0) return lenDiff;
    return (a.name || '').localeCompare(b.name || '', 'id');
  });
  return matches.slice(0, LOCAL_DISPLAY_LIMIT);
}

export function buildStopSearchParams(
  trimmedText: string,
  regionsParam: string,
  modeParam: string
): URLSearchParams {
  const params = new URLSearchParams({
    q: trimmedText,
    limit: String(REMOTE_SEARCH_LIMIT),
  });
  if (regionsParam) {
    params.set('regions', regionsParam);
  }
  if (modeParam) {
    params.set('mode', modeParam);
  }
  return params;
}

export interface RemoteSearchState {
  session: number;
  query: string;
  regions: string;
  mode: string;
  stops: SearchStop[] | null;
}

export function deriveRemoteSearchFlags(params: {
  expectsRemote: boolean;
  isOffline: boolean;
  searchSession: number;
  trimmedText: string;
  regionsParam: string;
  modeParam: string;
  remoteState: RemoteSearchState;
}): { hasFreshRemote: boolean; isSearching: boolean; searchFailed: boolean } {
  const {
    expectsRemote,
    isOffline,
    searchSession,
    trimmedText,
    regionsParam,
    modeParam,
    remoteState,
  } = params;
  const hasFreshRemote =
    expectsRemote &&
    !isOffline &&
    remoteState.session === searchSession &&
    remoteState.query === trimmedText &&
    remoteState.regions === regionsParam &&
    remoteState.mode === modeParam;
  return {
    hasFreshRemote,
    isSearching: expectsRemote && !isOffline && !hasFreshRemote,
    searchFailed: expectsRemote && (isOffline || (hasFreshRemote && remoteState.stops === null)),
  };
}

export interface UseStopAutocompleteSearchParams {
  stops: SearchStop[];
  valueId: EntityId | null | undefined;
  activeRegionCode: string | null;
  regionCodes: readonly string[] | null;
  mode: string | null;
  open: boolean;
  isFocused: boolean;
  text: string;
  isTyping: boolean;
}

export interface UseStopAutocompleteSearchResult {
  selected: SearchStop | null;
  selectedName: string;
  trimmedText: string;
  filtered: SearchStop[];
  isSearching: boolean;
  searchFailed: boolean;
  setSelectedFallback: (stop: SearchStop | null) => void;
  cancelPendingSearch: () => void;
}

export function useStopAutocompleteSearch({
  stops,
  valueId,
  activeRegionCode,
  regionCodes,
  mode,
  open,
  isFocused,
  text,
  isTyping,
}: UseStopAutocompleteSearchParams): UseStopAutocompleteSearchResult {
  const [selectedFallback, setSelectedFallback] = useState<SearchStop | null>(null);
  const selected = useMemo(() => {
    if (!valueId) return null;
    const fromLocal = stops.find((s) => String(s.id) === String(valueId));
    if (fromLocal) return fromLocal;
    if (selectedFallback && String(selectedFallback.id) === String(valueId)) {
      return selectedFallback;
    }
    return null;
  }, [stops, valueId, selectedFallback]);

  const selectedName = selected ? selected.name : '';


  const [remoteState, setRemoteState] = useState<RemoteSearchState>({
    session: 0,
    query: '',
    regions: '',
    mode: '',
    stops: null,
  });

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const cancelPendingSearch = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const orderedRegions = useMemo(
    () => orderRegionCodes(regionCodes, activeRegionCode),
    [regionCodes, activeRegionCode]
  );

  const regionsParam = useMemo(() => {
    if (activeRegionCode === NETWORK_REGION_CODE || !Array.isArray(regionCodes) || regionCodes.length === 0) {
      return NATIONAL_REGIONS_PARAM;
    }
    return orderedRegions.join(',');
  }, [activeRegionCode, regionCodes, orderedRegions]);
  const modeParam = mode || '';

  // Resolve selected stop by ID even when it is outside the loaded map subset (e.g. URL ?from=&to= or truncated list).
  useEffect(() => {
    if (!valueId || selected) return;
    const controller = new AbortController();
    fetch(`${API_URL}/api/stops/${encodeURIComponent(String(valueId))}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return null;
        return readJson(res, isStopDetail);
      })
      .then((detail) => {
        if (controller.signal.aborted || !detail?.stop) return;
        setSelectedFallback(detail.stop);
      })
      .catch(() => {
        // Ignore abort/offline errors; user can still search remotely
      });
    return () => controller.abort();
  }, [valueId, selected]);

  const trimmedText = text.trim();
  const query = trimmedText.toLowerCase();
  const isShowingSelectedText = Boolean(selected && text === selected.name && !isTyping);

  const expectsRemote = open && isFocused && !isShowingSelectedText && trimmedText.length >= REMOTE_SEARCH_MIN_CHARS;

  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  // Start a new search session whenever remote search becomes active again
  // (e.g. close -> reopen, offline -> online, or query/filter change) so a prior
  // failed response for the same query never flashes searchFailed=true before retry.
  const activeSearchKey =
    expectsRemote && !isOffline ? `${trimmedText}\0${regionsParam}\0${modeParam}` : '';
  const [prevActiveSearchKey, setPrevActiveSearchKey] = useState(activeSearchKey);
  const [searchSession, setSearchSession] = useState(0);
  if (activeSearchKey !== prevActiveSearchKey) {
    setPrevActiveSearchKey(activeSearchKey);
    if (activeSearchKey !== '') {
      setSearchSession((s) => s + 1);
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => {
      setIsOffline(false);
    };
    const handleOffline = () => {
      setIsOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!expectsRemote || isOffline) {
      cancelPendingSearch();
      return undefined;
    }

    const unavailable: RemoteSearchState = {
      session: searchSession,
      query: trimmedText,
      regions: regionsParam,
      mode: modeParam,
      stops: null,
    };
    const seq = ++requestSeqRef.current;
    const timerId = setTimeout(async () => {
      cancelPendingSearch();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const params = buildStopSearchParams(trimmedText, regionsParam, modeParam);

      try {
        const res = await fetch(`${API_URL}/api/stops?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await readJson(res, isSearchResponse);
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        const isStaleCache =
          Boolean(data?.cached) || res.headers.get('X-Transit-Cache') === 'stale';
        if (isStaleCache || !Array.isArray(data?.stops)) {
          setRemoteState(unavailable);
          return;
        }
        setRemoteState({
          session: searchSession,
          query: trimmedText,
          regions: regionsParam,
          mode: modeParam,
          stops: data.stops,
        });
      } catch (err) {
        if (errorName(err) !== 'AbortError' && seq === requestSeqRef.current) {
          setRemoteState(unavailable);
        }
      }
    }, REMOTE_SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timerId);
      cancelPendingSearch();
    };
  }, [expectsRemote, isOffline, searchSession, trimmedText, regionsParam, modeParam, cancelPendingSearch]);

  const localFiltered = useMemo(
    () => filterLocalStops(stops, query, isShowingSelectedText, orderedRegions),
    [stops, query, isShowingSelectedText, orderedRegions]
  );

  const { hasFreshRemote, isSearching, searchFailed } = deriveRemoteSearchFlags({
    expectsRemote,
    isOffline,
    searchSession,
    trimmedText,
    regionsParam,
    modeParam,
    remoteState,
  });

  const filtered = useMemo(() => {
    if (hasFreshRemote && remoteState.stops && remoteState.stops.length > 0) {
      return remoteState.stops.slice(0, REMOTE_SEARCH_LIMIT);
    }
    return localFiltered;
  }, [hasFreshRemote, remoteState.stops, localFiltered]);

  return {
    selected,
    selectedName,
    trimmedText,
    filtered,
    isSearching,
    searchFailed,
    setSelectedFallback,
    cancelPendingSearch,
  };
}
