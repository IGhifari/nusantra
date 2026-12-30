'use client';

import { lookup } from '@transit/shared';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import type { StopAutocompleteProps } from '../types/components';
import type { SearchStop } from '../types/transit';
import { getShortModeBadge, getStopColor } from '../lib/transitMeta';
import {
  REMOTE_SEARCH_MIN_CHARS,
  useStopAutocompleteSearch,
} from '../hooks/useStopAutocompleteSearch';

const REGION_SHORT_LABELS = Object.freeze({
  jabodetabek: 'Jabodetabek',
  bandung_raya: 'Bandung Raya',
  semarang_raya: 'Semarang Raya',
  diy_solo: 'Yogyakarta–Solo',
  surabaya_raya: 'Surabaya Raya',
});

export default function StopAutocomplete({
  label,
  placeholder,
  stops,
  valueId,
  onSelect,
  onSelectStop,
  activeRegionCode = null,
  regionCodes = null,
  mode = null,
  regions,
  showRegionLabels = false,
  markerVariant = 'solid', // 'solid' | 'ring'
}: StopAutocompleteProps) {
  const [draftText, setDraftText] = useState('');
  const [open, setOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const pendingEnterQueryRef = useRef('');
  const listboxId = useId();

  const {
    selected,
    selectedName,
    trimmedText,
    filtered,
    isSearching,
    searchFailed,
    setSelectedFallback,
    cancelPendingSearch,
  } = useStopAutocompleteSearch({
    stops,
    valueId,
    activeRegionCode,
    regionCodes,
    mode,
    open,
    isFocused,
    text: isTyping ? draftText : '',
    isTyping,
  });

  const displayText = isTyping ? draftText : selectedName;

  function abandonEdit() {
    setIsTyping(false);
    pendingEnterQueryRef.current = '';
    cancelPendingSearch();
    setOpen(false);
    setActiveIndex(-1);
    setDraftText('');
  }

  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < filtered.length
      ? activeIndex
      : filtered.length > 0 && activeIndex >= filtered.length
        ? 0
        : -1;

  useEffect(() => {
    if (open && safeActiveIndex >= 0) {
      document.getElementById(`${listboxId}-opt-${filtered[safeActiveIndex].id}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, safeActiveIndex, listboxId, filtered]);

  function selectStop(stop: SearchStop) {
    setIsTyping(false);
    pendingEnterQueryRef.current = '';
    cancelPendingSearch();
    setSelectedFallback(stop);
    onSelect(String(stop.id));
    onSelectStop?.(stop);
    setDraftText('');
    setOpen(false);
    setActiveIndex(-1);
  }

  useEffect(() => {
    if (!isSearching && filtered.length === 0) pendingEnterQueryRef.current = '';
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
  }, [open, trimmedText, filtered, isSearching]);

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
        isSearching
      ) {
        e.preventDefault();
        pendingEnterQueryRef.current = trimmedText;
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      abandonEdit();
    }
  }

  return (
    <div ref={wrapperRef} className="relative min-w-0">
      <div className="flex min-h-[44px] items-center gap-2.5 rounded-control border border-border-interactive bg-muted px-3 transition-colors focus-within:[outline:var(--focus-ring-width)_solid_var(--color-ring)] focus-within:[outline-offset:var(--focus-ring-offset)] focus-within:bg-card">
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
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={
            open && safeActiveIndex >= 0 && filtered[safeActiveIndex]
              ? `${listboxId}-opt-${filtered[safeActiveIndex].id}`
              : undefined
          }
          aria-label={label}
          value={displayText}
          placeholder={placeholder}
          onFocus={() => {
            setIsTyping(true);
            setIsFocused(true);
            setOpen(true);
            setActiveIndex(-1);
            setDraftText(selected && displayText === selected.name ? '' : displayText);
          }}
          onBlur={(event) => {
            if (wrapperRef.current?.contains(event.relatedTarget)) return;
            abandonEdit();
            setIsFocused(false);
          }}
          onChange={(e) => {
            setIsTyping(true);
            pendingEnterQueryRef.current = '';
            setIsFocused(true);
            setDraftText(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="min-h-[44px] min-w-0 flex-1 bg-transparent text-[13.5px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-label focus-visible:outline-none"
        />
        {selected && !isTyping && (
          <span
            className="max-w-[42%] break-words rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide tabular-nums text-white"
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
          tabIndex={-1}
          aria-label={`Pilihan ${label}`}
          className="tc-scroll absolute left-0 right-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-card border border-border bg-card p-1 shadow-float"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-muted-foreground">
              <span role="status">
                {isSearching ? 'Mencari halte...'
                  : searchFailed ? 'Pencarian tidak tersedia. Periksa koneksi dan coba lagi.'
                  : trimmedText.length < REMOTE_SEARCH_MIN_CHARS ? 'Ketik minimal 2 karakter.'
                  : 'Tidak ada stasiun atau halte yang cocok.'}
              </span>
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
                  ? lookup(REGION_SHORT_LABELS, stop.region_code) || regions?.find(region => region.code === stop.region_code)?.name || 'Wilayah belum diketahui'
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
                    if (e.button === 0) selectStop(stop);
                  }}
                  onClick={(e) => { if (e.detail === 0) selectStop(stop); }}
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
                    className="ml-2 max-w-[45%] break-words rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tabular-nums text-white"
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
