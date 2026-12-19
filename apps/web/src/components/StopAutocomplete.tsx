'use client';
import { readJson, isSearchResponse, isStopDetail, errorName } from '../lib/contracts';

import { lookup } from '@transit/shared';

import type { KeyboardEvent as ReactKeyboardEvent } from 'react';


import type { StopAutocompleteProps } from '../types/components';
import type { SearchStop } from '../types/transit';


import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { API_URL, getShortModeBadge, getStopColor } from '../lib/transitMeta';

const REGION_SHORT_LABELS = Object.freeze({
  jabodetabek: 'Jabodetabek',
  bandung_raya: 'Bandung Raya',
  semarang_raya: 'Semarang Raya',
  diy_solo: 'Yogyakarta–Solo',
  surabaya_raya: 'Surabaya Raya',
});

const REMOTE_SEARCH_MIN_CHARS = 2;
const REMOTE_SEARCH_DEBOUNCE_MS = 200;
const REMOTE_SEARCH_LIMIT = 25;
const LOCAL_DISPLAY_LIMIT = 12;

function getLocalMatchRank(stop: SearchStop, queryLower: string) {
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

export default function StopAutocomplete({
  label,
  placeholder,
  stops,
  valueId,
  onSelect,
  activeRegionCode = null,
  regionCodes = null,
  mode = null,
  showRegionLabels = false,
  markerVariant = 'solid', // 'solid' | 'ring'
}: StopAutocompleteProps) {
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
  const [text, setText] = useState(selectedName);
  const [open, setOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);
  const [remoteState, setRemoteState] = useState<{ query: string; regions: string; mode: string; stops: SearchStop[] | null }>({
    query: '',
    regions: '',
    mode: '',
    stops: null,
  });

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isTypingRef = useRef(false);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingEnterQueryRef = useRef('');
  const listboxId = useId();

  const orderedRegions = useMemo(() => {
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
  }, [regionCodes, activeRegionCode]);

  const regionsParam = useMemo(() => orderedRegions.join(','), [orderedRegions]);
  const modeParam = mode || '';

  useEffect(() => {
    if (!isTypingRef.current) {
      setText(selectedName);
    }
  }, [selectedName]);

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

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target instanceof Node ? e.target : null)) {
        isTypingRef.current = false;
        pendingEnterQueryRef.current = '';
        setIsFocused(false);
        setOpen(false);
        setActiveIndex(-1);
        setText(selected ? selected.name : '');
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [selected]);

  const trimmedText = text.trim();
  const query = trimmedText.toLowerCase();
  const isShowingSelectedText = Boolean(
    selected && text === selected.name && !isTypingRef.current
  );

  useEffect(() => {
    const canSearchRemote =
      open &&
      isFocused &&
      !isShowingSelectedText &&
      trimmedText.length >= REMOTE_SEARCH_MIN_CHARS;

    if (!canSearchRemote) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsSearching(false);
      return undefined;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setRemoteState({ query: '', regions: '', mode: '', stops: null });
      setIsSearching(false);
      return undefined;
    }

    const seq = ++requestSeqRef.current;
    const timerId = setTimeout(async () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsSearching(true);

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
          setRemoteState({ query: '', regions: '', mode: '', stops: null });
          return;
        }
        setRemoteState({
          query: trimmedText,
          regions: regionsParam,
          mode: modeParam,
          stops: data.stops,
        });
      } catch (err) {
        if (errorName(err) !== 'AbortError' && seq === requestSeqRef.current) {
          setRemoteState({ query: '', regions: '', mode: '', stops: null });
        }
      } finally {
        if (!controller.signal.aborted && seq === requestSeqRef.current) {
          setIsSearching(false);
        }
      }
    }, REMOTE_SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timerId);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [open, isFocused, isShowingSelectedText, trimmedText, regionsParam, modeParam]);

  const localFiltered = useMemo(() => {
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
  }, [stops, query, isShowingSelectedText, orderedRegions]);

  const hasFreshRemote =
    !isShowingSelectedText &&
    trimmedText.length >= REMOTE_SEARCH_MIN_CHARS &&
    remoteState.stops !== null &&
    remoteState.query === trimmedText &&
    remoteState.regions === regionsParam &&
    remoteState.mode === modeParam;

  const filtered = useMemo(() => {
    if (hasFreshRemote && remoteState.stops!.length > 0) {
      return remoteState.stops!.slice(0, REMOTE_SEARCH_LIMIT);
    }
    return localFiltered;
  }, [hasFreshRemote, remoteState.stops, localFiltered]);

  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < filtered.length
      ? activeIndex
      : filtered.length > 0 && activeIndex >= filtered.length
        ? 0
        : -1;

  function selectStop(stop: SearchStop) {
    isTypingRef.current = false;
    pendingEnterQueryRef.current = '';
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setSelectedFallback(stop);
    onSelect(String(stop.id));
    setText(stop.name);
    setOpen(false);
    setActiveIndex(-1);
  }

  useEffect(() => {
    if (
      open &&
      pendingEnterQueryRef.current &&
      pendingEnterQueryRef.current === trimmedText &&
      filtered.length > 0
    ) {
      pendingEnterQueryRef.current = '';
      selectStop(filtered[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, trimmedText, filtered]);

  function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => {
        if (filtered.length === 0) return -1;
        const base = prev >= 0 && prev < filtered.length ? prev : -1;
        return (base + 1) % filtered.length;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => {
        if (filtered.length === 0) return -1;
        const base = prev >= 0 && prev < filtered.length ? prev : 0;
        return (base - 1 + filtered.length) % filtered.length;
      });
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(filtered.length > 0 ? 0 : -1);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filtered.length > 0 ? filtered.length - 1 : -1);
    } else if (e.key === 'Enter') {
      if (safeActiveIndex >= 0 && filtered[safeActiveIndex]) {
        e.preventDefault();
        selectStop(filtered[safeActiveIndex]);
      } else if (
        trimmedText.length >= REMOTE_SEARCH_MIN_CHARS &&
        (isSearching || stops.length === 0)
      ) {
        e.preventDefault();
        pendingEnterQueryRef.current = trimmedText;
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      isTypingRef.current = false;
      pendingEnterQueryRef.current = '';
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setOpen(false);
      setActiveIndex(-1);
      setText(selected ? selected.name : '');
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex min-h-[44px] items-center gap-2.5 rounded-control border border-transparent bg-muted px-3 transition-colors focus-within:border-brand focus-within:bg-card">
        <span
          aria-hidden="true"
          className={
            markerVariant === 'ring'
              ? 'h-2.5 w-2.5 shrink-0 rounded-pill border-2 border-brand bg-card'
              : 'h-2.5 w-2.5 shrink-0 rounded-pill bg-brand'
          }
        />
        <input
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-busy={isSearching || undefined}
          aria-controls={listboxId}
          aria-activedescendant={
            open && safeActiveIndex >= 0 && filtered[safeActiveIndex]
              ? `${listboxId}-opt-${filtered[safeActiveIndex].id}`
              : undefined
          }
          aria-label={label}
          value={text}
          placeholder={placeholder}
          onFocus={() => {
            isTypingRef.current = true;
            setIsFocused(true);
            setOpen(true);
            setActiveIndex(-1);
            if (selected && text === selected.name) setText('');
          }}
          onBlur={() => {
            isTypingRef.current = false;
            setIsFocused(false);
          }}
          onChange={(e) => {
            isTypingRef.current = true;
            pendingEnterQueryRef.current = '';
            setIsFocused(true);
            setText(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent text-[13.5px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-label focus-visible:outline-none"
        />
        {selected && (
          <span
            className="shrink-0 rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide tabular-nums text-white"
            style={{ backgroundColor: getStopColor(selected) }}
          >
            {getShortModeBadge(selected.mode)}
            {selected.code ? ` ${selected.code}` : ''}
          </span>
        )}
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`Pilihan ${label}`}
          className="tc-scroll absolute left-0 right-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-card border border-border bg-card p-1 shadow-float"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-muted-foreground">
              Tidak ada stasiun atau halte yang cocok.
            </li>
          ) : (
            filtered.map((stop, idx) => {
              const isHighlighted = idx === safeActiveIndex;
              const isSelected = selected && Number(selected.id) === Number(stop.id);
              const badgeColor = getStopColor(stop);
              const regionLabel =
                stop.region_code &&
                (showRegionLabels ||
                  (activeRegionCode && stop.region_code !== activeRegionCode))
                  ? lookup(REGION_SHORT_LABELS, stop.region_code) || stop.region_code
                  : null;
              return (
                <li
                  key={stop.id}
                  id={`${listboxId}-opt-${stop.id}`}
                  role="option"
                  aria-selected={Boolean(isSelected)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectStop(stop);
                  }}
                  className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-control px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                    isHighlighted ? 'bg-muted ring-1 ring-brand' : 'hover:bg-muted'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">{stop.name}</span>
                    {regionLabel && (
                      <span className="block truncate text-[11px] font-medium text-label">
                        {regionLabel}
                      </span>
                    )}
                  </span>
                  <span
                    className="ml-2 shrink-0 rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tabular-nums text-white"
                    style={{ backgroundColor: badgeColor }}
                  >
                    {getShortModeBadge(stop.mode)} {stop.code || ''}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
