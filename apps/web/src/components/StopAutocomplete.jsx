'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { getShortModeBadge, getStopColor } from '../lib/transitMeta';

const REGION_SHORT_LABELS = Object.freeze({
  jabodetabek: 'Jabodetabek',
  bandung_raya: 'Bandung Raya',
  diy_solo: 'Yogyakarta–Solo',
});

export default function StopAutocomplete({
  label,
  placeholder,
  stops,
  valueId,
  onSelect,
  activeRegionCode = null,
  showRegionLabels = false,
  markerVariant = 'solid', // 'solid' | 'ring'
}) {
  const selected = stops.find((s) => String(s.id) === String(valueId)) || null;
  const selectedName = selected ? selected.name : '';
  const [text, setText] = useState(selectedName);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef(null);
  const isTypingRef = useRef(false);
  const listboxId = useId();

  useEffect(() => {
    if (!isTypingRef.current) {
      setText(selectedName);
    }
  }, [selectedName]);

  useEffect(() => {
    function handleOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        isTypingRef.current = false;
        setOpen(false);
        setActiveIndex(-1);
        setText(selected ? selected.name : '');
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [selected]);

  const query = text.trim().toLowerCase();
  const filtered = stops
    .filter((s) => {
      if (!query || (selected && text === selected.name)) return true;
      return (
        s.name.toLowerCase().includes(query) ||
        (s.code && s.code.toLowerCase().includes(query)) ||
        s.mode.toLowerCase().includes(query)
      );
    })
    .slice(0, 12);

  function selectStop(stop) {
    isTypingRef.current = false;
    onSelect(String(stop.id));
    setText(stop.name);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(e) {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length === 0 ? -1 : (prev + 1) % filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length === 0 ? -1 : (prev - 1 + filtered.length) % filtered.length
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(filtered.length > 0 ? 0 : -1);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filtered.length > 0 ? filtered.length - 1 : -1);
    } else if (e.key === 'Enter' && activeIndex >= 0 && filtered[activeIndex]) {
      e.preventDefault();
      selectStop(filtered[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      isTypingRef.current = false;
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
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIndex >= 0 && filtered[activeIndex]
              ? `${listboxId}-opt-${filtered[activeIndex].id}`
              : undefined
          }
          aria-label={label}
          value={text}
          placeholder={placeholder}
          onFocus={() => {
            isTypingRef.current = true;
            setOpen(true);
            setActiveIndex(-1);
            if (selected && text === selected.name) setText('');
          }}
          onBlur={() => {
            isTypingRef.current = false;
          }}
          onChange={(e) => {
            isTypingRef.current = true;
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
              const isHighlighted = idx === activeIndex;
              const isSelected = selected && Number(selected.id) === Number(stop.id);
              const badgeColor = getStopColor(stop);
              const regionLabel =
                stop.region_code &&
                (showRegionLabels ||
                  (activeRegionCode && stop.region_code !== activeRegionCode))
                  ? REGION_SHORT_LABELS[stop.region_code] || stop.region_code
                  : null;
              return (
                <li
                  key={stop.id}
                  id={`${listboxId}-opt-${stop.id}`}
                  role="option"
                  aria-selected={Boolean(isSelected)}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectStop(stop);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-control px-2.5 py-1.5 text-left text-[13px] transition-colors ${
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
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
